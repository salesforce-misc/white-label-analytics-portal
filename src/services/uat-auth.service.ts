import axios from 'axios';
import pool from '../config/database';
import { UATJWTService } from './uat-jwt.service';

interface UATLoginResponse {
  sessionToken: string;
  tenantId: string;
  expiresAt: string;
}

export class UATAuthService {
  private static TCM_BASE_URL = 'https://cloudmanager.tableau.com/api/v1';
  private static sessionToken: string | null = null;
  private static tenantId: string | null = null;
  private static tokenExpiry: number | null = null;

  // Sign in with UAT JWT
  static async signInWithUAT(adminEmail: string): Promise<UATLoginResponse> {
    try {
      console.log('🔑 Signing in with UAT for:', adminEmail);

      // Generate signed JWT
      const uatJWT = await UATJWTService.generateUATJWT(adminEmail);

      // Call UAT login endpoint
      const response = await axios.post(
        `${this.TCM_BASE_URL}/uat/login`,
        {
          uat: uatJWT,
        },
        {
          headers: {
            'Content-Type': 'application/json',
          },
        }
      );

      const { sessionToken, tenantId } = response.data;
      const expiresAt = new Date(Date.now() + 4 * 60 * 60 * 1000); // 4 hours

      // Cache in memory
      this.sessionToken = sessionToken;
      this.tenantId = tenantId;
      this.tokenExpiry = expiresAt.getTime();

      console.log('✅ UAT sign-in successful');
      console.log('   Tenant ID:', tenantId);
      console.log('   Token expires at:', expiresAt.toISOString());

      // Store tenant ID in database for future use
      await pool.query(
        `UPDATE uat_config SET tenant_id = $1, updated_at = NOW() WHERE is_active = true`,
        [tenantId]
      );

      return {
        sessionToken,
        tenantId,
        expiresAt: expiresAt.toISOString(),
      };
    } catch (error: any) {
      console.error('❌ UAT sign-in failed:', error.response?.data || error.message);

      if (error.response?.status === 401) {
        throw new Error('UAT authentication failed. Please verify your UAT configuration.');
      }

      if (error.response?.status === 403) {
        throw new Error('UAT access forbidden. Please verify your scopes and permissions.');
      }

      throw new Error(
        `UAT sign-in failed: ${error.response?.data?.error?.message || error.message}`
      );
    }
  }

  // Get current valid session token (with auto-renewal)
  static async getSessionToken(adminEmail: string): Promise<string> {
    // Check if current token is still valid (with 5-minute buffer)
    if (this.sessionToken && this.tokenExpiry && Date.now() < this.tokenExpiry - 300000) {
      console.log('✅ Using cached UAT session token');
      return this.sessionToken;
    }

    // Renew session
    console.log('🔄 Renewing UAT session...');
    const result = await this.signInWithUAT(adminEmail);
    return result.sessionToken;
  }

  // Get tenant ID (fetch from database if not cached)
  static async getTenantId(): Promise<string | null> {
    // If cached in memory, return it
    if (this.tenantId) {
      return this.tenantId;
    }

    // Fetch from database
    try {
      const result = await pool.query(
        `SELECT tenant_id FROM uat_config WHERE is_active = true LIMIT 1`
      );

      if (result.rows.length > 0 && result.rows[0].tenant_id) {
        this.tenantId = result.rows[0].tenant_id;
        console.log('✅ Loaded tenant ID from database:', this.tenantId);
        return this.tenantId;
      }

      console.log('⚠️ No active UAT configuration with tenant ID found');
      return null;
    } catch (error: any) {
      console.error('❌ Failed to fetch tenant ID from database:', error.message);
      return null;
    }
  }

  // Clear session (for logout or testing)
  static clearSession(): void {
    this.sessionToken = null;
    this.tenantId = null;
    this.tokenExpiry = null;
    console.log('🔄 UAT session cleared');
  }
}
