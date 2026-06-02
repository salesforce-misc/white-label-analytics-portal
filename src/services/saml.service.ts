import { Strategy as SamlStrategy, Profile } from 'passport-saml';
import pool from '../config/database';
import { SAMLConfig, SAMLProfile } from '../types';

export class SAMLService {
  // Get SAML configuration from database
  static async getConfig(): Promise<SAMLConfig | null> {
    const result = await pool.query('SELECT * FROM saml_config ORDER BY id DESC LIMIT 1');
    return result.rows.length > 0 ? result.rows[0] : null;
  }

  // Update SAML configuration
  static async updateConfig(config: Partial<SAMLConfig>): Promise<SAMLConfig> {
    const { entry_point, issuer, cert, callback_url, logout_url } = config;

    // Check if config exists
    const existing = await pool.query('SELECT id FROM saml_config LIMIT 1');

    let result;
    if (existing.rows.length > 0) {
      // Update existing config
      result = await pool.query(
        `UPDATE saml_config
         SET entry_point = $1, issuer = $2, cert = $3, callback_url = $4, logout_url = $5, updated_at = NOW()
         WHERE id = $6
         RETURNING *`,
        [entry_point, issuer, cert, callback_url, logout_url, existing.rows[0].id]
      );
    } else {
      // Insert new config
      result = await pool.query(
        `INSERT INTO saml_config (entry_point, issuer, cert, callback_url, logout_url, updated_at)
         VALUES ($1, $2, $3, $4, $5, NOW())
         RETURNING *`,
        [entry_point, issuer, cert, callback_url, logout_url]
      );
    }

    return result.rows[0];
  }

  // Create SAML strategy dynamically from database config
  static async createStrategy(): Promise<SamlStrategy | null> {
    const config = await this.getConfig();

    if (!config) {
      console.warn('No SAML configuration found in database');
      return null;
    }

    const strategyConfig: any = {
      entryPoint: config.entry_point,
      issuer: config.issuer,
      cert: config.cert,
      callbackUrl: config.callback_url,
      acceptedClockSkewMs: 5000,
    };

    // Add Single Logout support if logout_url is configured
    if (config.logout_url) {
      strategyConfig.logoutUrl = config.logout_url;
      strategyConfig.logoutCallbackUrl = `${config.issuer}/auth/saml/logout`;
    }

    return new SamlStrategy(
      strategyConfig,
      async (profile: Profile, done: any) => {
        try {
          // Log full SAML profile for debugging
          console.log('📋 SAML Profile received:', JSON.stringify(profile, null, 2));

          // Extract email and role from SAML assertion
          const email = this.extractEmail(profile);
          const role = this.extractRole(profile);

          console.log('✓ Extracted email:', email);
          console.log('✓ Extracted role:', role);

          if (!email) {
            return done(new Error('Email not found in SAML assertion'), null);
          }

          // Upsert user in database
          const user = await this.upsertUser(email, role || 'User');

          // IMPORTANT: Preserve SAML session data for Single Logout
          // passport-saml needs nameID, nameIDFormat, and sessionIndex to generate LogoutRequest
          const userWithSAML = {
            ...user,
            nameID: profile.nameID,
            nameIDFormat: profile.nameIDFormat,
            sessionIndex: profile.sessionIndex,
          };

          console.log('✓ User with SAML session data:', JSON.stringify({
            nameID: userWithSAML.nameID,
            nameIDFormat: userWithSAML.nameIDFormat,
            sessionIndex: userWithSAML.sessionIndex
          }, null, 2));

          return done(null, userWithSAML);
        } catch (error) {
          return done(error, null);
        }
      }
    );
  }

  // Extract email/username from SAML profile
  // Prioritize username over email for Salesforce
  private static extractEmail(profile: any): string | null {
    return (
      profile.username ||
      profile['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name'] ||
      profile['urn:oid:0.9.2342.19200300.100.1.1'] || // uid OID
      profile.nameID ||
      profile.email ||
      profile['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress'] ||
      profile['urn:oid:0.9.2342.19200300.100.1.3'] ||
      null
    );
  }

  // Extract role from SAML profile
  private static extractRole(profile: any): string | null {
    return (
      profile.role ||
      profile['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/role'] ||
      profile['urn:oid:2.5.4.72'] ||
      'User'
    );
  }

  // Upsert user and check admin status
  private static async upsertUser(email: string, role: string) {
    // Upsert user
    const userResult = await pool.query(
      `INSERT INTO users (email, role, last_login, created_at)
       VALUES ($1, $2, NOW(), NOW())
       ON CONFLICT (email)
       DO UPDATE SET role = $2, last_login = NOW()
       RETURNING id, email, role`,
      [email, role]
    );

    const user = userResult.rows[0];

    // Check if user is admin
    const adminResult = await pool.query(
      'SELECT user_id FROM admin_users WHERE user_id = $1',
      [user.id]
    );

    return {
      id: user.id,
      email: user.email,
      role: user.role,
      is_admin: adminResult.rows.length > 0,
    };
  }

  // Test SAML configuration
  static async testConfig(config: Partial<SAMLConfig>): Promise<{ valid: boolean; message: string }> {
    try {
      const { entry_point, issuer, cert, callback_url, logout_url } = config;

      // Basic validation
      if (!entry_point || !issuer || !cert || !callback_url) {
        return { valid: false, message: 'Required fields: Entry Point, Issuer, Certificate, and Callback URL' };
      }

      // Validate Entry Point URL
      try {
        const entryUrl = new URL(entry_point);
        if (!entryUrl.pathname.includes('/idp/endpoint/')) {
          return {
            valid: false,
            message: 'Entry Point should end with /idp/endpoint/HttpRedirect or /idp/endpoint/HttpPost (not ?app=...)'
          };
        }
        if (entryUrl.search.includes('app=')) {
          return {
            valid: false,
            message: 'Entry Point should NOT contain ?app= parameter. Use the generic IdP endpoint for SP-initiated login.'
          };
        }
      } catch {
        return { valid: false, message: 'Invalid Entry Point URL format' };
      }

      // Validate Issuer (should be portal URL, not Salesforce URL)
      try {
        const issuerUrl = new URL(issuer);
        if (issuerUrl.hostname.includes('salesforce.com') || issuerUrl.hostname.includes('force.com')) {
          return {
            valid: false,
            message: 'Issuer should be THIS PORTAL\'S URL (https://radical-vibes-9fc3d-106dd02d3c93.herokuapp.com), NOT the Salesforce URL!'
          };
        }
        if (!issuer.includes('herokuapp.com') && !issuer.includes('localhost')) {
          return {
            valid: false,
            message: 'Issuer should be the portal URL (https://radical-vibes-9fc3d-106dd02d3c93.herokuapp.com)'
          };
        }
      } catch {
        return { valid: false, message: 'Invalid Issuer URL format' };
      }

      // Validate Callback URL
      try {
        new URL(callback_url);
        if (!callback_url.includes('/auth/saml/callback')) {
          return {
            valid: false,
            message: 'Callback URL should end with /auth/saml/callback'
          };
        }
      } catch {
        return { valid: false, message: 'Invalid Callback URL format' };
      }

      // Validate certificate format
      if (!cert.includes('BEGIN CERTIFICATE') || !cert.includes('END CERTIFICATE')) {
        return { valid: false, message: 'Invalid certificate format. Must be PEM-encoded X.509 certificate' };
      }

      // Validate Logout URL (optional)
      if (logout_url) {
        try {
          new URL(logout_url);
          if (!logout_url.includes('salesforce.com') && !logout_url.includes('force.com')) {
            return {
              valid: false,
              message: 'Logout URL should be the Salesforce SAML SLO endpoint (e.g., https://[yourdomain].my.salesforce.com/services/auth/idp/saml2/logout)'
            };
          }
        } catch {
          return { valid: false, message: 'Invalid Logout URL format' };
        }
      }

      return {
        valid: true,
        message: 'Configuration validation passed! Note: This validates format only. Test actual SAML flow by clicking "Sign in with SAML SSO".'
      };
    } catch (error: any) {
      return { valid: false, message: error.message || 'Configuration test failed' };
    }
  }
}
