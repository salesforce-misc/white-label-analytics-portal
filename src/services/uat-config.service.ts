import axios from 'axios';
import pool from '../config/database';
import { CryptoService } from './crypto.service';
import { TCMBootstrapService } from './tcm-bootstrap.service';

interface UATConfigRequest {
  configName: string;
  publicKey: string;
  scopes: string[];
  siteName?: string;  // Single site (legacy)
  siteNames?: string[];  // Multiple sites
  // tcmUsername no longer needed - it's derived from PAT at runtime
}

interface UATConfigResponse {
  id: string;
  name: string;
  publicKey: string;
  scopes: string[];
  issuerUrl: string;
}

export class UATConfigService {
  private static TCM_BASE_URL = 'https://cloudmanager.tableau.com/api/v1';

  // Get all regions to map regionUUID to pod name
  static async getAllRegions(sessionToken: string): Promise<any[]> {
    try {
      console.log('🌍 Fetching all regions from TCM...');

      const response = await axios.get(
        `${this.TCM_BASE_URL}/regions`,
        {
          headers: {
            'x-tableau-session-token': sessionToken,
          },
        }
      );

      const regions = response.data.regions || [];
      console.log(`✅ Found ${regions.length} regions`);

      // Log regions for debugging - show full structure to identify correct field names
      if (regions.length > 0) {
        console.log('   Sample region structure:', JSON.stringify(regions[0], null, 2));
      }

      regions.forEach((region: any) => {
        console.log(`   Region: ${region.name} | UUID: ${region.regionUUID || region.uuid || region.id || 'N/A'}`);
      });

      return regions;
    } catch (error: any) {
      console.error('❌ Failed to fetch regions:', error.response?.data || error.message);
      return [];
    }
  }

  // Get pod name from regionUUID
  static async getPodNameFromRegionUUID(regionUUID: string, sessionToken: string): Promise<string | null> {
    try {
      const regions = await this.getAllRegions(sessionToken);
      // Try different possible field names for region UUID
      const region = regions.find((r: any) =>
        r.regionUUID === regionUUID || r.uuid === regionUUID || r.id === regionUUID
      );

      if (region && region.name) {
        console.log(`✅ Found pod name for region ${regionUUID}: ${region.name}`);
        return region.name;
      }

      console.log(`⚠️ No pod name found for region ${regionUUID}`);
      return null;
    } catch (error: any) {
      console.error('❌ Failed to get pod name:', error);
      return null;
    }
  }

  // Get all sites for a tenant with pod name information
  static async getAllSites(sessionToken: string, tenantId: string): Promise<any[]> {
    try {
      console.log('🔍 Fetching all sites for tenant:', tenantId);
      console.log('   Using URL:', `${this.TCM_BASE_URL}/tenants/${tenantId}/sites`);

      const response = await axios.get(
        `${this.TCM_BASE_URL}/tenants/${tenantId}/sites`,
        {
          headers: {
            'x-tableau-session-token': sessionToken,
          },
        }
      );

      // The response structure is: { sites: [...] }
      const sites = response.data.sites || [];
      console.log(`✅ Found ${sites.length} sites in tenant`);

      // Log sample site structure to identify correct field names
      if (sites.length > 0) {
        console.log('   Sample site structure:', JSON.stringify(sites[0], null, 2));
      }

      // Enrich sites with pod name extracted from instance.serverInstanceId field
      // Pod name is in the format: prod_online_{pod_name}
      // Example: prod_online_prod-apsoutheast-b → pod_name = prod-apsoutheast-b
      const enrichedSites = sites.map((site: any) => {
        let podName = null;

        // Extract pod name from instance.serverInstanceId field
        const serverInstanceId = site.instance?.serverInstanceId || null;
        if (serverInstanceId && typeof serverInstanceId === 'string') {
          // Strip the prod_online_ prefix if it exists
          if (serverInstanceId.startsWith('prod_online_')) {
            podName = serverInstanceId.replace('prod_online_', '');
          } else {
            // If no prefix, use the serverInstanceId as-is
            podName = serverInstanceId;
          }
        }

        console.log(`   Site: ${site.name || 'N/A'} | contentUrl: ${site.contentUrl || 'N/A'} | UUID: ${site.siteUUID} | ServerInstanceId: ${serverInstanceId || 'N/A'} | Pod: ${podName || 'N/A'}`);

        return {
          ...site,
          podName: podName || null,
        };
      });

      return enrichedSites;
    } catch (error: any) {
      console.error('❌ Failed to fetch sites:', error.response?.data || error.message);
      if (error.response) {
        console.error('   Status:', error.response.status);
        console.error('   Response:', JSON.stringify(error.response.data, null, 2));
      }
      return [];
    }
  }

  // Get site ID by site name
  static async getSiteId(siteName: string, sessionToken: string, tenantId: string): Promise<string | null> {
    try {
      console.log('🔍 Fetching site ID for site name:', siteName);

      const sites = await this.getAllSites(sessionToken, tenantId);

      // Find the site by name or content URL (case-insensitive, flexible matching)
      const site = sites.find((s: any) => {
        const name = s.name?.toLowerCase() || '';
        const contentUrl = s.contentUrl?.toLowerCase() || '';
        const searchName = siteName.toLowerCase().trim();

        return name === searchName ||
               contentUrl === searchName ||
               name.includes(searchName) ||
               contentUrl.includes(searchName);
      });

      if (site) {
        console.log('✅ Found site ID:', site.siteUUID);
        console.log('   Site name:', site.name);
        console.log('   Content URL:', site.contentUrl);
        return site.siteUUID;
      }

      console.log('⚠️ Site not found:', siteName);
      console.log('   Available sites:', sites.map((s: any) => s.name || s.contentUrl).join(', '));
      return null;
    } catch (error: any) {
      console.error('❌ Failed to fetch site ID:', error.response?.data || error.message);
      return null;
    }
  }

  // Create UAT configuration in TCM
  static async createUATConfig(request: UATConfigRequest): Promise<UATConfigResponse> {
    const sessionToken = await TCMBootstrapService.getSessionToken();
    if (!sessionToken) {
      throw new Error('No valid TCM session token. Please bootstrap first.');
    }

    const tenantId = await TCMBootstrapService.getTenantId();
    if (!tenantId) {
      throw new Error('No tenant ID found. Please bootstrap first.');
    }

    try {
      console.log('🔍 Creating UAT configuration in TCM...');
      console.log('   Config name:', request.configName);
      console.log('   Tenant ID:', tenantId);
      console.log('   Scopes:', request.scopes.join(', '));

      // Build resourceIds array
      // IMPORTANT: Per Tableau docs, resourceIds must include BOTH:
      // 1. The tenant ID (for tenant-level validation)
      // 2. Site IDs for each site to enable
      const resourceIds: string[] = [];
      const siteNamesToProcess = request.siteNames || (request.siteName ? [request.siteName] : []);

      // ALWAYS include tenant ID first (required for JWT validation)
      console.log('   ✅ Including Tenant ID in resourceIds:', tenantId);
      resourceIds.push(tenantId);

      if (siteNamesToProcess.length > 0) {
        console.log('   Site Names:', siteNamesToProcess.join(', '));

        // Get site IDs for all specified sites
        for (const siteName of siteNamesToProcess) {
          const siteId = await this.getSiteId(siteName, sessionToken, tenantId);
          if (siteId) {
            resourceIds.push(siteId);
            console.log('   ✅ Including Site ID in resourceIds:', siteId, `(${siteName})`);
          } else {
            throw new Error(`Site '${siteName}' not found in tenant. Please verify the site name.`);
          }
        }
      } else {
        console.log('⚠️  No site names provided. UAT will work for tenant-level access only.');
      }

      // According to Tableau Cloud Manager API docs:
      // POST /api/v1/uat-configurations
      // Required fields: name, issuer, resourceIds (array of site UUIDs)
      // IMPORTANT: issuer must be a valid URL with protocol (https://)

      // Construct a unique issuer URL for this configuration
      // Each UAT configuration requires a unique issuer URL
      // Format: https://<domain>/uat/<tenant-id>/<config-slug>
      // Create a URL-safe slug from config name for uniqueness
      const configSlug = request.configName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-') // Replace non-alphanumeric with hyphens
        .replace(/^-+|-+$/g, '');     // Remove leading/trailing hyphens

      const issuerUrl = `https://analytics-portal.herokuapp.com/uat/${tenantId}/${configSlug}`;

      console.log('   Issuer URL:', issuerUrl);
      console.log('   Resource IDs:', resourceIds);

      const response = await axios.post(
        `${this.TCM_BASE_URL}/uat-configurations`,
        {
          name: request.configName,
          issuer: issuerUrl, // Valid URL format required by Tableau
          resourceIds: resourceIds, // Array of site IDs (or tenant ID as fallback)
          publicKey: request.publicKey,
          scopes: request.scopes,
          usernameClaim: 'username', // The JWT field name that contains the username value
          enabled: true,
        },
        {
          headers: {
            'x-tableau-session-token': sessionToken,
            'Content-Type': 'application/json',
          },
        }
      );

      console.log('✅ UAT Configuration created in TCM');
      console.log('   Composite ID:', response.data.id);
      console.log('   Config ID (UUID):', response.data.configId);
      console.log('   Resource IDs:', resourceIds);

      // Return response data with the issuer URL we used
      return {
        ...response.data,
        issuerUrl: issuerUrl,
      };
    } catch (error: any) {
      console.error('❌ UAT Config creation failed:', error.response?.data || error.message);

      if (error.response?.status === 401) {
        throw new Error('TCM session expired. Please bootstrap again.');
      }

      if (error.response?.status === 400) {
        const errorMsg = error.response.data?.error?.message || 'Invalid configuration';
        throw new Error(`UAT Config validation failed: ${errorMsg}`);
      }

      throw new Error(
        `UAT Config creation failed: ${error.response?.data?.error?.message || error.message}`
      );
    }
  }

  // Store UAT configuration in database
  static async storeUATConfig(
    configName: string,
    uatConfigId: string,
    publicKey: string,
    privateKey: string,
    keyId: string,
    scopes: string[],
    siteNames?: string[],
    podName?: string,
    issuerUrl?: string,
    tcmUsername?: string,
    connectedAppClientIds?: string[],
    connectedAppSecretIds?: string[],
    connectedAppSecretValues?: string[]
  ): Promise<void> {
    const encryptedPrivateKey = CryptoService.encrypt(privateKey);
    const tenantId = await TCMBootstrapService.getTenantId();

    console.log('💾 Storing UAT configuration in database...');

    // Store site names as comma-separated string for database compatibility
    const siteNamesStr = siteNames && siteNames.length > 0 ? siteNames.join(',') : null;

    // Store Connected App credentials as comma-separated strings (matching site order)
    // Encrypt secret values before storage
    const connectedAppClientIdsStr = connectedAppClientIds && connectedAppClientIds.length > 0 ? connectedAppClientIds.join(',') : null;
    const connectedAppSecretIdsStr = connectedAppSecretIds && connectedAppSecretIds.length > 0 ? connectedAppSecretIds.join(',') : null;
    const connectedAppSecretValuesStr = connectedAppSecretValues && connectedAppSecretValues.length > 0
      ? connectedAppSecretValues.map(v => v ? CryptoService.encrypt(v) : '').join(',')
      : null;

    console.log('   Sites:', siteNamesStr || 'None');
    console.log('   Connected App Credentials:', connectedAppClientIdsStr ? 'Provided' : 'None');

    // Start transaction to ensure atomicity
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      // Unmark all existing configs as active
      await client.query('UPDATE uat_config SET is_active = false');

      // Insert new config as active
      await client.query(
        `INSERT INTO uat_config (
          config_name, uat_config_id, public_key, private_key_encrypted, key_id, scopes, tenant_id,
          site_name, pod_name, issuer_url, tcm_username,
          connected_app_client_ids, connected_app_secret_ids, connected_app_secret_values,
          is_active, created_at, updated_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, true, NOW(), NOW())`,
        [
          configName, uatConfigId, publicKey, encryptedPrivateKey, keyId, scopes, tenantId || null,
          siteNamesStr, podName || null, issuerUrl || null, tcmUsername || null,
          connectedAppClientIdsStr, connectedAppSecretIdsStr, connectedAppSecretValuesStr
        ]
      );

      await client.query('COMMIT');
      console.log('✅ UAT Configuration stored in database');
      console.log('   Sites:', siteNamesStr || 'None');
      console.log('   Pod:', podName || 'None');
      console.log('   Issuer:', issuerUrl || 'None');
      console.log('   Connected App:', connectedAppClientIdsStr ? 'Configured' : 'Not configured');
      console.log('   Active: true');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  // Get active UAT configuration
  static async getActiveConfig() {
    const result = await pool.query(
      `SELECT * FROM uat_config WHERE is_active = true LIMIT 1`
    );

    if (result.rows.length === 0) {
      console.log('⚠️ No active UAT configuration found');
      return null;
    }

    const config = result.rows[0];
    console.log('✅ Active UAT configuration found. Config ID:', config.uat_config_id);

    // Decrypt sensitive values
    const decryptedConfig = {
      ...config,
      private_key: CryptoService.decrypt(config.private_key_encrypted),
    };

    // Decrypt Connected App secret values if present
    if (config.connected_app_secret_values) {
      const encryptedValues = config.connected_app_secret_values.split(',');
      decryptedConfig.connected_app_secret_values = encryptedValues
        .map((v: string) => v ? CryptoService.decrypt(v) : '')
        .join(',');
    }

    return decryptedConfig;
  }

  // Get UAT configuration for a specific user (checks assignment, falls back to active)
  static async getConfigForUser(userId: number) {
    // First, check if user has an assigned UAT config
    const assignmentResult = await pool.query(
      `SELECT uc.* FROM uat_config uc
       JOIN user_preferences up ON uc.id = up.uat_config_id
       WHERE up.user_id = $1`,
      [userId]
    );

    // If user has assigned config, use it
    if (assignmentResult.rows.length > 0) {
      const config = assignmentResult.rows[0];
      console.log(`✅ User ${userId} has assigned UAT configuration. Config ID: ${config.uat_config_id}`);

      // Decrypt sensitive values
      const decryptedConfig = {
        ...config,
        private_key: CryptoService.decrypt(config.private_key_encrypted),
      };

      // Decrypt Connected App secret values if present
      if (config.connected_app_secret_values) {
        const encryptedValues = config.connected_app_secret_values.split(',');
        decryptedConfig.connected_app_secret_values = encryptedValues
          .map((v: string) => v ? CryptoService.decrypt(v) : '')
          .join(',');
      }

      return decryptedConfig;
    }

    // Fall back to active config if no assignment
    console.log(`ℹ️ User ${userId} has no assigned UAT config. Using active config.`);
    return this.getActiveConfig();
  }

  // Get all UAT configurations (without private keys and secret values)
  static async getAllConfigs() {
    const result = await pool.query(
      `SELECT id, config_name, uat_config_id, key_id, scopes, tenant_id, site_name, pod_name, issuer_url,
              connected_app_client_ids, connected_app_secret_ids,
              is_active, created_at
       FROM uat_config ORDER BY created_at DESC`
    );

    return result.rows;
  }

  // Set a config as active
  static async setActiveConfig(configId: number): Promise<void> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      // Unmark all configs as active
      await client.query('UPDATE uat_config SET is_active = false');

      // Mark the specified config as active
      const result = await client.query(
        'UPDATE uat_config SET is_active = true WHERE id = $1 RETURNING *',
        [configId]
      );

      if (result.rows.length === 0) {
        throw new Error('Configuration not found');
      }

      await client.query('COMMIT');
      console.log('✅ Set config as active:', configId);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  // Delete a UAT configuration
  static async deleteConfig(configId: number): Promise<void> {
    // First, fetch the configuration details from database
    const configResult = await pool.query(
      'SELECT uat_config_id, config_name, tenant_id FROM uat_config WHERE id = $1',
      [configId]
    );

    if (configResult.rows.length === 0) {
      throw new Error('Configuration not found');
    }

    const config = configResult.rows[0];
    const uatConfigId = config.uat_config_id;
    const configName = config.config_name;
    const tenantId = config.tenant_id || await TCMBootstrapService.getTenantId();

    console.log('🗑️  Deleting UAT configuration:', configName);
    console.log('   Database ID:', configId);
    console.log('   TCM UAT Config ID:', uatConfigId);

    // Delete from Tableau Cloud Manager API first
    try {
      const sessionToken = await TCMBootstrapService.getSessionToken();
      if (!sessionToken) {
        console.log('⚠️  No TCM session token available, skipping TCM deletion');
      } else {
        console.log('📡 Deleting UAT config from TCM API...');
        // According to TCM API docs, the endpoint is /api/v1/uat-configurations/{configId}
        const deleteUrl = `${this.TCM_BASE_URL}/uat-configurations/${uatConfigId}`;
        console.log('   DELETE', deleteUrl);

        await axios.delete(deleteUrl, {
          headers: {
            'x-tableau-session-token': sessionToken,
          },
        });

        console.log('✅ UAT configuration deleted from TCM');
      }
    } catch (error: any) {
      console.error('❌ Failed to delete UAT config from TCM:', error.response?.data || error.message);
      console.error('   Status:', error.response?.status);

      // Continue with database deletion even if TCM deletion fails
      // (config might have been manually deleted from TCM already)
      console.log('⚠️  Continuing with database deletion despite TCM error...');
    }

    // Delete from database
    const result = await pool.query(
      'DELETE FROM uat_config WHERE id = $1 RETURNING *',
      [configId]
    );

    console.log('✅ Deleted UAT configuration from database:', configName);
  }

  // Check if UAT is configured
  static async isConfigured(): Promise<boolean> {
    const result = await pool.query(
      'SELECT COUNT(*) FROM uat_config'
    );
    return result.rows[0].count > 0;
  }

  // Get configuration status (safe, no private key)
  static async getConfigStatus() {
    const result = await pool.query(
      `SELECT config_name, uat_config_id, key_id, scopes, tenant_id, site_name, pod_name, created_at
       FROM uat_config WHERE is_active = true LIMIT 1`
    );

    if (result.rows.length === 0) {
      return null;
    }

    return result.rows[0];
  }

  // List all UAT configurations from TCM API
  static async listTCMConfigurations(): Promise<any[]> {
    try {
      console.log('📋 Fetching UAT configurations from TCM API...');

      const sessionToken = await TCMBootstrapService.getSessionToken();
      if (!sessionToken) {
        throw new Error('No TCM session token available');
      }

      // According to TCM API docs, the endpoint is /api/v1/uat-configurations (no tenant ID in path)
      const listUrl = `${this.TCM_BASE_URL}/uat-configurations`;
      console.log('   GET', listUrl);

      const response = await axios.get(listUrl, {
        headers: {
          'x-tableau-session-token': sessionToken,
        },
      });

      const configs = response.data.uatConfigurations || response.data || [];
      console.log(`✅ Found ${configs.length} UAT configurations in TCM`);

      // Log ALL config details for debugging
      if (configs.length > 0) {
        console.log('\n📋 All TCM UAT Configurations:');
        console.log('=====================================');
        configs.forEach((config: any, index: number) => {
          console.log(`\nConfig #${index + 1}:`);
          console.log(JSON.stringify(config, null, 2));
          console.log('-------------------------------------');
        });
      }

      return configs;
    } catch (error: any) {
      console.error('❌ Failed to list UAT configurations from TCM:', error.response?.data || error.message);
      console.error('   Status:', error.response?.status);
      throw error;
    }
  }

  // Get a single UAT configuration from TCM API by configId
  static async getTCMConfiguration(uatConfigId: string): Promise<any> {
    try {
      console.log('📋 Fetching UAT configuration from TCM:', uatConfigId);

      const sessionToken = await TCMBootstrapService.getSessionToken();
      if (!sessionToken) {
        throw new Error('No TCM session token available');
      }

      const getUrl = `${this.TCM_BASE_URL}/uat-configurations/${uatConfigId}`;
      console.log('   GET', getUrl);

      const response = await axios.get(getUrl, {
        headers: {
          'x-tableau-session-token': sessionToken,
        },
      });

      console.log('✅ Retrieved TCM UAT configuration:', response.data.name);
      console.log('📋 Full TCM Response:', JSON.stringify(response.data, null, 2));
      console.log('   usernameClaim value:', response.data.usernameClaim);
      return response.data;
    } catch (error: any) {
      console.error('❌ Failed to get UAT configuration from TCM');
      console.error('   Config ID:', uatConfigId);
      console.error('   Status:', error.response?.status);
      console.error('   Error Data:', JSON.stringify(error.response?.data, null, 2));
      throw error;
    }
  }

  // Delete UAT configuration from TCM only (via API)
  static async deleteTCMConfiguration(uatConfigId: string): Promise<void> {
    try {
      console.log('🗑️  Deleting UAT configuration from TCM:', uatConfigId);

      const sessionToken = await TCMBootstrapService.getSessionToken();
      if (!sessionToken) {
        throw new Error('No TCM session token available');
      }

      // According to TCM API docs, the endpoint is /api/v1/uat-configurations/{configId}
      const deleteUrl = `${this.TCM_BASE_URL}/uat-configurations/${uatConfigId}`;
      console.log('   DELETE', deleteUrl);
      console.log('   Config ID to delete:', uatConfigId);

      await axios.delete(deleteUrl, {
        headers: {
          'x-tableau-session-token': sessionToken,
        },
      });

      console.log('✅ UAT configuration deleted from TCM successfully');
    } catch (error: any) {
      console.error('❌ Failed to delete UAT configuration from TCM');
      console.error('   Config ID:', uatConfigId);
      console.error('   URL:', `${this.TCM_BASE_URL}/uat-configurations/${uatConfigId}`);
      console.error('   Status:', error.response?.status);
      console.error('   Status Text:', error.response?.statusText);
      console.error('   Error Data:', JSON.stringify(error.response?.data, null, 2));
      console.error('   Full Error:', error.message);
      throw error;
    }
  }

  /**
   * Get Connected App credentials for a specific site (per-user or active configuration)
   *
   * @param siteName - The Tableau site name (contentUrl)
   * @param userId - Optional user ID to get user-specific config
   * @returns Object with clientId, secretId, secretValue for the site, or null if not configured
   */
  static async getConnectedAppCredentialsForSite(siteName: string, userId?: number): Promise<{
    clientId: string;
    secretId: string;
    secretValue: string;
  } | null> {
    try {
      console.log(`🔍 Looking up Connected App credentials for site: ${siteName}${userId ? ` (user ${userId})` : ''}`);

      const config = userId
        ? await this.getConfigForUser(userId)
        : await this.getActiveConfig();

      if (!config) {
        console.log('⚠️  No UAT configuration found');
        return null;
      }

      // Check if Connected App credentials are configured
      if (!config.connected_app_client_ids || !config.connected_app_secret_ids || !config.connected_app_secret_values) {
        console.log('⚠️  No Connected App credentials configured for this UAT configuration');
        return null;
      }

      // Parse comma-separated values
      const siteNames = config.site_name ? config.site_name.split(',').map((s: string) => s.trim()) : [];
      const clientIds = config.connected_app_client_ids.split(',').map((s: string) => s.trim());
      const secretIds = config.connected_app_secret_ids.split(',').map((s: string) => s.trim());
      const secretValues = config.connected_app_secret_values.split(',').map((s: string) => s.trim());

      console.log('📋 Available sites:', siteNames);

      // Find the index of the requested site
      const siteIndex = siteNames.findIndex((site: string) => site === siteName);

      if (siteIndex === -1) {
        console.log(`⚠️  Site "${siteName}" not found in UAT configuration`);
        console.log(`   Available sites: ${siteNames.join(', ')}`);
        return null;
      }

      // Get credentials for the matched site
      const clientId = clientIds[siteIndex];
      const secretId = secretIds[siteIndex];
      const secretValue = secretValues[siteIndex];

      // Validate that credentials exist and are not empty
      if (!clientId || !secretId || !secretValue) {
        console.log(`⚠️  Connected App credentials not configured for site "${siteName}"`);
        return null;
      }

      console.log('✅ Found Connected App credentials for site at index:', siteIndex);
      console.log('   Client ID:', clientId);
      console.log('   Secret ID:', secretId);

      return {
        clientId,
        secretId,
        secretValue
      };
    } catch (error: any) {
      console.error('❌ Failed to get Connected App credentials:', error.message);
      return null;
    }
  }
}
