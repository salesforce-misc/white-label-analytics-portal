import { Router, Request, Response } from 'express';
import { requireAuth } from '../middleware/auth';
import { TableauPulseService } from '../services/tableau-pulse.service';
import pool from '../config/database';

const router = Router();

// All routes require authentication
router.use(requireAuth);

// Get pulse metric definitions for gallery
router.get('/definitions', async (req: Request, res: Response) => {
  try {
    const user = req.user as any;
    const { siteName } = req.query;

    if (!siteName || typeof siteName !== 'string') {
      return res.status(400).json({ error: 'siteName query parameter is required' });
    }

    console.log('📊 Fetching pulse definitions for user:', user.id, 'site:', siteName);

    // Fetch definitions using Tableau Pulse API with per-user UAT config
    const definitions = await TableauPulseService.getDefinitions(user.email, siteName, user.id);

    res.json({ definitions });
  } catch (error: any) {
    console.error('❌ Failed to fetch pulse definitions:', error);
    res.status(500).json({
      error: 'Failed to fetch pulse definitions',
      message: error.message
    });
  }
});

// Get metrics for a specific pulse definition
router.get('/definitions/:definitionId/metrics', async (req: Request, res: Response) => {
  try {
    const user = req.user as any;
    const { definitionId } = req.params;
    const { siteName, pageSize, pageToken } = req.query;

    if (!siteName || typeof siteName !== 'string') {
      return res.status(400).json({ error: 'siteName query parameter is required' });
    }

    console.log('📊 Fetching metrics for definition:', definitionId, 'user:', user.id, 'site:', siteName);
    if (pageSize) console.log('   Page size:', pageSize);
    if (pageToken) console.log('   Page token:', pageToken);

    // Fetch metrics using Tableau Pulse API with per-user UAT config
    const response = await TableauPulseService.getMetricsForDefinition(
      user.email,
      siteName,
      definitionId,
      user.id,
      pageSize ? String(pageSize) : undefined,
      pageToken ? String(pageToken) : undefined
    );

    res.json(response);
  } catch (error: any) {
    console.error('❌ Failed to fetch pulse metrics:', error);
    res.status(500).json({
      error: 'Failed to fetch pulse metrics',
      message: error.message
    });
  }
});

// Get user's favorite pulse metrics (from Tableau subscriptions only, no database)
router.get('/favorites', async (req: Request, res: Response) => {
  try {
    const user = req.user as any;

    console.log('📊 Fetching pulse subscriptions (favorites) from ALL sites for user:', user.id);

    // Get user's UAT config via user_preferences JOIN with uat_config
    const config = await pool.query(
      `SELECT uc.*
       FROM user_preferences up
       JOIN uat_config uc ON up.uat_config_id = uc.id
       WHERE up.user_id = $1
       LIMIT 1`,
      [user.id]
    );

    // If user has no specific config, get the active config
    let uatConfig;
    if (config.rows.length === 0) {
      console.log('⚠️  User has no assigned UAT config. Using active config.');
      const activeConfig = await pool.query(
        `SELECT * FROM uat_config WHERE is_active = true LIMIT 1`
      );

      if (activeConfig.rows.length === 0) {
        console.log('⚠️  No active UAT config found');
        return res.json([]);
      }

      uatConfig = activeConfig.rows[0];
    } else {
      uatConfig = config.rows[0];
    }

    const siteNames = uatConfig.site_name ? uatConfig.site_name.split(',').map((s: string) => s.trim()) : [];
    const podNames = uatConfig.pod_name ? uatConfig.pod_name.split(',').map((s: string) => s.trim()) : [];

    console.log(`   Found ${siteNames.length} sites in UAT config:`, siteNames);

    // Fetch subscriptions from each site
    const allSubscriptions: any[] = [];

    for (let i = 0; i < siteNames.length; i++) {
      const siteName = siteNames[i];
      const podName = podNames[i];

      console.log(`   Checking site ${i + 1}/${siteNames.length}: ${siteName} (${podName})`);

      try {
        const subscriptions = await TableauPulseService.getSubscriptions(user.email, siteName, user.id);
        console.log(`   ✅ Found ${subscriptions.length} subscriptions on ${siteName}`);

        // Enrich each subscription with metric and definition details
        const enrichedSubscriptions = await Promise.all(
          subscriptions.map(async (sub: any) => {
            try {
              // Fetch metric details
              const metricResponse = await TableauPulseService.getMetric(user.email, siteName, sub.metric_id, user.id);
              // Handle nested metric structure (response has { metric: {...} })
              const metricData = metricResponse?.metric || metricResponse;

              console.log(`   📋 Metric ${sub.metric_id}: definition_id = ${metricData?.definition_id}`);

              // Fetch definition details if definition_id exists
              let definition = null;
              if (metricData?.definition_id) {
                console.log(`   🔍 Fetching definition ${metricData.definition_id}`);
                const definitionResponse = await TableauPulseService.getDefinition(user.email, siteName, metricData.definition_id, user.id);

                // Handle nested definition structure (response may have { definition: {...} })
                const definitionData = definitionResponse?.definition || definitionResponse;
                definition = definitionData;

                console.log(`   ✅ Definition fetched: ${definition?.metadata?.name}`);
                console.log(`   📋 Definition keys:`, Object.keys(definition || {}));
                console.log(`   📋 Definition representation_options:`, JSON.stringify(definition?.representation_options, null, 2));
              }

              return {
                subscription: sub,
                metric: metricData,
                definition: definition,
                site_name: siteName,
                pod_name: podName,
              };
            } catch (metricError: any) {
              console.error(`   ⚠️  Failed to fetch details for ${sub.metric_id}:`, metricError.message);
              return {
                subscription: sub,
                metric: null,
                definition: null,
                site_name: siteName,
                pod_name: podName,
              };
            }
          })
        );

        allSubscriptions.push(...enrichedSubscriptions);
      } catch (error: any) {
        console.error(`   ❌ Failed to fetch subscriptions from ${siteName}:`, error.message);
      }
    }

    console.log(`✅ Total subscriptions found across all sites: ${allSubscriptions.length}`);

    // Group subscriptions by definition
    const definitionMap = new Map();

    for (const item of allSubscriptions) {
      const { subscription, metric, definition, site_name, pod_name } = item;

      if (!definition || !metric?.definition_id) {
        console.log(`   ⚠️  Skipping subscription ${subscription.id} - no definition found`);
        continue;
      }

      const definitionId = metric.definition_id;

      if (!definitionMap.has(definitionId)) {
        // Extract definition name from metadata
        const definitionName = definition?.metadata?.name || `Definition ${definitionId}`;
        const definitionDescription = definition?.metadata?.description || null;

        definitionMap.set(definitionId, {
          definition_id: definitionId,
          definition_name: definitionName,
          definition_description: definitionDescription,
          site_name,
          pod_name,
          definition: definition, // Full definition for UI
          subscriptions: []
        });
      }

      // Add subscription to this definition
      definitionMap.get(definitionId).subscriptions.push({
        subscription_id: subscription.id,
        metric_id: metric.id,
        metric_name: metric.name || metric.metadata?.name || `Metric ${metric.id}`,
        metric: metric, // Full metric for UI
        created_at: subscription.created_at || new Date().toISOString(),
      });
    }

    // Convert map to array
    const groupedFavorites = Array.from(definitionMap.values());

    console.log(`✅ Grouped into ${groupedFavorites.length} definitions`);
    console.log(`✅ Returning ${groupedFavorites.length} definition groups to client`);

    res.json(groupedFavorites);
  } catch (error: any) {
    console.error('❌ Failed to fetch favorite pulse metrics:', error);
    res.status(500).json({
      error: 'Failed to fetch favorite pulse metrics',
      message: error.message
    });
  }
});

// Add pulse metric to favorites (creates subscription via Tableau API only, no database)
router.post('/favorites', async (req: Request, res: Response) => {
  try {
    const user = req.user as any;
    const { siteName, metricId } = req.body;

    if (!siteName || !metricId) {
      return res.status(400).json({ error: 'siteName and metricId are required' });
    }

    console.log('⭐ Creating pulse subscription for user:', user.id);
    console.log('   Site:', siteName);
    console.log('   Metric ID:', metricId);

    // Create subscription via Tableau Pulse API ONLY (no database storage)
    const result = await TableauPulseService.createSubscription(user.email, siteName, metricId, user.id);

    if (!result || !result.subscriptionId) {
      return res.status(500).json({ error: 'Failed to create pulse subscription' });
    }

    console.log('✅ Pulse subscription created:', result.subscriptionId);

    // Return the subscription details
    res.json({
      id: result.subscriptionId,
      subscription_id: result.subscriptionId,
      metric_id: metricId,
      site_name: siteName,
      message: 'Subscription created successfully'
    });
  } catch (error: any) {
    console.error('❌ Failed to create pulse subscription:', error);
    res.status(500).json({
      error: 'Failed to create pulse subscription',
      message: error.message
    });
  }
});

// Remove pulse metric from favorites (deletes subscription via Tableau API only, no database)
router.delete('/favorites/:subscriptionId', async (req: Request, res: Response) => {
  try {
    const user = req.user as any;
    const { subscriptionId } = req.params;
    const { siteName } = req.query;

    if (!siteName || typeof siteName !== 'string') {
      return res.status(400).json({ error: 'siteName query parameter is required' });
    }

    console.log('🗑️  Deleting pulse subscription:', subscriptionId);
    console.log('   Site:', siteName);

    // Delete subscription via Tableau Pulse API ONLY (no database deletion)
    const deleted = await TableauPulseService.deleteSubscription(
      user.email,
      siteName,
      subscriptionId,
      user.id
    );

    if (!deleted) {
      return res.status(500).json({ error: 'Failed to delete pulse subscription from Tableau' });
    }

    console.log('✅ Pulse subscription deleted');

    res.json({ message: 'Subscription deleted successfully' });
  } catch (error: any) {
    console.error('❌ Failed to delete pulse subscription:', error);
    res.status(500).json({
      error: 'Failed to delete pulse subscription',
      message: error.message
    });
  }
});

// Check if metric is favorited (checks Tableau subscriptions only, no database)
router.get('/favorites/check', async (req: Request, res: Response) => {
  try {
    const user = req.user as any;
    const { siteName, metricId } = req.query;

    if (!siteName || !metricId || typeof siteName !== 'string' || typeof metricId !== 'string') {
      return res.status(400).json({ error: 'siteName and metricId are required' });
    }

    console.log('🔍 Checking if metric is subscribed:', metricId, 'on site:', siteName);

    // Fetch subscriptions from Tableau API
    const subscriptions = await TableauPulseService.getSubscriptions(user.email, siteName, user.id);

    // Check if this metric is in the subscriptions
    const subscription = subscriptions.find((sub: any) => sub.metric_id === metricId);

    res.json({
      isFavorite: !!subscription,
      favoriteId: subscription?.id || null,
      subscriptionId: subscription?.id || null
    });
  } catch (error: any) {
    console.error('❌ Failed to check pulse metric subscription status:', error);
    res.status(500).json({
      error: 'Failed to check subscription status',
      message: error.message
    });
  }
});

// Get subscriptions from Tableau Pulse API
router.get('/subscriptions', async (req: Request, res: Response) => {
  try {
    const user = req.user as any;
    const { siteName } = req.query;

    if (!siteName || typeof siteName !== 'string') {
      return res.status(400).json({ error: 'siteName query parameter is required' });
    }

    console.log('📊 Fetching pulse subscriptions for user:', user.id, 'site:', siteName);

    // Fetch subscriptions from Tableau Pulse API with per-user UAT config
    const subscriptions = await TableauPulseService.getSubscriptions(user.email, siteName, user.id);

    res.json({ subscriptions });
  } catch (error: any) {
    console.error('❌ Failed to fetch pulse subscriptions:', error);
    res.status(500).json({
      error: 'Failed to fetch pulse subscriptions',
      message: error.message
    });
  }
});

// Get subscriptions from ALL configured sites in UAT config
router.get('/subscriptions/all', async (req: Request, res: Response) => {
  try {
    const user = req.user as any;

    console.log('📊 Fetching pulse subscriptions from ALL sites for user:', user.id);

    // Get user's UAT config via user_preferences JOIN with uat_config
    const config = await pool.query(
      `SELECT uc.*
       FROM user_preferences up
       JOIN uat_config uc ON up.uat_config_id = uc.id
       WHERE up.user_id = $1
       LIMIT 1`,
      [user.id]
    );

    // If user has no specific config, get the active config
    let uatConfig;
    if (config.rows.length === 0) {
      console.log('⚠️  User has no assigned UAT config. Using active config.');
      const activeConfig = await pool.query(
        `SELECT * FROM uat_config WHERE is_active = true LIMIT 1`
      );

      if (activeConfig.rows.length === 0) {
        console.log('⚠️  No active UAT config found');
        return res.json({ subscriptions: [], sites: [] });
      }

      uatConfig = activeConfig.rows[0];
    } else {
      uatConfig = config.rows[0];
    }
    const siteNames = uatConfig.site_name ? uatConfig.site_name.split(',').map((s: string) => s.trim()) : [];
    const podNames = uatConfig.pod_name ? uatConfig.pod_name.split(',').map((s: string) => s.trim()) : [];

    console.log(`   Found ${siteNames.length} sites in UAT config:`, siteNames);
    console.log(`   Found ${podNames.length} pods in UAT config:`, podNames);

    // Fetch subscriptions from each site
    const allSubscriptions: any[] = [];
    const sitesChecked: Array<{ siteName: string; podName: string; count: number }> = [];

    for (let i = 0; i < siteNames.length; i++) {
      const siteName = siteNames[i];
      const podName = podNames[i];

      console.log(`   Checking site ${i + 1}/${siteNames.length}: ${siteName} (${podName})`);

      try {
        const subscriptions = await TableauPulseService.getSubscriptions(user.email, siteName, user.id);
        console.log(`   ✅ Found ${subscriptions.length} subscriptions on ${siteName}`);

        // Enrich each subscription with metric details
        const enrichedSubscriptions = await Promise.all(
          subscriptions.map(async (sub: any) => {
            try {
              const metric = await TableauPulseService.getMetric(user.email, siteName, sub.metric_id, user.id);
              return {
                ...sub,
                site_name: siteName,
                pod_name: podName,
                metric_name: metric?.name || metric?.metadata?.name || `Metric ${sub.metric_id}`,
                metric_description: metric?.description || metric?.metadata?.description || null,
                definition_id: metric?.definition_id || null,
              };
            } catch (metricError: any) {
              console.error(`   ⚠️  Failed to fetch metric details for ${sub.metric_id}:`, metricError.message);
              // Return subscription without enrichment
              return {
                ...sub,
                site_name: siteName,
                pod_name: podName,
                metric_name: `Metric ${sub.metric_id}`,
                metric_description: null,
                definition_id: null,
              };
            }
          })
        );

        allSubscriptions.push(...enrichedSubscriptions);
        sitesChecked.push({ siteName, podName, count: subscriptions.length });
      } catch (error: any) {
        console.error(`   ❌ Failed to fetch subscriptions from ${siteName}:`, error.message);
        sitesChecked.push({ siteName, podName, count: 0 });
      }
    }

    console.log(`✅ Total subscriptions found across all sites: ${allSubscriptions.length}`);

    res.json({
      subscriptions: allSubscriptions,
      sites: sitesChecked,
      totalCount: allSubscriptions.length,
    });
  } catch (error: any) {
    console.error('❌ Failed to fetch pulse subscriptions from all sites:', error);
    res.status(500).json({
      error: 'Failed to fetch pulse subscriptions',
      message: error.message
    });
  }
});

// Get pulse insights for a specific metric
router.post('/insights', async (req: Request, res: Response) => {
  try {
    const user = req.user as any;
    const { siteName, definitionId, metricId, definitionName, metricDescription, definition } = req.body;

    if (!siteName || !definitionId || !metricId || !definitionName) {
      return res.status(400).json({
        error: 'siteName, definitionId, metricId, and definitionName are required'
      });
    }

    console.log('💡 Fetching pulse insights for user:', user.id);
    console.log('   Site:', siteName);
    console.log('   Definition ID:', definitionId);
    console.log('   Metric ID:', metricId);
    console.log('   Definition Name:', definitionName);
    console.log('   Metric Description:', metricDescription || 'none');
    console.log('   Definition received:', definition ? 'yes' : 'no');
    console.log('   Definition keys:', definition ? Object.keys(definition) : 'none');

    // Fetch full definition if not provided
    let fullDefinition = definition;
    if (!fullDefinition || !fullDefinition.representation_options) {
      console.log('   🔍 Definition not complete, fetching full definition...');
      const defResponse = await TableauPulseService.getDefinition(user.email, siteName, definitionId, user.id);
      fullDefinition = defResponse?.definition || defResponse;
      console.log('   📋 Fetched definition keys:', Object.keys(fullDefinition || {}));
    }

    console.log('   📋 Definition representation_options:', JSON.stringify(fullDefinition?.representation_options, null, 2));
    console.log('   📋 Definition insights_options:', JSON.stringify(fullDefinition?.insights_options, null, 2));
    console.log('   📋 Definition extension_options:', JSON.stringify(fullDefinition?.extension_options, null, 2));

    // Fetch insights using Tableau Pulse API with per-user UAT config and full definition
    const insights = await TableauPulseService.getInsights(
      user.email,
      siteName,
      definitionId,
      metricId,
      definitionName,
      metricDescription,
      fullDefinition,
      user.id
    );

    if (!insights) {
      return res.status(500).json({ error: 'Failed to fetch pulse insights' });
    }

    res.json(insights);
  } catch (error: any) {
    console.error('❌ Failed to fetch pulse insights:', error);
    res.status(500).json({
      error: 'Failed to fetch pulse insights',
      message: error.message
    });
  }
});

export default router;
