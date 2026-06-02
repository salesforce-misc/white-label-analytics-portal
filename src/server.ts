import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import session from 'express-session';
import passport from 'passport';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import path from 'path';
import pool from './config/database';
import { runMigrations } from './migrations/schema';
import { SAMLService } from './services/saml.service';
import { AdminPasswordService } from './services/admin-password.service';
import authRoutes from './routes/auth.routes';
import adminRoutes from './routes/admin.routes';
import userRoutes from './routes/user.routes';
import tableauRoutes from './routes/tableau.routes';
import tcmRoutes from './routes/tcm.routes';
import debugRoutes from './routes/debug.routes';
import pulseRoutes from './routes/pulse.routes';
import portalSettingsRoutes from './routes/portal-settings.routes';

const app = express();
const PORT = process.env.PORT || 3000;

// Trust proxy for Heroku
app.set('trust proxy', 1);

// Middleware
app.use(helmet({
  contentSecurityPolicy: false, // Disable for Tableau embedding
  crossOriginEmbedderPolicy: false,
}));
app.use(cors({
  origin: process.env.NODE_ENV === 'production' ? false : 'http://localhost:5173',
  credentials: true,
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Session configuration (PostgreSQL-backed)
const pgSession = require('connect-pg-simple')(session);

app.use(
  session({
    store: new pgSession({
      pool,
      tableName: 'session',
    }),
    secret: process.env.SESSION_SECRET || 'analytics-portal-secret-change-in-production',
    resave: false,
    saveUninitialized: false,
    cookie: {
      secure: process.env.NODE_ENV === 'production',
      httpOnly: true,
      maxAge: 8 * 60 * 60 * 1000, // 8 hours
      sameSite: 'lax',
    },
  })
);

// Passport initialization
app.use(passport.initialize());
app.use(passport.session());

// UAT Session Management (idle timeout and token refresh)
import { uatSessionManager } from './middleware/uat-session.middleware';
app.use(uatSessionManager);

// Passport serialization
// IMPORTANT: Serialize the entire user object to preserve SAML session data
passport.serializeUser((user: any, done) => {
  done(null, user);  // Store complete user object including SAML fields
});

passport.deserializeUser(async (userObj: any, done) => {
  try {
    // If user object already has all fields (including SAML data), return it as-is
    // This preserves nameID, nameIDFormat, and sessionIndex needed for SAML logout
    if (userObj && typeof userObj === 'object' && userObj.id !== undefined) {
      return done(null, userObj);
    }

    // Fallback for legacy sessions that only have user ID
    const id = typeof userObj === 'number' ? userObj : userObj?.id;

    // Special handling for admin password login (id = 0)
    if (id === 0) {
      return done(null, {
        id: 0,
        email: 'admin@portal',
        role: 'admin',
        is_admin: true,
      });
    }

    const userResult = await pool.query(
      `SELECT u.id, u.email, u.role,
              EXISTS(SELECT 1 FROM admin_users WHERE user_id = u.id) as is_admin
       FROM users u
       WHERE u.id = $1`,
      [id]
    );

    if (userResult.rows.length === 0) {
      return done(null, false);
    }

    done(null, userResult.rows[0]);
  } catch (error) {
    done(error, null);
  }
});

// Initialize SAML strategy dynamically
async function initializeSAMLStrategy() {
  try {
    const strategy = await SAMLService.createStrategy();
    if (strategy) {
      passport.use('saml', strategy);
      console.log('✓ SAML strategy initialized');
    } else {
      console.warn('⚠ SAML not configured. Please configure via Admin UI.');
    }
  } catch (error) {
    console.error('✗ Failed to initialize SAML strategy:', error);
  }
}

// API Routes
app.use('/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/user', userRoutes);
app.use('/api/tableau', tableauRoutes);
app.use('/api/tcm', tcmRoutes);
app.use('/api/pulse', pulseRoutes);
app.use('/api/portal-settings', portalSettingsRoutes);
app.use('/debug', debugRoutes);

// Serve React frontend in production
if (process.env.NODE_ENV === 'production') {
  const clientBuildPath = path.join(__dirname, '../../client/dist');
  app.use(express.static(clientBuildPath));

  app.get('*', (req: Request, res: Response) => {
    res.sendFile(path.join(clientBuildPath, 'index.html'));
  });
} else {
  app.get('/', (req: Request, res: Response) => {
    res.json({
      message: 'Analytics Portal API',
      version: '1.0.0',
      endpoints: {
        auth: '/auth/login, /auth/saml/callback, /auth/logout, /auth/me',
        admin: '/api/admin/*',
        user: '/api/user/*',
        tableau: '/api/tableau/token',
      },
    });
  });
}

// Error handler
app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
  console.error('Error:', err);
  res.status(500).json({ error: 'Internal server error', message: err.message });
});

// Start server
async function start() {
  try {
    // Run database migrations
    await runMigrations();

    // Test database connection
    await pool.query('SELECT NOW()');
    console.log('✓ Database connection established');

    // Initialize admin password
    await AdminPasswordService.initialize();

    // Initialize SAML
    await initializeSAMLStrategy();

    const server = app.listen(PORT, () => {
      console.log(`\n🚀 Analytics Portal running on port ${PORT}`);
      console.log(`   Environment: ${process.env.NODE_ENV || 'development'}`);
      console.log(`\n   API Documentation:`);
      console.log(`   - Auth: /auth/*`);
      console.log(`   - Admin: /api/admin/*`);
      console.log(`   - User: /api/user/*`);
      console.log(`   - Tableau: /api/tableau/*\n`);
    });

    // Graceful shutdown handler
    const shutdown = async (signal: string) => {
      console.log(`\n${signal} received. Starting graceful shutdown...`);

      // Stop accepting new connections
      server.close(async () => {
        console.log('✓ HTTP server closed');

        try {
          // Close database connection pool
          await pool.end();
          console.log('✓ Database connections closed');

          console.log('✓ Graceful shutdown completed');
          process.exit(0);
        } catch (error) {
          console.error('✗ Error during shutdown:', error);
          process.exit(1);
        }
      });

      // Force shutdown after 30 seconds if graceful shutdown fails
      setTimeout(() => {
        console.error('✗ Graceful shutdown timeout, forcing exit');
        process.exit(1);
      }, 30000);
    };

    // Handle termination signals
    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));

  } catch (error) {
    console.error('✗ Failed to start server:', error);
    process.exit(1);
  }
}

start();
