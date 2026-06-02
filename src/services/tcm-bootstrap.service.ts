import axios from 'axios';
import pool from '../config/database';
import { CryptoService } from './crypto.service';

interface BootstrapResponse {
  sessionToken: string;
  tenantId: string;
  expiresAt: string;
}

export class TCMBootstrapService {
  private static TCM_BASE_URL = 'https://cloudmanager.tableau.com/api/v1';

  // Bootstrap login to TCM
  static async bootstrapLogin(patName: string, patSecret: string): Promise<BootstrapResponse> {
    try {
      console.log('🔍 Attempting TCM bootstrap login...');
      console.log('   PAT Name:', patName);
      console.log('   PAT Secret Length:', patSecret ? patSecret.length : 0);
      console.log('   PAT Secret (first 10 chars):', patSecret ? patSecret.substring(0, 10) + '...' : 'NULL');
      console.log('   API Endpoint:', `${this.TCM_BASE_URL}/pat/login`);

      // According to Tableau Cloud Manager API docs, the request body should be { "token": "secret" }
      const response = await axios.post(
        `${this.TCM_BASE_URL}/pat/login`,
        {
          token: patSecret,
        },
        {
          headers: {
            'Content-Type': 'application/json',
          },
        }
      );

      const { sessionToken, tenantId, userId } = response.data;
      const expiresAt = new Date(Date.now() + 4 * 60 * 60 * 1000); // 4 hours

      console.log('✅ TCM Bootstrap successful');
      console.log('   Session expires at:', expiresAt.toISOString());
      console.log('   Tenant ID:', tenantId);

      // Store encrypted credentials and session token
      const encryptedSecret = CryptoService.encrypt(patSecret);

      // Delete existing bootstrap records and insert new one
      await pool.query('DELETE FROM tcm_bootstrap');
      await pool.query(
        `INSERT INTO tcm_bootstrap (pat_name, pat_secret_encrypted, session_token, session_expires_at, tenant_id, user_id, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, NOW(), NOW())`,
        [patName, encryptedSecret, sessionToken, expiresAt, tenantId, userId]
      );

      console.log('✅ Bootstrap credentials stored');

      return { sessionToken, tenantId, expiresAt: expiresAt.toISOString() };
    } catch (error: any) {
      console.error('❌ TCM Bootstrap failed:', error.response?.data || error.message);
      console.error('   HTTP Status:', error.response?.status);
      console.error('   Status Text:', error.response?.statusText);
      console.error('   Response Headers:', error.response?.headers);
      console.error('   Full Error:', JSON.stringify(error.response?.data, null, 2));

      if (error.response?.status === 401) {
        throw new Error('Invalid PAT credentials. Please verify your PAT token secret.');
      }

      if (error.response?.status === 404) {
        throw new Error('TCM API endpoint not found. Please verify your Tableau Cloud Manager access.');
      }

      if (error.response?.status === 500) {
        const errorMsg = error.response?.data?.message || 'Internal server error from Tableau Cloud Manager API';
        throw new Error(
          `TCM API Internal Error: ${errorMsg}. This may indicate the PAT has been revoked, expired, or the TCM service is experiencing issues.`
        );
      }

      throw new Error(
        `TCM Bootstrap failed: ${error.response?.data?.message || error.message}`
      );
    }
  }

  // Get current valid session token (with automatic refresh)
  static async getSessionToken(): Promise<string | null> {
    // Check for valid (non-expired) token
    let result = await pool.query(
      `SELECT session_token, session_expires_at FROM tcm_bootstrap
       WHERE session_expires_at > NOW()
       ORDER BY id DESC LIMIT 1`
    );

    if (result.rows.length > 0) {
      console.log(
        '✅ Valid TCM session token found. Expires at:',
        result.rows[0].session_expires_at
      );
      return result.rows[0].session_token;
    }

    // Token is expired or missing - attempt automatic refresh
    console.log('🔄 TCM session expired. Attempting automatic refresh...');

    // Get stored PAT credentials
    const credResult = await pool.query(
      `SELECT pat_name, pat_secret_encrypted FROM tcm_bootstrap ORDER BY id DESC LIMIT 1`
    );

    if (credResult.rows.length === 0 || !credResult.rows[0].pat_secret_encrypted) {
      console.log('❌ No stored PAT credentials found for automatic refresh');
      return null;
    }

    try {
      // Decrypt PAT secret and refresh session
      const patSecret = CryptoService.decrypt(credResult.rows[0].pat_secret_encrypted);
      const patName = credResult.rows[0].pat_name;

      console.log('🔑 Refreshing TCM session with stored PAT...');
      const bootstrapResult = await this.bootstrapLogin(patName, patSecret);

      return bootstrapResult.sessionToken;
    } catch (error: any) {
      console.error('❌ Failed to automatically refresh TCM session:', error.message);
      return null;
    }
  }

  // Check if bootstrap is configured
  static async isBootstrapped(): Promise<boolean> {
    const result = await pool.query('SELECT COUNT(*) FROM tcm_bootstrap WHERE session_token IS NOT NULL');
    return result.rows[0].count > 0;
  }

  // Get tenant ID from bootstrap
  static async getTenantId(): Promise<string | null> {
    const result = await pool.query(
      `SELECT tenant_id FROM tcm_bootstrap
       ORDER BY id DESC LIMIT 1`
    );

    if (result.rows.length === 0 || !result.rows[0].tenant_id) {
      console.log('⚠️ No tenant ID found in bootstrap');
      return null;
    }

    return result.rows[0].tenant_id;
  }

  // Get username from TCM API using userId and tenantId
  static async getUsername(): Promise<string | null> {
    console.log('\n🔍 === GETTING USERNAME FROM TCM API ===');

    try {
      // Step 1: Get session token
      const sessionToken = await this.getSessionToken();
      console.log('   Step 1 - Session Token:', sessionToken ? `${sessionToken.substring(0, 20)}...` : 'NULL');

      if (!sessionToken) {
        console.log('⚠️  FAILED: Missing session token - TCM bootstrap may have expired');
        return null;
      }

      // Step 2: Get tenant ID
      const tenantId = await this.getTenantId();
      console.log('   Step 2 - Tenant ID:', tenantId || 'NULL');

      if (!tenantId) {
        console.log('⚠️  FAILED: Missing tenant ID - TCM bootstrap may be incomplete');
        return null;
      }

      // Step 3: Get userId from bootstrap table
      console.log('   Step 3 - Querying database for user_id...');
      const result = await pool.query(
        `SELECT user_id, pat_name, created_at FROM tcm_bootstrap
         ORDER BY id DESC LIMIT 1`
      );

      console.log('   Step 3 - Query result rows:', result.rows.length);
      if (result.rows.length > 0) {
        console.log('   Step 3 - Bootstrap record:', JSON.stringify(result.rows[0], null, 2));
      }

      if (result.rows.length === 0) {
        console.log('⚠️  FAILED: No bootstrap record found in database');
        return null;
      }

      const userId = result.rows[0].user_id;
      console.log('   Step 3 - User ID from DB:', userId || 'NULL');

      if (!userId) {
        console.log('⚠️  FAILED: No user ID found in bootstrap record - this means PAT login did not return userId');
        return null;
      }

      // Step 4: Call TCM API to get user details
      const apiUrl = `${this.TCM_BASE_URL}/tenants/${tenantId}/users/${userId}`;
      console.log(`   Step 4 - Calling TCM API...`);
      console.log(`   Step 4 - URL: GET ${apiUrl}`);
      console.log(`   Step 4 - Session Token (first 20 chars): ${sessionToken.substring(0, 20)}...`);

      const response = await axios.get(apiUrl, {
        headers: {
          'x-tableau-session-token': sessionToken,
        },
      });

      console.log('   Step 4 - API Response Status:', response.status);
      console.log('   Step 4 - API Response Data:', JSON.stringify(response.data, null, 2));

      // Extract from nested user object (API returns { user: { userName, email, ... } })
      const user = response.data.user;
      if (!user) {
        console.log('⚠️  FAILED: No "user" object found in API response');
        console.log('   Available fields:', Object.keys(response.data).join(', '));
        return null;
      }

      const username = user.userName || user.username || user.email;
      console.log('   Step 4 - Extracted username:', username || 'NULL');

      if (username) {
        console.log(`✅ SUCCESS: Retrieved username from TCM API: ${username}\n`);
        return username;
      } else {
        console.log('⚠️  FAILED: No userName/username/email field found in user object');
        console.log('   Available fields in user:', Object.keys(user).join(', '));
        return null;
      }
    } catch (error: any) {
      console.error('❌ EXCEPTION: Failed to fetch username from TCM API:');
      console.error('   HTTP Status:', error.response?.status);
      console.error('   Status Text:', error.response?.statusText);
      console.error('   Response Headers:', error.response?.headers);
      console.error('   Response Data:', JSON.stringify(error.response?.data, null, 2));
      console.error('   Error Message:', error.message);
      if (error.code) console.error('   Error Code:', error.code);
      return null;
    }
  }

  // Sign out from Tableau Cloud Manager API
  static async signOut(): Promise<void> {
    const sessionToken = await this.getSessionToken();

    if (!sessionToken) {
      console.log('⚠️  No active TCM session to sign out from');
      return;
    }

    try {
      console.log('📤 Signing out from Tableau Cloud Manager API...');

      await axios.post(
        `${this.TCM_BASE_URL}/auth/signout`,
        {},
        {
          headers: {
            'x-tableau-session-token': sessionToken,
          },
        }
      );

      console.log('✅ Signed out from Tableau Cloud Manager API');
    } catch (error: any) {
      console.error('❌ TCM sign out failed:', error.response?.data || error.message);
      // Don't throw error - we still want to continue with local logout
    }
  }
}
