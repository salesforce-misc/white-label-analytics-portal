# Local Development Guide

Set up the Analytics Portal on your local machine for development and testing.

## 🎯 Overview

Local development allows you to:

- ✅ Develop and test features quickly
- ✅ Debug issues before deployment
- ✅ Test integrations locally
- ✅ Learn the codebase
- ✅ Contribute to the project

## 📋 Prerequisites

Ensure you have these installed:

- ✅ **Node.js** >= 18.0.0 ([download](https://nodejs.org/))
- ✅ **PostgreSQL** >= 12 ([download](https://www.postgresql.org/download/))
- ✅ **Git** ([download](https://git-scm.com/downloads))
- ✅ **Code Editor** (VS Code recommended)

**Optional but recommended:**
- npm >= 8.0.0 (comes with Node.js)
- psql (PostgreSQL command-line tool)

## 🚀 Quick Setup (5 Minutes)

### Step 1: Clone Repository

```bash
# Clone the repository
git clone <your-repo-url>
cd analytics-portal

# Or if already cloned
cd path/to/analytics-portal
```

### Step 2: Install Dependencies & build

```bash
npm install
npm run build
```

**Output:**
```
added 234 packages in 15s
```

### Step 3: Setup PostgreSQL Database

**Option A: Using psql**

```bash
# Create database
createdb analytics_portal

# Or using psql
psql postgres
postgres=# CREATE DATABASE analytics_portal;
postgres=# \q
```

**Option B: Using GUI (pgAdmin, TablePlus, etc.)**

1. Open your PostgreSQL GUI tool
2. Create new database named `analytics_portal`
3. Note the connection details

### Step 4: Configure Environment Variables

Create `.env` file in project root:

```bash
# Generate encryption key
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Copy the output and create `.env`:

```bash
# .env
DATABASE_URL=postgres://localhost:5432/analytics_portal
ENCRYPTION_KEY=<paste-your-generated-key-here>
NODE_ENV=development
PORT=3000
```

**Example `.env` file:**
```env
DATABASE_URL=postgres://localhost:5432/analytics_portal
ENCRYPTION_KEY=d3a2f6ef3be1092b6f51f8472f36e158fead3fc0401fe50355bb2a0a843e14bc
NODE_ENV=development
PORT=3000
```

**⚠️ Important:** Never commit `.env` to Git! It's already in `.gitignore`.

### Step 5: Start Backend Server

```bash
npm run dev
```

**Output:**
```
> analytics-portal@1.0.0 dev

🚀 Analytics Portal running on port 3000
   Environment: development
```

### Step 7: Start Frontend Server

```bash
cd client && npm run dev
```

**Output:**
```
> analytics-portal-client@1.0.0 dev
> vite

  ➜  Local:   http://localhost:5173/
```

### Step 8: Access Application

Open your browser to:

- **Frontend**: http://localhost:5173 (Login via SAML)
- **Admin Panel**: http://localhost:5173/admin-login (Login with default admin credentials below)
- Username: `admin`
- Password: `admin123`

🎉 **You're all set! Start developing!**

## 🛠️ Development Workflow

### Running the Application

```bash
# Start backend
npm run dev

# Start frontend 
cd client && npm run dev
```

### Building for Production

```bash
# Build TypeScript + React
npm run build

# Start production server
npm start
```

### Running Tests

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Run tests with coverage
npm run test:coverage
```

### Linting & Formatting

```bash
# Lint code
npm run lint

# Fix linting issues
npm run lint:fix

# Format code (if using Prettier)
npm run format
```

## 📁 Project Structure

```
analytics-portal/
├── client/                 # Frontend React app
│   ├── src/
│   │   ├── components/     # Reusable components
│   │   ├── pages/          # Page components
│   │   ├── services/       # API services
│   │   ├── types/          # TypeScript types
│   │   └── App.tsx         # Main app component
│   ├── index.html          # HTML entry point
│   └── vite.config.ts      # Vite configuration
├── src/                    # Backend Node.js/Express
│   ├── config/             # Configuration files
│   ├── database/           # Database setup & migrations
│   ├── middleware/         # Express middleware
│   ├── routes/             # API routes
│   ├── services/           # Business logic
│   ├── types/              # TypeScript types
│   └── server.ts           # Express server entry
├── migrations/             # SQL migration files
├── docs/                   # Documentation
├── .env                    # Environment variables (never commit!)
├── .env.example            # Example environment file
├── package.json            # Dependencies
├── tsconfig.json           # TypeScript config
└── README.md               # Project README
```

## 🗄️ Database Management

### Connect to Database

```bash
# Using psql
psql analytics_portal

# Or specify full connection
psql postgres://localhost:5432/analytics_portal
```

### Useful psql Commands

```sql
-- List all tables
\dt

-- Describe table structure
\d users
\d dashboards
\d tableau_config

-- Query data
SELECT * FROM users;
SELECT * FROM dashboards;

-- Count records
SELECT COUNT(*) FROM users;

-- Exit psql
\q
```

### Reset Database

```bash
# Drop and recreate database
dropdb analytics_portal
createdb analytics_portal

# Migrations will run automatically when you start the server
npm run dev
```

### Backup Database

```bash
# Create backup
pg_dump analytics_portal > backup.sql

# Restore from backup
psql analytics_portal < backup.sql
```

### Seed Test Data

Create `scripts/seed.ts`:

```typescript
import pool from '../src/config/database';

async function seed() {
  try {
    // Add test user
    await pool.query(`
      INSERT INTO users (email, role)
      VALUES ('test@example.com', 'analyst')
      ON CONFLICT (email) DO NOTHING
    `);

    // Add test dashboard
    await pool.query(`
      INSERT INTO dashboards (display_name, tableau_url, description)
      VALUES (
        'Sample Dashboard',
        'https://prod-useast-a.online.tableau.com/t/site/views/dashboard',
        'Test dashboard for development'
      )
      ON CONFLICT DO NOTHING
    `);

    console.log('✓ Database seeded successfully');
    await pool.end();
  } catch (error) {
    console.error('✗ Seeding failed:', error);
    process.exit(1);
  }
}

seed();
```

Run seed script:

```bash
npx ts-node scripts/seed.ts
```

## ⚙️ Configuration

### Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `DATABASE_URL` | Yes | - | PostgreSQL connection string |
| `ENCRYPTION_KEY` | Yes | - | 64-char hex key for encryption |
| `NODE_ENV` | No | `development` | Environment mode |
| `PORT` | No | `3000` | Backend server port |
| `CORS_ORIGINS` | No | `*` | Allowed CORS origins |
| `SESSION_SECRET` | No | auto-generated | Express session secret |
| `LOG_LEVEL` | No | `info` | Logging verbosity |

### PostgreSQL Connection Formats

```bash
# Basic format
DATABASE_URL=postgres://localhost:5432/analytics_portal

# With username/password
DATABASE_URL=postgres://username:password@localhost:5432/analytics_portal

# With SSL (not needed locally)
DATABASE_URL=postgres://localhost:5432/analytics_portal?ssl=true

# Different port
DATABASE_URL=postgres://localhost:5433/analytics_portal
```

### Tableau Configuration

To test Tableau integration locally:

1. Navigate to: http://localhost:5173/admin/tableau
2. Enter your Tableau Connected App credentials
3. Test connection
4. Add dashboards to test embedding

**Note:** Tableau embedding works locally but requires valid Connected App credentials.

### SAML Configuration

SAML SSO requires a public callback URL, which is challenging locally. Options:

**Option 1: Use ngrok for local testing**

```bash
# Install ngrok
npm install -g ngrok

# Expose local server
ngrok http 3000

# Use ngrok URL as callback
# https://abc123.ngrok.io/auth/saml/callback
```

**Option 2: Skip SAML and use direct admin login**

For local development, use the admin login at `/admin/login` instead of SAML.

## 🐛 Troubleshooting

### "Cannot find module" errors

```bash
# Clear node_modules and reinstall
rm -rf node_modules package-lock.json
npm install
```

### Port already in use

```bash
# Find process using port 3000
lsof -i :3000

# Kill process
kill -9 <PID>

# Or use different port
PORT=3001 npm run dev
```

### Database connection fails

```bash
# Check PostgreSQL is running
pg_isready

# If not running (macOS with Homebrew):
brew services start postgresql@15

# Linux (systemd):
sudo systemctl start postgresql

# Check connection manually
psql postgres://localhost:5432/analytics_portal
```

### ENCRYPTION_KEY errors

```bash
# Generate new key
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# Ensure it's in .env
echo "ENCRYPTION_KEY=<your-key>" >> .env

# Restart dev server
npm run dev
```

### Migrations fail

```bash
# Check database exists
psql -l | grep analytics_portal

# Drop and recreate
dropdb analytics_portal
createdb analytics_portal

# Migrations will run automatically when you start the server
npm run dev
```

### Frontend can't reach backend

```bash
# Check backend is running
curl http://localhost:3000/health

# Check CORS configuration
# In src/server.ts, ensure CORS allows localhost:5173

# Verify Vite proxy configuration
# In client/vite.config.ts:
server: {
  proxy: {
    '/api': 'http://localhost:3000',
    '/auth': 'http://localhost:3000'
  }
}
```

## 🔧 Development Tools

### Recommended VS Code Extensions

- **ESLint**: Linting
- **Prettier**: Code formatting
- **TypeScript**: Language support
- **PostgreSQL**: Database management
- **Thunder Client**: API testing (alternative to Postman)
- **GitLens**: Git history and blame

### VS Code Settings

Create `.vscode/settings.json`:

```json
{
  "editor.formatOnSave": true,
  "editor.codeActionsOnSave": {
    "source.fixAll.eslint": true
  },
  "typescript.tsdk": "node_modules/typescript/lib",
  "files.exclude": {
    "**/node_modules": true,
    "**/dist": true
  }
}
```

### API Testing

**Using curl:**

```bash
# Health check
curl http://localhost:3000/health

# Get dashboards
curl http://localhost:3000/api/dashboards

# Login (requires SAML)
curl -X POST http://localhost:3000/api/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"admin123"}'
```

**Using Postman/Thunder Client:**

Import this collection:

```json
{
  "info": {
    "name": "Analytics Portal API"
  },
  "item": [
    {
      "name": "Health Check",
      "request": {
        "method": "GET",
        "url": "http://localhost:3000/health"
      }
    },
    {
      "name": "Get Dashboards",
      "request": {
        "method": "GET",
        "url": "http://localhost:3000/api/dashboards"
      }
    }
  ]
}
```

## 🔐 Working with Encryption

### Test Encryption/Decryption

Create `scripts/test-crypto.ts`:

```typescript
import CryptoService from '../src/services/crypto.service';

// Test data
const sensitive = 'my-secret-tableau-key';

// Encrypt
const encrypted = CryptoService.encrypt(sensitive);
console.log('Encrypted:', encrypted);

// Decrypt
const decrypted = CryptoService.decrypt(encrypted);
console.log('Decrypted:', decrypted);

// Verify
console.log('Match:', sensitive === decrypted);
```

Run test:

```bash
npx ts-node scripts/test-crypto.ts
```

## 📝 Git Workflow

### Branch Strategy

```bash
# Create feature branch
git checkout -b feature/new-dashboard-view

# Make changes
git add .
git commit -m "Add new dashboard view"

# Push to remote
git push origin feature/new-dashboard-view

# Create pull request on GitHub
```

### Commit Message Convention

```bash
# Format: <type>: <description>

# Examples:
git commit -m "feat: add user preferences page"
git commit -m "fix: resolve SAML authentication bug"
git commit -m "docs: update deployment guide"
git commit -m "refactor: simplify database connection logic"
git commit -m "test: add unit tests for crypto service"
```

## 🧪 Testing

### Unit Tests

```typescript
// Example: src/services/__tests__/crypto.service.test.ts
import CryptoService from '../crypto.service';

describe('CryptoService', () => {
  it('should encrypt and decrypt correctly', () => {
    const data = 'sensitive-data';
    const encrypted = CryptoService.encrypt(data);
    const decrypted = CryptoService.decrypt(encrypted);
    expect(decrypted).toBe(data);
  });
});
```

### Integration Tests

```typescript
// Example: src/__tests__/api.test.ts
import request from 'supertest';
import app from '../server';

describe('API Endpoints', () => {
  it('GET /health returns 200', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
  });
});
```

## 🚀 Hot Reload & Fast Refresh

The development setup includes:

- **Vite Hot Module Replacement (HMR)**: Frontend changes reflect instantly
- **Nodemon**: Backend restarts automatically on file changes
- **TypeScript Watch Mode**: Compiles TypeScript on save

**How it works:**

1. Edit a React component → Browser updates instantly (no refresh)
2. Edit backend code → Server restarts automatically
3. Edit TypeScript types → Both frontend and backend recompile

## 📚 Additional Resources

- **Node.js Docs**: https://nodejs.org/docs
- **React Docs**: https://react.dev
- **TypeScript Handbook**: https://www.typescriptlang.org/docs
- **PostgreSQL Tutorial**: https://www.postgresqltutorial.com
- **Vite Guide**: https://vitejs.dev/guide
- **Express.js**: https://expressjs.com

## 🎉 Next Steps

Now that you're set up locally:

1. ✅ Explore the codebase
2. ✅ Configure Tableau integration
3. ✅ Test SAML authentication (using ngrok)
4. ✅ Add sample dashboards
5. ✅ Make your first code change
6. ✅ Write tests for new features
7. ✅ Deploy to staging/production

---

**📖 Related Documentation:**
- [Quick Start Guide](../QUICK_START.md)
- [Deployment Guide](../DEPLOYMENT.md)
- [Security Guide](../SECURITY.md)
- [Heroku Deployment](HEROKU.md)
- [Docker Deployment](DOCKER.md)
