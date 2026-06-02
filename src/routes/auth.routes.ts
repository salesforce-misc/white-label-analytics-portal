import { Router, Request, Response, NextFunction } from 'express';
import passport from 'passport';
import { AdminPasswordService } from '../services/admin-password.service';
import { SAMLService } from '../services/saml.service';
import { TCMBootstrapService } from '../services/tcm-bootstrap.service';
import { TableauRestService } from '../services/tableau-rest.service';

const router = Router();

// Middleware to reload SAML strategy dynamically
async function reloadSAMLStrategy(req: Request, res: Response, next: NextFunction) {
  try {
    const strategy = await SAMLService.createStrategy();
    if (strategy) {
      passport.use('saml', strategy);
      console.log('✓ SAML strategy reloaded with latest configuration');
    }
    next();
  } catch (error) {
    console.error('Failed to reload SAML strategy:', error);
    next(error);
  }
}

// Admin password login (bypasses SAML)
router.post('/admin-login', async (req: Request, res: Response) => {
  try {
    const { password } = req.body;

    if (!password) {
      return res.status(400).json({ error: 'Password is required' });
    }

    const isValid = await AdminPasswordService.verifyPassword(password);

    if (!isValid) {
      return res.status(401).json({ error: 'Invalid password' });
    }

    // Create admin session
    const adminUser = {
      id: 0,
      email: 'admin@portal',
      role: 'admin',
      is_admin: true,
    };

    req.login(adminUser, (err) => {
      if (err) {
        return res.status(500).json({ error: 'Failed to create session' });
      }
      res.json({ success: true, user: adminUser });
    });
  } catch (error) {
    console.error('Admin login error:', error);
    res.status(500).json({ error: 'Login failed' });
  }
});

// Initiate SAML login (reload strategy first to pick up config changes)
router.get('/login', reloadSAMLStrategy, passport.authenticate('saml', { failureRedirect: '/login-error' }));

// SAML callback endpoint
router.post(
  '/saml/callback',
  passport.authenticate('saml', { failureRedirect: '/login-error' }),
  async (req: Request, res: Response) => {
    // Successful authentication
    const user = req.user as any;
    const userEmail = user?.email;

    if (userEmail) {
      console.log('🎯 User authenticated via SAML, initiating UAT sign-in...');
      console.log('   User Email:', userEmail);

      try {
        // Import UAT services
        const { UATAuthService } = require('../services/uat-auth.service');
        const { TableauRestService } = require('../services/tableau-rest.service');

        // Sign in to Tableau Cloud Manager with UAT
        console.log('\n🔑 Step 1: Signing in to TCM with UAT...');
        const tcmSession = await UATAuthService.signInWithUAT(userEmail);

        // Store TCM session token in user session
        req.session.tcmSessionToken = tcmSession.sessionToken;
        req.session.tcmTenantId = tcmSession.tenantId;
        req.session.tcmExpiresAt = tcmSession.expiresAt;

        console.log('✅ TCM sign-in successful');
        console.log('   Session Token:', tcmSession.sessionToken.substring(0, 20) + '...');

        // Sign in to all Tableau sites with UAT
        console.log('\n🔑 Step 2: Signing in to Tableau REST API sites...');
        const tableauSessions = await TableauRestService.signInAll(userEmail);

        // Store Tableau sessions in user session
        req.session.tableauSessions = {};
        tableauSessions.forEach((session, siteName) => {
          req.session.tableauSessions[siteName] = {
            token: session.token,
            siteId: session.siteId,
            userId: session.userId,
            expiresAt: session.expiresAt
          };
        });

        // Set last activity timestamp for idle timeout management
        req.session.lastActivity = Date.now();

        console.log('✅ UAT authentication complete!');
        console.log(`   TCM: Authenticated`);
        console.log(`   Tableau Sites: ${tableauSessions.size} site(s)`);
      } catch (error: any) {
        console.error('⚠️  UAT sign-in failed (continuing with SAML login):', error.message);
        // Don't block SAML login if UAT fails - user can still access the portal
      }
    }

    // Redirect to frontend
    res.redirect('/');
  }
);

// Initiate SAML Single Logout (SP-initiated)
router.get('/logout', reloadSAMLStrategy, async (req: Request, res: Response, next: NextFunction) => {
  try {
    // Sign out from Tableau Cloud Manager and Tableau REST APIs
    if (req.isAuthenticated() && req.user) {
      const user = req.user as any;
      const userEmail = user.email;

      if (userEmail) {
        console.log('📤 Signing out from Tableau APIs for user:', userEmail);

        // Sign out from Tableau Cloud Manager API
        try {
          await TCMBootstrapService.signOut();
        } catch (error) {
          console.error('⚠️  TCM sign out error (continuing with logout):', error);
        }

        // Sign out from all Tableau REST API sessions
        try {
          await TableauRestService.signOutAll(userEmail);
        } catch (error) {
          console.error('⚠️  Tableau REST API sign out error (continuing with logout):', error);
        }

        // Clear UAT session tokens
        if (req.session) {
          delete req.session.tcmSessionToken;
          delete req.session.tcmTenantId;
          delete req.session.tcmExpiresAt;
          delete req.session.tableauSessions;
          delete req.session.lastActivity;
        }

        console.log('✅ Tableau API sign out completed');
      }
    }

    // Check if SAML logout is configured
    const config = await SAMLService.getConfig();

    if (config && config.logout_url && req.isAuthenticated()) {
      console.log('✓ Initiating SAML Single Logout with LogoutRequest');

      // Log user session data for debugging
      console.log('📋 User session data:', JSON.stringify({
        user: req.user,
        sessionID: req.sessionID
      }, null, 2));

      // Get the SAML strategy
      const samlStrategy = passport._strategy('saml') as any;

      if (samlStrategy && typeof samlStrategy.logout === 'function') {
        // Use passport-saml's logout method to generate proper LogoutRequest
        samlStrategy.logout(req, (err: any, requestUrl: string) => {
          if (err) {
            console.error('❌ SAML logout generation error:', err);
            console.error('Error details:', JSON.stringify(err, null, 2));
            // Fall back to local logout
            req.logout((logoutErr) => {
              if (logoutErr) {
                console.error('Local logout error:', logoutErr);
              }
              res.redirect('/');
            });
          } else {
            console.log('✓ Generated SAML LogoutRequest URL:', requestUrl);

            // Log SAMLRequest details for debugging
            try {
              const url = new URL(requestUrl);
              const samlRequest = url.searchParams.get('SAMLRequest');
              const relayState = url.searchParams.get('RelayState');

              if (samlRequest) {
                console.log('✓ SAMLRequest length:', samlRequest.length, 'characters');
                console.log('✓ RelayState:', relayState || '(none)');

                // Try to decode and log the LogoutRequest XML
                try {
                  const decoded = Buffer.from(samlRequest, 'base64');
                  const pako = require('pako');
                  const inflated = pako.inflateRaw(decoded, { to: 'string' });
                  console.log('📄 LogoutRequest XML:', inflated);
                } catch (decodeErr) {
                  console.log('⚠ Could not decode/inflate SAMLRequest (this is normal for some encodings)');
                }
              }
            } catch (logErr) {
              console.error('Error logging SAMLRequest details:', logErr);
            }

            // Destroy local session before redirecting
            req.logout((logoutErr) => {
              if (logoutErr) {
                console.error('Local logout error:', logoutErr);
              }
              console.log('✓ Local session destroyed');
              console.log('✓ Redirecting to Salesforce logout endpoint (HTTP Redirect binding)');

              // Simply redirect to the logout URL generated by passport-saml
              // This uses HTTP Redirect binding (GET with query parameters)
              res.redirect(requestUrl);
            });
          }
        });
      } else {
        // Strategy doesn't support logout, fall back to local
        console.log('⚠ SAML strategy does not support logout, using local logout only');
        req.logout((err) => {
          if (err) {
            console.error('Local logout error:', err);
          }
          res.redirect('/');
        });
      }
    } else {
      // No SAML logout configured or not authenticated - just local logout
      console.log('✓ Local logout only (no SAML SLO configured or not authenticated)');
      req.logout((err) => {
        if (err) {
          console.error('Local logout error:', err);
        }
        res.redirect('/');
      });
    }
  } catch (err) {
    console.error('Error during logout:', err);
    req.logout((logoutErr) => {
      if (logoutErr) {
        console.error('Local logout error:', logoutErr);
      }
      res.redirect('/');
    });
  }
});

// Handle SAML Single Logout callback (IdP-initiated or SP-initiated response)
router.get('/saml/logout', reloadSAMLStrategy, async (req: Request, res: Response) => {
  console.log('✓ Received SAML logout callback (GET)');
  console.log('Query params:', Object.keys(req.query));
  console.log('Full query:', JSON.stringify(req.query, null, 2));

  // Check if this is an IdP-initiated LogoutRequest
  if (req.query.SAMLRequest) {
    console.log('✓ Received LogoutRequest from IdP (IdP-initiated logout)');

    try {
      const samlStrategy = passport._strategy('saml') as any;

      if (samlStrategy && typeof samlStrategy.logout === 'function') {
        // Process the LogoutRequest and generate LogoutResponse
        samlStrategy.logout(req, (err: any, responseUrl: string) => {
          if (err) {
            console.error('❌ Error processing LogoutRequest:', err);
            console.error('Error details:', JSON.stringify(err, null, 2));
            // Fall back to local logout
            req.logout((logoutErr) => {
              if (logoutErr) console.error('Local logout error:', logoutErr);
              res.redirect('/');
            });
          } else {
            console.log('✓ Generated LogoutResponse, redirecting to IdP');
            console.log('✓ LogoutResponse URL:', responseUrl);
            // Destroy local session
            req.logout((logoutErr) => {
              if (logoutErr) console.error('Local logout error:', logoutErr);
              // Redirect back to IdP with LogoutResponse
              res.redirect(responseUrl);
            });
          }
        });
        return;
      }
    } catch (error) {
      console.error('❌ Error handling IdP-initiated logout:', error);
    }
  }

  // Handle SAMLResponse (SP-initiated logout response)
  if (req.query.SAMLResponse) {
    console.log('✅ Received SAMLResponse from Salesforce - logout completed on IdP side');
    console.log('SAMLResponse length:', (req.query.SAMLResponse as string).length);
    console.log('RelayState:', req.query.RelayState || '(none)');

    // Try to decode and log the SAMLResponse
    try {
      const samlResponse = req.query.SAMLResponse as string;
      const decoded = Buffer.from(samlResponse, 'base64');
      const pako = require('pako');
      try {
        const inflated = pako.inflateRaw(decoded, { to: 'string' });
        console.log('📄 SAMLResponse XML:', inflated);
      } catch {
        // Not compressed, use directly
        console.log('📄 SAMLResponse XML:', decoded.toString());
      }
    } catch (decodeErr) {
      console.log('⚠ Could not decode SAMLResponse');
    }
  }

  // Destroy local session if it exists
  if (req.isAuthenticated()) {
    req.logout((err) => {
      if (err) {
        console.error('Error destroying local session:', err);
      }
      console.log('✓ Local session destroyed, redirecting to home');
      res.redirect('/');
    });
  } else {
    console.log('✓ No active session, redirecting to home');
    res.redirect('/');
  }
});

// Also handle POST for logout callback (some IdPs use POST)
router.post('/saml/logout', reloadSAMLStrategy, async (req: Request, res: Response) => {
  console.log('✓ Received SAML logout callback (POST)');
  console.log('Body keys:', Object.keys(req.body));
  console.log('Full body:', JSON.stringify(req.body, null, 2));

  // Check if this is an IdP-initiated LogoutRequest
  if (req.body.SAMLRequest) {
    console.log('✓ Received LogoutRequest from IdP (IdP-initiated logout via POST)');

    try {
      const samlStrategy = passport._strategy('saml') as any;

      if (samlStrategy && typeof samlStrategy.logout === 'function') {
        // Process the LogoutRequest and generate LogoutResponse
        samlStrategy.logout(req, (err: any, responseUrl: string) => {
          if (err) {
            console.error('Error processing LogoutRequest:', err);
            // Fall back to local logout
            req.logout((logoutErr) => {
              if (logoutErr) console.error('Local logout error:', logoutErr);
              res.redirect('/');
            });
          } else {
            console.log('✓ Generated LogoutResponse, redirecting to IdP');
            // Destroy local session
            req.logout((logoutErr) => {
              if (logoutErr) console.error('Local logout error:', logoutErr);
              // Redirect back to IdP with LogoutResponse
              res.redirect(responseUrl);
            });
          }
        });
        return;
      }
    } catch (error) {
      console.error('Error handling IdP-initiated logout:', error);
    }
  }

  // Handle SAMLResponse (SP-initiated logout response)
  if (req.body.SAMLResponse) {
    console.log('✅ Received SAMLResponse from Salesforce (POST) - logout completed on IdP side');
    console.log('SAMLResponse length:', (req.body.SAMLResponse as string).length);
    console.log('RelayState:', req.body.RelayState || '(none)');

    // Try to decode and log the SAMLResponse
    try {
      const samlResponse = req.body.SAMLResponse as string;
      const decoded = Buffer.from(samlResponse, 'base64').toString();
      console.log('📄 SAMLResponse XML:', decoded);
    } catch (decodeErr) {
      console.log('⚠ Could not decode SAMLResponse');
    }
  }

  // Destroy local session if it exists
  if (req.isAuthenticated()) {
    req.logout((err) => {
      if (err) {
        console.error('Error destroying local session:', err);
      }
      console.log('✓ Local session destroyed, redirecting to home');
      res.redirect('/');
    });
  } else {
    console.log('✓ No active session, redirecting to home');
    res.redirect('/');
  }
});

// Get current user info
router.get('/me', (req: Request, res: Response) => {
  if (req.isAuthenticated()) {
    res.json({ user: req.user });
  } else {
    res.status(401).json({ error: 'Not authenticated' });
  }
});

// SAML metadata endpoint (for SP metadata)
router.get('/saml/metadata.xml', async (req: Request, res: Response) => {
  try {
    const strategy = req._passport?.instance._strategy('saml');
    if (strategy && typeof strategy.generateServiceProviderMetadata === 'function') {
      const metadata = strategy.generateServiceProviderMetadata(null, null);
      res.type('application/xml');
      res.send(metadata);
    } else {
      res.status(503).json({ error: 'SAML not configured' });
    }
  } catch (error) {
    res.status(500).json({ error: 'Failed to generate metadata' });
  }
});

export default router;
