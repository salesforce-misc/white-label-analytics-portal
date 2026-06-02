import { Router, Request, Response } from 'express';
import { requireAdmin } from '../middleware/auth';
import { SAMLService } from '../services/saml.service';
import { TableauService } from '../services/tableau.service';
import { AdminPasswordService } from '../services/admin-password.service';
import { UATConfigService } from '../services/uat-config.service';
import { UATJWTService } from '../services/uat-jwt.service';
import axios from 'axios';
import pool from '../config/database';

const router = Router();

// All routes require admin authentication
router.use(requireAdmin);

// ============= Admin Password Management =============

// Change admin password
router.post('/change-password', async (req: Request, res: Response) => {
  try {
    const { oldPassword, newPassword } = req.body;

    if (!oldPassword || !newPassword) {
      return res.status(400).json({ error: 'Both old and new passwords are required' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters' });
    }

    const result = await AdminPasswordService.changePassword(oldPassword, newPassword);

    if (result.success) {
      res.json({ message: result.message });
    } else {
      res.status(400).json({ error: result.message });
    }
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ============= SAML Configuration =============

// Get SAML configuration
router.get('/saml-config', async (req: Request, res: Response) => {
  try {
    const config = await SAMLService.getConfig();
    res.json(config || {});
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Update SAML configuration
router.put('/saml-config', async (req: Request, res: Response) => {
  try {
    const config = await SAMLService.updateConfig(req.body);
    res.json({ message: 'SAML configuration updated', config });
  } catch (error: any) {
    console.error('Error updating SAML config:', error);
    res.status(500).json({ error: error.message });
  }
});

// Test SAML configuration
router.post('/saml-config/test', async (req: Request, res: Response) => {
  try {
    const result = await SAMLService.testConfig(req.body);
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ============= Tableau Configuration =============

// Get Tableau configuration (mask secret key)
router.get('/tableau-config', async (req: Request, res: Response) => {
  try {
    const config = await TableauService.getConfig();
    if (config) {
      // Mask the secret key
      res.json({
        ...config,
        secret_key: config.secret_key ? '********' : '',
      });
    } else {
      res.json({});
    }
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Update Tableau configuration
router.put('/tableau-config', async (req: Request, res: Response) => {
  try {
    const config = await TableauService.updateConfig(req.body);
    res.json({
      message: 'Tableau configuration updated',
      config: { ...config, secret_key: '********' },
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Test Tableau connection
router.post('/tableau-config/test', async (req: Request, res: Response) => {
  try {
    const result = await TableauService.testConnection(req.body);
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ============= Dashboard Management =============

// Get all dashboards
router.get('/dashboards', async (req: Request, res: Response) => {
  try {
    const result = await pool.query('SELECT * FROM dashboards ORDER BY created_at DESC');
    res.json(result.rows);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Create dashboard
router.post('/dashboards', async (req: Request, res: Response) => {
  try {
    const { display_name, tableau_url, description, thumbnail_url } = req.body;
    const result = await pool.query(
      `INSERT INTO dashboards (display_name, tableau_url, description, thumbnail_url, created_at)
       VALUES ($1, $2, $3, $4, NOW())
       RETURNING *`,
      [display_name, tableau_url, description, thumbnail_url]
    );
    res.json(result.rows[0]);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Update dashboard
router.put('/dashboards/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { display_name, tableau_url, description, thumbnail_url } = req.body;
    const result = await pool.query(
      `UPDATE dashboards
       SET display_name = $1, tableau_url = $2, description = $3, thumbnail_url = $4
       WHERE id = $5
       RETURNING *`,
      [display_name, tableau_url, description, thumbnail_url, id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Dashboard not found' });
    }
    res.json(result.rows[0]);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Delete dashboard
router.delete('/dashboards/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const result = await pool.query('DELETE FROM dashboards WHERE id = $1 RETURNING id', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Dashboard not found' });
    }
    res.json({ message: 'Dashboard deleted' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ============= Permission Management =============

// Get all permissions (with dashboard details)
router.get('/permissions', async (req: Request, res: Response) => {
  try {
    const result = await pool.query(`
      SELECT p.id, p.role, p.dashboard_id, d.display_name
      FROM permissions p
      JOIN dashboards d ON p.dashboard_id = d.id
      ORDER BY p.role, d.display_name
    `);
    res.json(result.rows);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Get unique roles
router.get('/roles', async (req: Request, res: Response) => {
  try {
    const result = await pool.query('SELECT DISTINCT role FROM users ORDER BY role');
    res.json(result.rows.map((r) => r.role));
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Assign permission (role to dashboard)
router.post('/permissions', async (req: Request, res: Response) => {
  try {
    const { role, dashboard_id } = req.body;
    const result = await pool.query(
      `INSERT INTO permissions (role, dashboard_id)
       VALUES ($1, $2)
       ON CONFLICT (role, dashboard_id) DO NOTHING
       RETURNING *`,
      [role, dashboard_id]
    );
    res.json(result.rows[0] || { message: 'Permission already exists' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Revoke permission
router.delete('/permissions/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const result = await pool.query('DELETE FROM permissions WHERE id = $1 RETURNING id', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Permission not found' });
    }
    res.json({ message: 'Permission revoked' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ============= User Management =============

// Get all users with their UAT configuration assignments and admin status
router.get('/users', async (req: Request, res: Response) => {
  try {
    const result = await pool.query(`
      SELECT
        u.id,
        u.email,
        u.role,
        u.created_at,
        u.last_login,
        EXISTS(SELECT 1 FROM admin_users WHERE user_id = u.id) as is_admin,
        up.uat_config_id,
        uc.config_name as uat_config_name,
        uc.uat_config_id as uat_config_uuid,
        uc.is_active as is_using_active_config
      FROM users u
      LEFT JOIN user_preferences up ON u.id = up.user_id
      LEFT JOIN uat_config uc ON up.uat_config_id = uc.id
      ORDER BY u.created_at DESC
    `);
    res.json(result.rows);
  } catch (error: any) {
    console.error('Failed to fetch users:', error);
    res.status(500).json({ error: error.message });
  }
});

// Create a new user
router.post('/users', async (req: Request, res: Response) => {
  const client = await pool.connect();

  try {
    const { email, uat_config_id, is_admin } = req.body;

    // Validate email
    if (!email || typeof email !== 'string') {
      return res.status(400).json({ error: 'Email is required' });
    }

    // Basic email format validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ error: 'Invalid email format' });
    }

    // Normalize email to lowercase
    const normalizedEmail = email.toLowerCase().trim();

    // Check if user already exists
    const existingUser = await client.query(
      'SELECT id, email FROM users WHERE email = $1',
      [normalizedEmail]
    );

    if (existingUser.rows.length > 0) {
      return res.status(409).json({
        error: 'User already exists',
        existingUser: existingUser.rows[0]
      });
    }

    await client.query('BEGIN');

    // Create user
    const userResult = await client.query(
      `INSERT INTO users (email, role, created_at)
       VALUES ($1, $2, NOW())
       RETURNING id, email, role, created_at`,
      [normalizedEmail, 'user']
    );

    const newUser = userResult.rows[0];
    console.log(`✅ Created user: ${newUser.email} (ID: ${newUser.id})`);

    // Assign UAT configuration if provided
    if (uat_config_id) {
      // Validate UAT config exists
      const configCheck = await client.query(
        'SELECT id FROM uat_config WHERE id = $1',
        [uat_config_id]
      );

      if (configCheck.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Invalid UAT configuration ID' });
      }

      await client.query(
        `INSERT INTO user_preferences (user_id, uat_config_id)
         VALUES ($1, $2)`,
        [newUser.id, uat_config_id]
      );
      console.log(`   - Assigned UAT config ID: ${uat_config_id}`);
    }

    // Grant admin privileges if specified
    if (is_admin === true) {
      await client.query(
        `INSERT INTO admin_users (user_id, granted_at)
         VALUES ($1, NOW())`,
        [newUser.id]
      );
      console.log(`   - Granted admin privileges`);
    }

    await client.query('COMMIT');

    // Fetch the complete user record with all joins
    const completeUser = await client.query(`
      SELECT
        u.id,
        u.email,
        u.role,
        u.created_at,
        u.last_login,
        EXISTS(SELECT 1 FROM admin_users WHERE user_id = u.id) as is_admin,
        up.uat_config_id,
        uc.config_name as uat_config_name,
        uc.uat_config_id as uat_config_uuid,
        uc.is_active as is_using_active_config
      FROM users u
      LEFT JOIN user_preferences up ON u.id = up.user_id
      LEFT JOIN uat_config uc ON up.uat_config_id = uc.id
      WHERE u.id = $1
    `, [newUser.id]);

    res.status(201).json({
      message: 'User created successfully',
      user: completeUser.rows[0]
    });
  } catch (error: any) {
    await client.query('ROLLBACK');
    console.error('❌ Failed to create user:', error);
    res.status(500).json({ error: error.message });
  } finally {
    client.release();
  }
});

// Grant admin access
router.post('/users/:id/grant-admin', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    await pool.query(
      'INSERT INTO admin_users (user_id, granted_at) VALUES ($1, NOW()) ON CONFLICT DO NOTHING',
      [id]
    );
    res.json({ message: 'Admin access granted' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Revoke admin access
router.delete('/users/:id/revoke-admin', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    await pool.query('DELETE FROM admin_users WHERE user_id = $1', [id]);
    res.json({ message: 'Admin access revoked' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Delete user (with cascade deletion of all related data)
router.delete('/users/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    console.log(`🗑️  Deleting user ID: ${id}`);

    // Get user email for logging
    const userResult = await pool.query('SELECT email FROM users WHERE id = $1', [id]);
    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const userEmail = userResult.rows[0].email;
    console.log(`   User email: ${userEmail}`);

    // Delete will cascade to:
    // - admin_users (ON DELETE CASCADE)
    // - user_preferences (ON DELETE CASCADE)
    // - user_tableau_info (ON DELETE CASCADE)
    // - tableau_user_licenses (ON DELETE CASCADE)
    const deleteResult = await pool.query('DELETE FROM users WHERE id = $1 RETURNING email', [id]);

    if (deleteResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    console.log(`✅ User deleted successfully: ${userEmail}`);
    console.log(`   - User account deleted`);
    console.log(`   - All related data cascade deleted (admin privileges, preferences, tableau info, licenses)`);

    res.json({
      message: `User "${userEmail}" and all related data deleted successfully`,
      email: userEmail
    });
  } catch (error: any) {
    console.error('❌ Failed to delete user:', error);
    res.status(500).json({ error: error.message });
  }
});

// ============= UAT Configuration Management =============

// List all UAT configurations from TCM and compare with DB
router.get('/uat-configs/compare', async (req: Request, res: Response) => {
  try {
    console.log('📊 Comparing UAT configurations: TCM vs Database');

    // Get configurations from TCM API
    let tcmConfigs: any[] = [];
    try {
      tcmConfigs = await UATConfigService.listTCMConfigurations();
    } catch (error: any) {
      console.error('⚠️  Failed to fetch TCM configurations:', error.message);
      // Continue even if TCM API fails
    }

    // Get configurations from database
    const dbConfigs = await UATConfigService.getAllConfigs();

    // Create a map of database config IDs for quick lookup
    // Database stores the configId as uat_config_id
    const dbConfigIds = new Set(dbConfigs.map((c: any) => c.uat_config_id));

    // Mark TCM configs as "in DB" or "not in DB"
    // Use configId (not the composite id) for comparison
    const comparison = tcmConfigs.map((tcmConfig: any) => ({
      ...tcmConfig,
      inDatabase: dbConfigIds.has(tcmConfig.configId),
      source: 'tcm',
    }));

    // Add database configs that aren't in TCM
    const tcmConfigIds = new Set(tcmConfigs.map((c: any) => c.configId));
    const dbOnlyConfigs = dbConfigs
      .filter((dbConfig: any) => !tcmConfigIds.has(dbConfig.uat_config_id))
      .map((dbConfig: any) => ({
        id: dbConfig.uat_config_id,
        configId: dbConfig.uat_config_id,
        name: dbConfig.config_name,
        inDatabase: true,
        inTCM: false,
        source: 'database',
      }));

    console.log('✅ Comparison complete:');
    console.log(`   TCM configs: ${tcmConfigs.length}`);
    console.log(`   DB configs: ${dbConfigs.length}`);
    console.log(`   DB-only configs: ${dbOnlyConfigs.length}`);

    res.json({
      tcmConfigs: comparison,
      dbConfigs,
      dbOnlyConfigs,
      summary: {
        tcmCount: tcmConfigs.length,
        dbCount: dbConfigs.length,
        inBoth: comparison.filter((c: any) => c.inDatabase).length,
        tcmOnly: comparison.filter((c: any) => !c.inDatabase).length,
        dbOnly: dbOnlyConfigs.length,
      },
    });
  } catch (error: any) {
    console.error('❌ Error comparing UAT configurations:', error);
    res.status(500).json({ error: error.message });
  }
});

// List UAT configurations from TCM only
router.get('/uat-configs/tcm', async (req: Request, res: Response) => {
  try {
    const configs = await UATConfigService.listTCMConfigurations();
    res.json(configs);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Get a single UAT configuration from TCM
router.get('/uat-configs/tcm/:configId', async (req: Request, res: Response) => {
  try {
    const { configId } = req.params;
    console.log('📋 Admin requested TCM UAT config details:', configId);

    const config = await UATConfigService.getTCMConfiguration(configId);
    res.json({ config });
  } catch (error: any) {
    console.error('❌ Error fetching UAT configuration from TCM:', error);
    res.status(500).json({ error: error.message });
  }
});

// Delete UAT configuration from TCM
router.delete('/uat-configs/tcm/:configId', async (req: Request, res: Response) => {
  try {
    const { configId } = req.params;
    console.log('🗑️  Admin requested deletion of TCM UAT config:', configId);

    await UATConfigService.deleteTCMConfiguration(configId);
    res.json({ message: 'UAT configuration deleted from TCM', configId });
  } catch (error: any) {
    console.error('❌ Error deleting UAT configuration:', error);
    res.status(500).json({ error: error.message });
  }
});

// Fix composite UAT config IDs in database
router.post('/uat-configs/fix-composite-ids', async (req: Request, res: Response) => {
  try {
    console.log('🔧 Admin requested fix for composite UAT config IDs');

    const pool = require('../db/pool').default;

    // Find records with composite IDs
    const findQuery = `
      SELECT
        id,
        config_name,
        uat_config_id,
        substring(uat_config_id from 'configId=([a-f0-9\\-]+)') as extracted_uuid
      FROM uat_configurations
      WHERE uat_config_id LIKE 'UatConfigurationId%';
    `;

    const findResult = await pool.query(findQuery);

    if (findResult.rows.length === 0) {
      console.log('✅ No composite IDs found');
      return res.json({
        message: 'No composite IDs found. All records are clean!',
        fixed: 0,
        records: []
      });
    }

    console.log(`Found ${findResult.rows.length} record(s) with composite IDs`);

    // Update records
    const updateQuery = `
      UPDATE uat_configurations
      SET uat_config_id = substring(uat_config_id from 'configId=([a-f0-9\\-]+)')
      WHERE uat_config_id LIKE 'UatConfigurationId%'
      RETURNING id, config_name, uat_config_id;
    `;

    const updateResult = await pool.query(updateQuery);

    console.log(`✅ Fixed ${updateResult.rows.length} record(s)`);

    res.json({
      message: `Successfully fixed ${updateResult.rows.length} composite ID(s)`,
      fixed: updateResult.rows.length,
      records: updateResult.rows
    });
  } catch (error: any) {
    console.error('❌ Error fixing composite IDs:', error);
    res.status(500).json({ error: error.message });
  }
});

// ============= UAT Configuration Testing =============

// Test UAT JWT with TCM REST API
router.post('/uat-configs/test-tcm', async (req: Request, res: Response) => {
  try {
    const { userEmail } = req.body;

    if (!userEmail) {
      return res.status(400).json({ error: 'User email is required' });
    }

    console.log('🧪 Admin requested TCM REST API test for:', userEmail);

    // First, fetch the active UAT configuration from database to get the config ID
    const activeConfig = await UATConfigService.getActiveConfig();
    if (!activeConfig) {
      return res.status(400).json({ error: 'No active UAT configuration found' });
    }

    console.log('📋 Active UAT Config ID:', activeConfig.uat_config_id);

    // Fetch the TCM UAT configuration to check usernameClaim
    try {
      const tcmConfig = await UATConfigService.getTCMConfiguration(activeConfig.uat_config_id);
      console.log('📋 TCM UAT Configuration Details:');
      console.log('   Config Name:', tcmConfig.name);
      console.log('   Issuer URL:', tcmConfig.issuerUrl);
      console.log('   Username Claim Field:', tcmConfig.usernameClaim);
      console.log('   Enabled:', tcmConfig.enabled);
      console.log('   Resource IDs:', tcmConfig.resourceIds);
    } catch (tcmError: any) {
      console.warn('⚠️  Could not fetch TCM config (may not exist):', tcmError.message);
    }

    // Generate UAT JWT and test with TCM
    const result = await UATJWTService.testUATJWTWithTCM(userEmail);

    res.json(result);
  } catch (error: any) {
    console.error('❌ Error testing TCM REST API:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Test UAT JWT with Tableau REST API
router.post('/uat-configs/test-tableau', async (req: Request, res: Response) => {
  try {
    const { userEmail, siteName, podName } = req.body;

    if (!userEmail || !siteName || !podName) {
      return res.status(400).json({ error: 'User email, site name, and pod name are required' });
    }

    console.log('🧪 Admin requested Tableau REST API test');
    console.log('   User Email:', userEmail);
    console.log('   Site Name:', siteName);
    console.log('   Pod Name:', podName);

    // Generate UAT JWT for testing (uses userEmail for both username and sub)
    const uatJWT = await UATJWTService.generateUATJWTForTesting(userEmail);
    console.log('🔐 Generated JWT (first 50 chars):', uatJWT.substring(0, 50) + '...');

    // Construct Tableau REST API URL
    const baseUrl = `https://${podName}.online.tableau.com/api/3.27`;
    const signInUrl = `${baseUrl}/auth/signin`;

    const requestBody = {
      credentials: {
        jwt: uatJWT,
        isUat: true,
        site: {
          contentUrl: siteName,
        },
      },
    };

    console.log('📡 POST', signInUrl);
    console.log('📡 Request Body Structure:', JSON.stringify({
      credentials: {
        jwt: `<JWT: ${uatJWT.substring(0, 30)}...>`,
        isUat: true,
        site: { contentUrl: siteName }
      }
    }, null, 2));
    console.log('📡 isUat type:', typeof requestBody.credentials.isUat);
    console.log('📡 isUat value:', requestBody.credentials.isUat);

    // Sign in using UAT JWT
    const response = await axios.post(
      signInUrl,
      requestBody,
      {
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
      }
    );

    console.log('✅ Tableau REST API Sign-In Successful!');
    console.log('📡 Response Status:', response.status);
    console.log('📡 Response Keys:', Object.keys(response.data));

    res.json({
      success: true,
      data: {
        token: response.data.credentials?.token?.substring(0, 20) + '...',
        siteId: response.data.credentials?.site?.id,
        userId: response.data.credentials?.user?.id,
        status: response.status
      }
    });
  } catch (error: any) {
    console.error('❌ Tableau REST API Sign-In Failed!');
    console.error('📡 Error Type:', error.constructor.name);
    console.error('📡 Error Message:', error.message);
    console.error('📡 Response Status:', error.response?.status);
    console.error('📡 Response Headers:', error.response?.headers);
    console.error('📡 Response Body:', JSON.stringify(error.response?.data, null, 2));

    // Log request details for debugging
    console.error('📡 Request URL:', error.config?.url);
    console.error('📡 Request Method:', error.config?.method);
    console.error('📡 Request Headers:', error.config?.headers);

    res.status(500).json({
      success: false,
      status: error.response?.status,
      error: error.response?.data || error.message,
      details: {
        url: error.config?.url,
        status: error.response?.status,
        statusText: error.response?.statusText
      }
    });
  }
});

// Generate UAT JWT for Postman testing
router.post('/uat-configs/generate-test-jwt', async (req: Request, res: Response) => {
  try {
    const { userEmail, siteName, podName } = req.body;

    if (!userEmail) {
      return res.status(400).json({ error: 'User email is required' });
    }

    console.log('🧪 Generating UAT JWT for Postman testing');
    console.log('   User Email:', userEmail);

    // Get active config
    const activeConfig = await UATConfigService.getActiveConfig();
    if (!activeConfig) {
      return res.status(400).json({ error: 'No active UAT configuration found' });
    }

    // Generate UAT JWT
    const uatJWT = await UATJWTService.generateUATJWT(userEmail);

    // Get site and pod info
    const siteToUse = siteName || (activeConfig.site_name ? activeConfig.site_name.split(',')[0].trim() : '');
    const podToUse = podName || (activeConfig.pod_name ? activeConfig.pod_name.split(',')[0].trim() : '');

    // Construct the URI
    const baseUrl = `https://${podToUse}.online.tableau.com/api/3.27`;
    const signInUrl = `${baseUrl}/auth/signin`;

    // Return full details for Postman
    res.json({
      success: true,
      testDetails: {
        uri: signInUrl,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        requestBody: {
          credentials: {
            jwt: uatJWT,
            isUat: true,
            site: {
              contentUrl: siteToUse
            }
          }
        }
      },
      configInfo: {
        siteName: siteToUse,
        podName: podToUse,
        issuerUrl: activeConfig.issuer_url,
        tcmUsername: activeConfig.tcm_username
      }
    });
  } catch (error: any) {
    console.error('❌ Error generating test JWT:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Generate UAT JWT token only (for copying to Postman)
router.post('/uat-configs/generate-jwt', async (req: Request, res: Response) => {
  try {
    const { userEmail } = req.body;

    if (!userEmail) {
      return res.status(400).json({ error: 'User email is required' });
    }

    console.log('🔐 Generating UAT JWT token for:', userEmail);

    // Generate UAT JWT for testing (uses userEmail for both username and sub)
    const uatJWT = await UATJWTService.generateUATJWTForTesting(userEmail);

    res.json({
      success: true,
      jwt: uatJWT
    });
  } catch (error: any) {
    console.error('❌ Error generating JWT:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Test UAT JWT with Tableau Embedding API
router.post('/uat-configs/test-embedding', async (req: Request, res: Response) => {
  try {
    const { userEmail, siteName, podName } = req.body;

    if (!userEmail || !siteName || !podName) {
      return res.status(400).json({ error: 'User email, site name, and pod name are required' });
    }

    console.log('🧪 Admin requested Tableau Embedding API test');
    console.log('   User Email:', userEmail);
    console.log('   Site Name:', siteName);
    console.log('   Pod Name:', podName);

    // Generate UAT JWT for testing (uses userEmail for both username and sub)
    const uatJWT = await UATJWTService.generateUATJWTForTesting(userEmail);
    console.log('🔐 Generated JWT (first 50 chars):', uatJWT.substring(0, 50) + '...');

    // Construct Tableau Embedding API URL
    const baseUrl = `https://${podName}.online.tableau.com`;
    const embedSignInUrl = `${baseUrl}/vizportal/api/web/v1/auth/embed/signin`;

    const requestBody = {
      jwt: uatJWT,
    };

    console.log('📡 POST', embedSignInUrl);
    console.log('📡 Request Body Structure:', JSON.stringify({
      jwt: `<JWT: ${uatJWT.substring(0, 30)}...>`
    }, null, 2));

    // Sign in using UAT JWT with Embedding API
    const response = await axios.post(
      embedSignInUrl,
      requestBody,
      {
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
      }
    );

    console.log('✅ Tableau Embedding API Sign-In Successful!');
    console.log('📡 Response Status:', response.status);
    console.log('📡 Response Keys:', Object.keys(response.data));
    console.log('📡 Response Data:', JSON.stringify(response.data, null, 2));

    res.json({
      success: true,
      data: response.data,
      status: response.status
    });
  } catch (error: any) {
    console.error('❌ Tableau Embedding API Sign-In Failed!');
    console.error('📡 Error Type:', error.constructor.name);
    console.error('📡 Error Message:', error.message);
    console.error('📡 Response Status:', error.response?.status);
    console.error('📡 Response Headers:', error.response?.headers);
    console.error('📡 Response Body:', JSON.stringify(error.response?.data, null, 2));

    // Log request details for debugging
    console.error('📡 Request URL:', error.config?.url);
    console.error('📡 Request Method:', error.config?.method);
    console.error('📡 Request Headers:', error.config?.headers);

    res.status(500).json({
      success: false,
      status: error.response?.status,
      error: error.response?.data || error.message,
      details: {
        url: error.config?.url,
        status: error.response?.status,
        statusText: error.response?.statusText,
        errorMessage: error.message
      }
    });
  }
});

// ============= User UAT Configuration Assignment =============

// Get all users with their UAT configuration assignments and admin status
router.get('/users', async (req: Request, res: Response) => {
  try {
    const result = await pool.query(`
      SELECT
        u.id,
        u.email,
        u.role,
        u.created_at,
        u.last_login,
        EXISTS(SELECT 1 FROM admin_users WHERE user_id = u.id) as is_admin,
        up.uat_config_id,
        uc.config_name as uat_config_name,
        uc.uat_config_id as uat_config_uuid,
        uc.is_active as is_using_active_config
      FROM users u
      LEFT JOIN user_preferences up ON u.id = up.user_id
      LEFT JOIN uat_config uc ON up.uat_config_id = uc.id
      ORDER BY u.created_at DESC
    `);

    res.json(result.rows);
  } catch (error: any) {
    console.error('Failed to fetch users:', error);
    res.status(500).json({ error: error.message });
  }
});

// Assign UAT configuration to a user
router.post('/users/:userId/uat-config', async (req: Request, res: Response) => {
  try {
    const userId = parseInt(req.params.userId);
    const { uatConfigId } = req.body;

    if (!userId || !uatConfigId) {
      return res.status(400).json({ error: 'User ID and UAT Config ID are required' });
    }

    // Verify the UAT config exists
    const configCheck = await pool.query(
      'SELECT id, config_name FROM uat_config WHERE id = $1',
      [uatConfigId]
    );

    if (configCheck.rows.length === 0) {
      return res.status(404).json({ error: 'UAT configuration not found' });
    }

    // Verify the user exists
    const userCheck = await pool.query(
      'SELECT id, email FROM users WHERE id = $1',
      [userId]
    );

    if (userCheck.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Check if user_preferences exists, create if not
    const prefCheck = await pool.query(
      'SELECT user_id FROM user_preferences WHERE user_id = $1',
      [userId]
    );

    if (prefCheck.rows.length === 0) {
      // Create user_preferences with UAT assignment
      await pool.query(
        'INSERT INTO user_preferences (user_id, uat_config_id) VALUES ($1, $2)',
        [userId, uatConfigId]
      );
    } else {
      // Update existing user_preferences
      await pool.query(
        'UPDATE user_preferences SET uat_config_id = $1 WHERE user_id = $2',
        [uatConfigId, userId]
      );
    }

    res.json({
      success: true,
      message: `UAT configuration "${configCheck.rows[0].config_name}" assigned to user ${userCheck.rows[0].email}`,
      userId,
      uatConfigId,
    });
  } catch (error: any) {
    console.error('Failed to assign UAT config to user:', error);
    res.status(500).json({ error: error.message });
  }
});

// Remove UAT configuration assignment from a user (will fall back to active config)
router.delete('/users/:userId/uat-config', async (req: Request, res: Response) => {
  try {
    const userId = parseInt(req.params.userId);

    if (!userId) {
      return res.status(400).json({ error: 'User ID is required' });
    }

    // Update user_preferences to remove UAT assignment
    await pool.query(
      'UPDATE user_preferences SET uat_config_id = NULL WHERE user_id = $1',
      [userId]
    );

    res.json({
      success: true,
      message: 'UAT configuration assignment removed. User will use the active configuration.',
      userId,
    });
  } catch (error: any) {
    console.error('Failed to remove UAT config assignment:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get all users assigned to a specific UAT configuration
router.get('/uat-configs/:configId/users', async (req: Request, res: Response) => {
  try {
    const configId = parseInt(req.params.configId);

    if (!configId) {
      return res.status(400).json({ error: 'Config ID is required' });
    }

    const result = await pool.query(`
      SELECT
        u.id,
        u.email,
        u.name,
        u.role,
        u.created_at
      FROM users u
      JOIN user_preferences up ON u.id = up.user_id
      WHERE up.uat_config_id = $1
      ORDER BY u.email ASC
    `, [configId]);

    res.json({
      configId,
      userCount: result.rows.length,
      users: result.rows,
    });
  } catch (error: any) {
    console.error('Failed to fetch users for config:', error);
    res.status(500).json({ error: error.message });
  }
});

// Bulk assign UAT configuration to multiple users
router.post('/uat-configs/:configId/assign-users', async (req: Request, res: Response) => {
  try {
    const configId = parseInt(req.params.configId);
    const { userIds } = req.body;

    if (!configId || !Array.isArray(userIds) || userIds.length === 0) {
      return res.status(400).json({ error: 'Config ID and user IDs array are required' });
    }

    // Verify the UAT config exists
    const configCheck = await pool.query(
      'SELECT id, config_name FROM uat_config WHERE id = $1',
      [configId]
    );

    if (configCheck.rows.length === 0) {
      return res.status(404).json({ error: 'UAT configuration not found' });
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      let assignedCount = 0;
      for (const userId of userIds) {
        // Check if user_preferences exists
        const prefCheck = await client.query(
          'SELECT id FROM user_preferences WHERE user_id = $1',
          [userId]
        );

        if (prefCheck.rows.length === 0) {
          // Create user_preferences with UAT assignment
          await client.query(
            'INSERT INTO user_preferences (user_id, uat_config_id) VALUES ($1, $2)',
            [userId, configId]
          );
        } else {
          // Update existing user_preferences
          await client.query(
            'UPDATE user_preferences SET uat_config_id = $1 WHERE user_id = $2',
            [configId, userId]
          );
        }
        assignedCount++;
      }

      await client.query('COMMIT');

      res.json({
        success: true,
        message: `UAT configuration "${configCheck.rows[0].config_name}" assigned to ${assignedCount} users`,
        configId,
        assignedCount,
      });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Failed to bulk assign UAT config:', error);
    res.status(500).json({ error: error.message });
  }
});

export default router;

// ============= Encryption Key Status =============

// Check if encryption key is configured
router.get('/encryption-key-status', async (req: Request, res: Response) => {
  try {
    const encryptionKey = process.env.ENCRYPTION_KEY;
    const configured = Boolean(encryptionKey && encryptionKey.length === 64);
    
    res.json({
      configured,
      keyLength: encryptionKey ? encryptionKey.length : 0,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});
