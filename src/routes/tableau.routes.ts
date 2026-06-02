import { Router, Request, Response } from 'express';
import { requireAuth } from '../middleware/auth';
import { requireTableauAccess } from '../middleware/tableau-auth';
import { TableauService } from '../services/tableau.service';
import { TableauRestService } from '../services/tableau-rest.service';
import { TableauUATRestService } from '../services/tableau-uat-rest.service';
import { SessionUser } from '../types';

const router = Router();

// All routes require authentication
router.use(requireAuth);

// Get Tableau JWT token for current user
// Supports both UAT (for REST API) and Connected App (for Embedding)
router.get('/token', async (req: Request, res: Response) => {
  try {
    const user = req.user as SessionUser;
    const { purpose = 'embedding', siteName, testEmail } = req.query;

    // Determine which email to use:
    // - If testEmail is provided (from UAT test UI), use that
    // - Otherwise use the logged-in user's email
    const emailForToken = (testEmail && typeof testEmail === 'string') ? testEmail : user.email;

    console.log('🎫 Generating JWT token');
    console.log('   User (logged in):', user.email);
    console.log('   Email for token (sub claim):', emailForToken);
    console.log('   Purpose:', purpose);
    console.log('   Site Name:', siteName || 'Not specified');

    // Purpose determines which JWT type to generate:
    // - 'rest': UAT JWT (RS256) for Tableau REST API
    // - 'embedding': Connected App JWT (HS256) for Tableau Embedding API
    if (purpose === 'rest') {
      // Generate UAT JWT for Tableau REST API (with user-specific config)
      const { UATJWTService } = require('../services/uat-jwt.service');
      const uatJWT = await UATJWTService.generateUATJWTForTableau(emailForToken, user.id);

      console.log('✅ UAT JWT generated successfully for REST API');
      return res.json({ token: uatJWT });
    }

    // Default: Generate Connected App JWT for Tableau Embedding
    if (!siteName || typeof siteName !== 'string') {
      return res.status(400).json({
        error: 'siteName query parameter is required for embedding tokens',
        hint: 'Example: /api/tableau/token?purpose=embedding&siteName=your-site-name'
      });
    }

    // Get Connected App credentials for the specified site (per-user or active config)
    const { UATConfigService } = require('../services/uat-config.service');
    const credentials = await UATConfigService.getConnectedAppCredentialsForSite(siteName, user.id);

    if (!credentials) {
      return res.status(404).json({
        error: `No Connected App credentials found for site "${siteName}"`,
        hint: 'Configure Connected App credentials in the UAT Configuration admin panel'
      });
    }

    // Generate Connected App JWT for embedding
    // Include both view and Pulse scopes so the same token works for both
    const { ConnectedAppJWTService } = require('../services/connected-app-jwt.service');
    const scopes = [
      'tableau:views:embed',
      'tableau:views:embed_authoring',
      'tableau:insights:embed',
      'tableau:pulse:insights:read',
      'tableau:pulse:subscriptions:read',
      'tableau:pulse:metrics:read'
    ];

    const embeddingJWT = ConnectedAppJWTService.generateEmbeddingJWT(
      emailForToken,
      credentials.clientId,
      credentials.secretId,
      credentials.secretValue,
      scopes
    );

    console.log('✅ Connected App JWT generated successfully for embedding (with Pulse scopes)');

    res.json({ token: embeddingJWT });
  } catch (error: any) {
    console.error('❌ Failed to generate JWT token:', error.message);
    res.status(500).json({ error: error.message || 'Failed to generate token' });
  }
});

// Get Tableau server URL
router.get('/server-url', async (req: Request, res: Response) => {
  try {
    const config = await TableauService.getConfig();

    if (!config) {
      return res.status(503).json({ error: 'Tableau not configured' });
    }

    res.json({ server_url: config.server_url });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Get user's accessible workbooks from Tableau (with UAT) for a specific site
router.get('/my-workbooks', async (req: Request, res: Response) => {
  try {
    const user = req.user as SessionUser;
    const { siteName } = req.query;

    if (!siteName || typeof siteName !== 'string') {
      return res.status(400).json({ error: 'siteName query parameter is required' });
    }

    console.log('📍 GET /api/tableau/my-workbooks');
    console.log('📊 Request Parameters:', { email: user.email, userId: user.id, siteName });

    // Fetch workbooks using Tableau REST API with UAT authentication (with per-user UAT config)
    const workbooks = await TableauRestService.getWorkbooksForSite(user.email, siteName, user.id);

    console.log(`✅ Response: Returning ${workbooks.length} workbooks for site ${siteName}`);
    if (workbooks.length > 0) {
      console.log('📄 Sample workbook:', JSON.stringify(workbooks[0], null, 2));
    }

    res.json({ workbooks });
  } catch (error: any) {
    console.error('❌ Failed to fetch workbooks:', error);
    console.error('❌ Error details:', error.response?.data || error.message);
    res.status(500).json({
      error: 'Failed to fetch workbooks',
      message: error.message
    });
  }
});

// Get views within a specific workbook for a specific site
router.get('/workbook/:workbookId/views', async (req: Request, res: Response) => {
  try {
    const user = req.user as SessionUser;
    const { workbookId } = req.params;
    const { siteName } = req.query;

    if (!siteName || typeof siteName !== 'string') {
      return res.status(400).json({ error: 'siteName query parameter is required' });
    }

    console.log('📊 Fetching views for workbook:', workbookId, 'on site:', siteName, 'for user:', user.id);

    // Fetch views using Tableau REST API with UAT authentication (with per-user UAT config)
    const views = await TableauRestService.getWorkbookViews(user.email, siteName, workbookId, user.id);

    res.json({ views });
  } catch (error: any) {
    console.error('❌ Failed to fetch workbook views:', error);
    res.status(500).json({
      error: 'Failed to fetch workbook views',
      message: error.message
    });
  }
});

// Get preview image for a view
router.get('/workbook/:workbookId/views/:viewId/previewImage', async (req: Request, res: Response) => {
  try {
    const user = req.user as SessionUser;
    const { workbookId, viewId } = req.params;
    const { siteName } = req.query;

    if (!siteName || typeof siteName !== 'string') {
      return res.status(400).json({ error: 'siteName query parameter is required' });
    }

    console.log('🖼️  Fetching preview image for view:', viewId, 'in workbook:', workbookId, 'on site:', siteName, 'for user:', user.id);

    // Fetch preview image using Tableau REST API with UAT authentication (with per-user UAT config)
    const imageDataUrl = await TableauRestService.getViewPreviewImage(user.email, siteName, workbookId, viewId, user.id);

    if (!imageDataUrl) {
      return res.status(404).json({ error: 'Preview image not found' });
    }

    res.json({ previewImage: imageDataUrl });
  } catch (error: any) {
    console.error('❌ Failed to fetch view preview image:', error);
    res.status(500).json({
      error: 'Failed to fetch view preview image',
      message: error.message
    });
  }
});

export default router;
