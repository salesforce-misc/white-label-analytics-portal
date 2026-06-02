import { Router, Request, Response } from 'express';
import { requireAdmin } from '../middleware/auth';
import { TCMBootstrapService } from '../services/tcm-bootstrap.service';
import { UATConfigService } from '../services/uat-config.service';
import { CryptoService } from '../services/crypto.service';

const router = Router();
router.use(requireAdmin);

// Bootstrap TCM authentication
router.post('/bootstrap', async (req: Request, res: Response) => {
  try {
    const { patName, patSecret } = req.body;

    if (!patName || !patSecret) {
      return res.status(400).json({ error: 'PAT name and secret are required' });
    }

    console.log('📥 Received bootstrap request for PAT:', patName);

    const result = await TCMBootstrapService.bootstrapLogin(patName, patSecret);

    res.json({
      success: true,
      message: 'TCM Bootstrap successful',
      sessionToken: result.sessionToken,
      expiresAt: result.expiresAt,
    });
  } catch (error: any) {
    console.error('❌ Bootstrap endpoint error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Generate RSA key pair
router.post('/generate-keys', async (req: Request, res: Response) => {
  try {
    console.log('🔑 Generating RSA key pair...');

    const { publicKey, privateKey, keyId } = CryptoService.generateRSAKeyPair();

    res.json({
      publicKey,
      privateKey, // Frontend will display this ONCE for user to save
      keyId,
      warning: 'Save the private key securely. It will not be shown again.',
    });
  } catch (error: any) {
    console.error('❌ Key generation error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get available sites
router.get('/sites', async (req: Request, res: Response) => {
  try {
    const sessionToken = await TCMBootstrapService.getSessionToken();
    const tenantId = await TCMBootstrapService.getTenantId();

    if (!sessionToken || !tenantId) {
      return res.status(400).json({ error: 'Please bootstrap TCM first' });
    }

    const sites = await UATConfigService.getAllSites(sessionToken, tenantId);

    // Format sites for frontend
    // API returns: { siteUUID, name, contentUrl, ... }
    const formattedSites = sites.map((site: any) => ({
      id: site.siteUUID,
      name: site.name || '',
      contentUrl: site.contentUrl || '',
      displayName: site.name || site.contentUrl || site.siteUUID,
    }));

    res.json({ sites: formattedSites });
  } catch (error: any) {
    console.error('❌ Failed to fetch sites:', error);
    res.status(500).json({ error: error.message });
  }
});

// Create UAT configuration
router.post('/uat-config', async (req: Request, res: Response) => {
  try {
    const {
      configName, publicKey, privateKey, keyId, scopes, siteName, siteNames,
      connectedAppClientIds, connectedAppSecretIds, connectedAppSecretValues
    } = req.body;

    // Validate required fields
    if (!configName || !publicKey || !privateKey || !keyId || !scopes || scopes.length === 0) {
      return res.status(400).json({ error: 'All required fields must be provided' });
    }

    // Support both single siteName (legacy) and multiple siteNames
    const sitesToUse = siteNames || (siteName ? [siteName] : []);

    console.log('📥 Received UAT config creation request:', configName);
    console.log('   Scopes:', scopes);
    console.log('   Sites:', sitesToUse.length > 0 ? sitesToUse.join(', ') : 'Not provided');
    console.log('   Connected App Credentials:', connectedAppClientIds ? 'Provided' : 'Not provided');

    // Get session token and tenant ID to fetch pod names for selected sites
    const sessionToken = await TCMBootstrapService.getSessionToken();
    const tenantId = await TCMBootstrapService.getTenantId();

    // Fetch sites to get pod names
    let podNames: string[] = [];
    if (sessionToken && tenantId && sitesToUse.length > 0) {
      const sites = await UATConfigService.getAllSites(sessionToken, tenantId);

      // Map each selected site to its pod name
      for (const siteName of sitesToUse) {
        const site = sites.find((s: any) =>
          s.contentUrl === siteName || s.name === siteName
        );
        if (site && site.podName) {
          podNames.push(site.podName);
        } else {
          console.log(`⚠️  No pod name found for site: ${siteName}`);
          podNames.push(''); // Placeholder for missing pod name
        }
      }
    }

    // Store pod names as comma-separated string matching the order of sites
    const podName = podNames.length > 0 ? podNames.join(',') : null;

    // Create config in TCM (tcmUsername is no longer needed as it's derived from PAT)
    const tcmResponse = await UATConfigService.createUATConfig({
      configName,
      publicKey,
      scopes,
      siteNames: sitesToUse,
    });

    // Extract the actual configId (UUID) from the response
    // TCM returns both 'id' (composite string) and 'configId' (UUID)
    const configIdToStore = tcmResponse.configId || tcmResponse.id;
    console.log('📝 Storing config ID in database:', configIdToStore);

    // Store in database (tcmUsername is no longer stored as it's derived from PAT at runtime)
    await UATConfigService.storeUATConfig(
      configName,
      configIdToStore,
      publicKey,
      privateKey,
      keyId,
      scopes,
      sitesToUse,
      podName,
      tcmResponse.issuerUrl,
      null, // tcmUsername no longer needed
      connectedAppClientIds,
      connectedAppSecretIds,
      connectedAppSecretValues
    );

    res.json({
      success: true,
      message: 'UAT Configuration created successfully',
      configId: configIdToStore,
    });
  } catch (error: any) {
    console.error('❌ UAT config creation error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get current UAT config status
router.get('/uat-config/status', async (req: Request, res: Response) => {
  try {
    const config = await UATConfigService.getConfigStatus();

    if (!config) {
      return res.json({ configured: false });
    }

    res.json({
      configured: true,
      configName: config.config_name,
      configId: config.uat_config_id,
      keyId: config.key_id,
      scopes: config.scopes,
      tenantId: config.tenant_id,
      siteName: config.site_name,
      createdAt: config.created_at,
    });
  } catch (error: any) {
    console.error('❌ Status check error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get all UAT configurations
router.get('/uat-configs', async (req: Request, res: Response) => {
  try {
    const configs = await UATConfigService.getAllConfigs();
    res.json({ configs });
  } catch (error: any) {
    console.error('❌ Failed to fetch configs:', error);
    res.status(500).json({ error: error.message });
  }
});

// Set a UAT configuration as active
router.post('/uat-config/:id/activate', async (req: Request, res: Response) => {
  try {
    const configId = parseInt(req.params.id, 10);
    if (isNaN(configId)) {
      return res.status(400).json({ error: 'Invalid configuration ID' });
    }

    await UATConfigService.setActiveConfig(configId);
    res.json({ success: true, message: 'Configuration set as active' });
  } catch (error: any) {
    console.error('❌ Failed to set active config:', error);
    res.status(500).json({ error: error.message });
  }
});

// Delete a UAT configuration
router.delete('/uat-config/:id', async (req: Request, res: Response) => {
  try {
    const configId = parseInt(req.params.id, 10);
    if (isNaN(configId)) {
      return res.status(400).json({ error: 'Invalid configuration ID' });
    }

    await UATConfigService.deleteConfig(configId);
    res.json({ success: true, message: 'Configuration deleted successfully' });
  } catch (error: any) {
    console.error('❌ Failed to delete config:', error);
    res.status(500).json({ error: error.message });
  }
});

// Check if bootstrap is complete
router.get('/bootstrap/status', async (req: Request, res: Response) => {
  try {
    const isBootstrapped = await TCMBootstrapService.isBootstrapped();
    res.json({ bootstrapped: isBootstrapped });
  } catch (error: any) {
    console.error('❌ Bootstrap status check error:', error);
    res.status(500).json({ error: error.message });
  }
});

export default router;
