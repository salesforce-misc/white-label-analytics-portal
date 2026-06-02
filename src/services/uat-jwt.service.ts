import jwt from 'jsonwebtoken';
import axios from 'axios';
import pool from '../config/database';
import { UATConfigService } from './uat-config.service';
import { TCMBootstrapService } from './tcm-bootstrap.service';

export class UATJWTService {
  private static readonly TCM_BASE_URL = 'https://cloudmanager.tableau.com/api/v1';

  // Look up actual Tableau username from TCM
  private static async lookupTableauUsername(portalEmail: string): Promise<string | null> {
    try {
      // Check cache first
      const cacheResult = await pool.query(
        `SELECT tableau_username FROM tableau_username_cache
         WHERE portal_email = $1 AND updated_at > NOW() - INTERVAL '1 hour'`,
        [portalEmail]
      );

      if (cacheResult.rows.length > 0) {
        const tableauUsername = cacheResult.rows[0].tableau_username;
        console.log(`✅ Found cached Tableau username for ${portalEmail}: ${tableauUsername}`);
        return tableauUsername;
      }

      // Query TCM for user info
      console.log(`🔍 Looking up Tableau username for portal email: ${portalEmail}`);

      const sessionToken = await TCMBootstrapService.getSessionToken();
      const tenantId = await TCMBootstrapService.getTenantId();

      if (!sessionToken || !tenantId) {
        console.log('⚠️  No TCM session available, using portal email as fallback');
        return portalEmail;
      }

      // Try to search for user by email
      const response = await axios.get(
        `${this.TCM_BASE_URL}/tenants/${tenantId}/users`,
        {
          headers: {
            'x-tableau-session-token': sessionToken,
          },
          params: {
            limit: 100,  // Get first 100 users
          },
        }
      );

      const users = response.data.users || [];
      console.log(`📋 Found ${users.length} users in tenant`);

      // Look for user matching the portal email (case-insensitive)
      const matchingUser = users.find((u: any) =>
        u.email?.toLowerCase() === portalEmail.toLowerCase() ||
        u.username?.toLowerCase() === portalEmail.toLowerCase()
      );

      if (matchingUser) {
        const tableauUsername = matchingUser.email || matchingUser.username;
        console.log(`✅ Found Tableau username: ${tableauUsername}`);

        // Cache the result
        await pool.query(
          `INSERT INTO tableau_username_cache (portal_email, tableau_username, updated_at)
           VALUES ($1, $2, NOW())
           ON CONFLICT (portal_email)
           DO UPDATE SET tableau_username = $2, updated_at = NOW()`,
          [portalEmail, tableauUsername]
        );

        return tableauUsername;
      }

      console.log(`⚠️  No matching user found in TCM for ${portalEmail}, using portal email as fallback`);
      return portalEmail;
    } catch (error: any) {
      console.error('❌ Error looking up Tableau username:', error.message);
      return portalEmail;  // Fallback to portal email
    }
  }

  // Extract configId from Java object format
  private static extractConfigId(uatConfigId: string): string {
    // Handle format: UatConfigurationId{tenantId=xxx, configId=yyy}
    const match = uatConfigId.match(/configId=([a-f0-9-]+)/i);
    if (match) {
      return match[1];
    }
    // If it's already a plain UUID, return as-is
    return uatConfigId;
  }

  // Extract tenantId from Java object format
  private static extractTenantId(uatConfigId: string): string | null {
    // Handle format: UatConfigurationId{tenantId=xxx, configId=yyy}
    const match = uatConfigId.match(/tenantId=([a-f0-9-]+)/i);
    if (match) {
      return match[1];
    }
    return null;
  }

  // Generate UAT JWT for TCM API sign-in (uses TCM admin username from API)
  static async generateUATJWT(portalEmail: string, userId?: number): Promise<string> {
    const config = userId
      ? await UATConfigService.getConfigForUser(userId)
      : await UATConfigService.getActiveConfig();

    if (!config) {
      throw new Error('No active UAT configuration found. Please configure UAT first.');
    }

    // Get TCM admin username from TCM API (issuer of the JWT)
    const { TCMBootstrapService } = require('./tcm-bootstrap.service');
    const tcmAdminUsername = await TCMBootstrapService.getUsername();

    if (!tcmAdminUsername) {
      throw new Error('Unable to retrieve TCM username from TCM API. Please ensure you have completed TCM bootstrap and the session is still valid.');
    }

    // Portal user is the subject (who is accessing on whose behalf)
    const portalUser = portalEmail;

    // Extract tenant ID for the required claim
    const tenantId = this.extractTenantId(config.uat_config_id) || config.tenant_id;

    const now = Math.floor(Date.now() / 1000);
    const payload = {
      iss: config.issuer_url,  // REQUIRED: Unique issuer URI
      username: tcmAdminUsername,  // REQUIRED: TCM user who generated the PAT (from UAT config)
      sub: portalUser,  // OPTIONAL: Portal user (on whose behalf the action is performed)
      'https://tableau.com/tenantId': tenantId,  // REQUIRED: Tenant ID
      scp: config.scopes || [],  // OPTIONAL: Access scopes
      exp: now + 5 * 60, // REQUIRED: Expiration time (5 minutes)
      iat: now,  // REQUIRED: Issue time
    };

    console.log('🔐 Generating UAT JWT for TCM API');
    console.log('   Portal User (sub):', portalUser);
    console.log('   TCM Admin (username):', tcmAdminUsername, '(fetched from TCM API)');
    console.log('   Raw config_id from DB:', config.uat_config_id);
    console.log('   Issuer URL (iss claim):', config.issuer_url);
    console.log('   Extracted tenantId:', tenantId);
    console.log('   Key ID:', config.key_id);
    console.log('   Scopes:', config.scopes);
    console.log('   Private Key Length:', config.private_key?.length || 0);
    console.log('   Private Key Start:', config.private_key?.substring(0, 50) || 'N/A');

    const token = jwt.sign(payload, config.private_key, {
      algorithm: 'RS256',
      header: {
        alg: 'RS256',
        kid: config.key_id,
        typ: 'JWT',
      },
    });

    console.log('✅ UAT JWT generated successfully for TCM API');
    console.log('   JWT Payload:', JSON.stringify(payload, null, 2));
    console.log('   JWT Format: [header].[payload].[signature]');
    console.log('   JWT Length:', token.length);
    console.log('   JWT Start:', token.substring(0, 50) + '...');
    console.log('   JWT End:', '...' + token.substring(token.length - 50));

    // Verify it has 3 parts
    const parts = token.split('.');
    console.log('   JWT Parts Count:', parts.length, '(should be 3)');

    return token;
  }

  // Generate UAT JWT for Tableau REST API sign-in (uses portal user's email as username)
  static async generateUATJWTForTableau(portalEmail: string, userId?: number): Promise<string> {
    const config = userId
      ? await UATConfigService.getConfigForUser(userId)
      : await UATConfigService.getActiveConfig();

    if (!config) {
      throw new Error('No active UAT configuration found. Please configure UAT first.');
    }

    // For Tableau REST API, use the portal user's email as the username
    const username = portalEmail;

    // Extract tenant ID for the required claim
    const tenantId = this.extractTenantId(config.uat_config_id) || config.tenant_id;

    const now = Math.floor(Date.now() / 1000);
    const payload = {
      iss: config.issuer_url,  // REQUIRED: Unique issuer URI
      username: username,  // REQUIRED: Portal user's email (for Tableau REST API)
      sub: username,  // OPTIONAL: Portal user (same as username for Tableau REST API)
      'https://tableau.com/tenantId': tenantId,  // REQUIRED: Tenant ID
      scp: config.scopes || [],  // OPTIONAL: Access scopes
      exp: now + 5 * 60, // REQUIRED: Expiration time (5 minutes)
      iat: now,  // REQUIRED: Issue time
    };

    console.log('🔐 Generating UAT JWT for Tableau REST API');
    console.log('   Portal User (username & sub):', username);
    console.log('   Raw config_id from DB:', config.uat_config_id);
    console.log('   Issuer URL (iss claim):', config.issuer_url);
    console.log('   Extracted tenantId:', tenantId);
    console.log('   Key ID:', config.key_id);
    console.log('   Scopes:', config.scopes);

    const token = jwt.sign(payload, config.private_key, {
      algorithm: 'RS256',
      header: {
        alg: 'RS256',
        kid: config.key_id,
        typ: 'JWT',
      },
    });

    console.log('✅ UAT JWT generated successfully for Tableau REST API');
    console.log('   JWT Payload:', JSON.stringify(payload, null, 2));
    console.log('   JWT Length:', token.length);

    // Verify it has 3 parts
    const parts = token.split('.');
    console.log('   JWT Parts Count:', parts.length, '(should be 3)');

    return token;
  }

  // Generate UAT JWT for testing (uses test email for both username and sub)
  static async generateUATJWTForTesting(testEmail: string, userId?: number): Promise<string> {
    const config = userId
      ? await UATConfigService.getConfigForUser(userId)
      : await UATConfigService.getActiveConfig();

    if (!config) {
      throw new Error('No active UAT configuration found. Please configure UAT first.');
    }

    // For testing, use the test email for BOTH username and sub
    // This allows testing via Postman with different user identities
    const username = testEmail;
    const subject = testEmail;

    // Extract tenant ID for the required claim
    const tenantId = this.extractTenantId(config.uat_config_id) || config.tenant_id;

    const now = Math.floor(Date.now() / 1000);
    const payload = {
      iss: config.issuer_url,  // REQUIRED: Unique issuer URI
      username: username,  // REQUIRED: Test email (for testing purposes)
      sub: subject,  // OPTIONAL: Test email (same as username for testing)
      'https://tableau.com/tenantId': tenantId,  // REQUIRED: Tenant ID
      scp: config.scopes || [],  // OPTIONAL: Access scopes
      exp: now + 5 * 60, // REQUIRED: Expiration time (5 minutes)
      iat: now,  // REQUIRED: Issue time
    };

    console.log('🔐 Generating UAT JWT for TESTING (Test TCM/Tableau buttons)');
    console.log('   Test Email (username & sub):', testEmail);
    console.log('   Raw config_id from DB:', config.uat_config_id);
    console.log('   Issuer URL (iss claim):', config.issuer_url);
    console.log('   Extracted tenantId:', tenantId);
    console.log('   Key ID:', config.key_id);
    console.log('   Scopes:', config.scopes);

    const token = jwt.sign(payload, config.private_key, {
      algorithm: 'RS256',
      header: {
        alg: 'RS256',
        kid: config.key_id,
        typ: 'JWT',
      },
    });

    console.log('✅ UAT JWT generated successfully for TESTING');
    console.log('   JWT Payload:', JSON.stringify(payload, null, 2));
    console.log('   JWT Length:', token.length);

    // Verify it has 3 parts
    const parts = token.split('.');
    console.log('   JWT Parts Count:', parts.length, '(should be 3)');

    return token;
  }

  // Test UAT JWT by signing in to TCM
  static async testUATJWTWithTCM(testEmail: string): Promise<any> {
    try {
      console.log('🧪 Testing UAT JWT with Tableau Cloud Manager...');

      // Generate UAT JWT for testing (uses testEmail for both username and sub)
      const uatJWT = await this.generateUATJWTForTesting(testEmail);

      // Try to sign in to TCM with the UAT JWT
      console.log('📡 POST https://cloudmanager.tableau.com/api/v1/jwt/login');
      console.log('📡 Request Body:', JSON.stringify({ token: '<UAT JWT>' }, null, 2));

      const response = await axios.post(
        'https://cloudmanager.tableau.com/api/v1/jwt/login',
        {
          token: uatJWT,
        },
        {
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
          },
        }
      );

      console.log('✅ TCM JWT Login Successful!');
      console.log('📡 Response Status:', response.status);
      console.log('📡 Response Body:', JSON.stringify(response.data, null, 2));

      return {
        success: true,
        data: response.data,
      };
    } catch (error: any) {
      console.error('❌ TCM JWT Login Failed!');
      console.error('📡 Response Status:', error.response?.status);
      console.error('📡 Response Body:', JSON.stringify(error.response?.data, null, 2));

      return {
        success: false,
        status: error.response?.status,
        error: error.response?.data || error.message,
      };
    }
  }

  // Decode JWT for debugging (without verification)
  static decodeJWT(token: string): any {
    return jwt.decode(token, { complete: true });
  }
}
