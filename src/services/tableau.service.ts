import jwt from 'jsonwebtoken';
import { randomUUID } from 'crypto';
import pool from '../config/database';
import { TableauConfig } from '../types';
import axios from 'axios';

export class TableauService {
  // Get Tableau configuration from database
  static async getConfig(): Promise<TableauConfig | null> {
    const result = await pool.query('SELECT * FROM tableau_config ORDER BY id DESC LIMIT 1');
    return result.rows.length > 0 ? result.rows[0] : null;
  }

  // Update Tableau configuration
  static async updateConfig(config: Partial<TableauConfig>): Promise<TableauConfig> {
    const { client_id, secret_id, secret_key, server_url } = config;

    // Check if config exists
    const existing = await pool.query('SELECT id FROM tableau_config LIMIT 1');

    let result;
    if (existing.rows.length > 0) {
      // Update existing config
      result = await pool.query(
        `UPDATE tableau_config
         SET client_id = $1, secret_id = $2, secret_key = $3, server_url = $4, updated_at = NOW()
         WHERE id = $5
         RETURNING *`,
        [client_id, secret_id, secret_key, server_url, existing.rows[0].id]
      );
    } else {
      // Insert new config
      result = await pool.query(
        `INSERT INTO tableau_config (client_id, secret_id, secret_key, server_url, updated_at)
         VALUES ($1, $2, $3, $4, NOW())
         RETURNING *`,
        [client_id, secret_id, secret_key, server_url]
      );
    }

    return result.rows[0];
  }

  // Generate Tableau JWT token for embedding
  static async generateJWT(username: string, scopes: string[] = ['tableau:views:embed']): Promise<string> {
    const config = await this.getConfig();

    if (!config) {
      throw new Error('Tableau configuration not found');
    }

    const payload = {
      iss: config.client_id,
      sub: username,
      aud: 'tableau',
      exp: Math.floor(Date.now() / 1000) + 10 * 60, // 10 minutes
      jti: randomUUID(),
      scp: scopes,
    };

    const token = jwt.sign(payload, config.secret_key, {
      algorithm: 'HS256',
      header: {
        kid: config.secret_id,
        iss: config.client_id,
      },
    });

    return token;
  }

  // Test Tableau connection and validate credentials
  static async testConnection(config: Partial<TableauConfig>): Promise<{ success: boolean; message: string }> {
    try {
      const { client_id, secret_id, secret_key, server_url } = config;

      // Basic validation
      if (!client_id || !secret_id || !secret_key || !server_url) {
        return { success: false, message: 'All fields are required' };
      }

      // Validate Client ID format (should be UUID)
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if (!uuidRegex.test(client_id)) {
        return { success: false, message: 'Client ID must be in UUID format (e.g., 12345678-1234-1234-1234-123456789abc)' };
      }

      // Validate Secret ID format (should be UUID)
      if (!uuidRegex.test(secret_id)) {
        return { success: false, message: 'Secret ID must be in UUID format (e.g., 12345678-1234-1234-1234-123456789abc)' };
      }

      // Validate URL format
      let baseUrl: string;
      try {
        const url = new URL(server_url);
        baseUrl = url.origin;
      } catch {
        return { success: false, message: 'Invalid Tableau Server URL format. Use format: https://your-server.com or https://10az.online.tableau.com/#/site/yoursite' };
      }

      // Extract site name (for Tableau Cloud)
      const siteMatch = server_url.match(/#\/site\/([^/]+)/);
      const siteName = siteMatch ? siteMatch[1] : '';

      console.log(`🔍 Testing Tableau connection to: ${baseUrl}`);
      if (siteName) {
        console.log(`🔍 Site name detected: ${siteName}`);
      }

      // Step 1: Validate JWT token generation with Connected App credentials
      console.log('🔍 Validating JWT token generation...');
      try {
        const testJWT = jwt.sign(
          {
            iss: client_id,
            sub: 'test-user@example.com',
            aud: 'tableau',
            exp: Math.floor(Date.now() / 1000) + 60,
            jti: randomUUID(),
            scp: ['tableau:views:embed'],
          },
          secret_key,
          {
            algorithm: 'HS256',
            header: {
              kid: secret_id,
              iss: client_id,
            },
          }
        );

        const decoded = jwt.decode(testJWT, { complete: true });
        if (!decoded) {
          return { success: false, message: 'Failed to generate valid JWT token. Please check your Secret Key.' };
        }

        console.log('✅ JWT token generation successful');
      } catch (error: any) {
        return { success: false, message: `JWT token generation failed: ${error.message}. Please verify your credentials.` };
      }

      // Step 2: Verify Tableau server is reachable
      console.log('🔍 Checking if Tableau server is reachable...');
      try {
        const response = await axios.get(baseUrl, {
          timeout: 10000,
          validateStatus: () => true, // Accept any status
          maxRedirects: 0, // Don't follow redirects
        });

        // Any response (even 4xx/5xx) means the server exists
        if (response.status) {
          console.log(`✅ Server responded with status ${response.status}`);

          return {
            success: true,
            message: `✅ Connection test passed! Server is reachable and JWT token generation works. Note: Full authentication can only be verified when embedding dashboards.${siteName ? ` Site: "${siteName}"` : ''}`,
          };
        }
      } catch (error: any) {
        // Handle network errors
        if (error.code === 'ECONNREFUSED') {
          return {
            success: false,
            message: `❌ Cannot connect to ${baseUrl}. The server is not accessible. Please verify:\n• The Server URL is correct\n• The server is running\n• There are no firewall restrictions`,
          };
        }

        if (error.code === 'ETIMEDOUT' || error.code === 'ECONNABORTED') {
          return {
            success: false,
            message: `❌ Connection to ${baseUrl} timed out. Please verify:\n• The Server URL is correct\n• The server is accessible from your network\n• There are no firewall or proxy restrictions`,
          };
        }

        if (error.code === 'ENOTFOUND') {
          return {
            success: false,
            message: `❌ Server not found: ${baseUrl}. Please verify:\n• The Server URL is correct\n• There are no typos in the URL\n• The domain exists and is accessible`,
          };
        }

        // If we got a response with error (like 301 redirect), the server exists
        if (error.response?.status) {
          console.log(`✅ Server responded with status ${error.response.status}`);

          return {
            success: true,
            message: `✅ Connection test passed! Server is reachable and JWT token generation works. Note: Full authentication can only be verified when embedding dashboards.${siteName ? ` Site: "${siteName}"` : ''}`,
          };
        }

        // Unknown error
        return {
          success: false,
          message: `❌ Connection test failed: ${error.message}. Please verify your Server URL.`,
        };
      }

      return {
        success: true,
        message: `✅ Connection test passed! JWT token generation verified.${siteName ? ` Site: "${siteName}"` : ''}`,
      };
    } catch (error: any) {
      console.error('❌ Test connection error:', error);
      return { success: false, message: error.message || 'Connection test failed' };
    }
  }
}
