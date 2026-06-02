import { Router, Request, Response } from 'express';
import { requireAuth } from '../middleware/auth';
import { requireTableauLicense } from '../middleware/tableau-auth';
import { TableauRestService } from '../services/tableau-rest.service';
import pool from '../config/database';
import { SessionUser } from '../types';

const router = Router();

// All routes require authentication
router.use(requireAuth);

// Get available sites from UAT configuration (per-user or active)
router.get('/sites', async (req: Request, res: Response) => {
  try {
    const user = req.user as SessionUser;
    console.log(`📍 GET /api/user/sites - Fetching available sites for user ${user.id} (${user.email})`);
    const sites = await TableauRestService.getAvailableSites(user.id);
    console.log(`✅ Returning ${sites.length} available sites:`, JSON.stringify(sites, null, 2));
    res.json(sites);
  } catch (error: any) {
    console.error('❌ Error fetching sites:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get workbooks for current user from Tableau (for a specific site)
router.get('/dashboards', async (req: Request, res: Response) => {
  try {
    const user = req.user as SessionUser;
    const { siteName } = req.query;

    if (!siteName || typeof siteName !== 'string') {
      return res.status(400).json({ error: 'siteName query parameter is required' });
    }

    console.log(`📋 Fetching workbooks for user: ${user.email} (ID: ${user.id}) on site: ${siteName}`);

    // Fetch workbooks directly from Tableau using Tableau REST API (with per-user UAT config)
    const workbooks = await TableauRestService.getWorkbooksForSite(user.email, siteName, user.id);

    console.log(`✅ Returning ${workbooks.length} workbooks`);

    res.json(workbooks);
  } catch (error: any) {
    console.error('❌ Error fetching workbooks:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get default dashboard preference for user
router.get('/dashboard/default', async (req: Request, res: Response) => {
  try {
    const user = req.user as SessionUser;

    console.log(`🔍 Fetching default dashboard preference for user: ${user.email}`);

    const result = await pool.query(
      `SELECT default_workbook_id, default_view_content_url
       FROM user_preferences
       WHERE user_id = $1`,
      [user.id]
    );

    if (result.rows.length === 0 || !result.rows[0].default_view_content_url) {
      return res.json(null);
    }

    console.log(`✅ Default: workbook ${result.rows[0].default_workbook_id}, view ${result.rows[0].default_view_content_url}`);
    res.json({
      workbookId: result.rows[0].default_workbook_id,
      viewContentUrl: result.rows[0].default_view_content_url,
    });
  } catch (error: any) {
    console.error('❌ Error fetching default dashboard:', error);
    res.status(500).json({ error: error.message });
  }
});

// Set default dashboard (by workbook ID and view content URL)
router.post('/dashboard/default', async (req: Request, res: Response) => {
  try {
    const user = req.user as SessionUser;
    const { workbookId, viewContentUrl } = req.body;

    if (!workbookId || !viewContentUrl) {
      return res.status(400).json({ error: 'workbookId and viewContentUrl are required' });
    }

    console.log(`💾 Setting default: workbook ${workbookId}, view ${viewContentUrl} for user: ${user.email}`);

    // Upsert user preferences
    await pool.query(
      `INSERT INTO user_preferences (user_id, default_workbook_id, default_view_content_url, updated_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (user_id)
       DO UPDATE SET default_workbook_id = $2, default_view_content_url = $3, updated_at = NOW()`,
      [user.id, workbookId, viewContentUrl]
    );

    console.log('✅ Default dashboard set');
    res.json({ message: 'Default dashboard set successfully' });
  } catch (error: any) {
    console.error('❌ Error setting default dashboard:', error);
    res.status(500).json({ error: error.message });
  }
});

// Clear default dashboard
router.delete('/dashboard/default', async (req: Request, res: Response) => {
  try {
    const user = req.user as SessionUser;

    console.log(`🗑️ Clearing default dashboard for user: ${user.email}`);

    await pool.query(
      `UPDATE user_preferences
       SET default_workbook_id = NULL, default_view_content_url = NULL, updated_at = NOW()
       WHERE user_id = $1`,
      [user.id]
    );

    console.log('✅ Default dashboard cleared');
    res.json({ message: 'Default dashboard cleared' });
  } catch (error: any) {
    console.error('❌ Error clearing default dashboard:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get all favorite dashboards for user
router.get('/favorites', async (req: Request, res: Response) => {
  try {
    const user = req.user as SessionUser;

    console.log(`⭐ Fetching favorites for user: ${user.email}`);

    const result = await pool.query(
      `SELECT id, site_name, pod_name, workbook_id, view_content_url, view_name, workbook_name, created_at
       FROM favorite_dashboards
       WHERE user_id = $1
       ORDER BY created_at DESC`,
      [user.id]
    );

    console.log(`✅ Returning ${result.rows.length} favorites`);
    res.json(result.rows);
  } catch (error: any) {
    console.error('❌ Error fetching favorites:', error);
    res.status(500).json({ error: error.message });
  }
});

// Add a favorite dashboard
router.post('/favorites', async (req: Request, res: Response) => {
  try {
    const user = req.user as SessionUser;
    const { siteName, podName, workbookId, viewContentUrl, viewName, workbookName } = req.body;

    if (!siteName || !podName || !workbookId || !viewContentUrl) {
      return res.status(400).json({ error: 'siteName, podName, workbookId, and viewContentUrl are required' });
    }

    console.log(`⭐ Adding favorite for user ${user.email}: ${workbookName}/${viewName}`);

    const result = await pool.query(
      `INSERT INTO favorite_dashboards (user_id, site_name, pod_name, workbook_id, view_content_url, view_name, workbook_name)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (user_id, site_name, workbook_id, view_content_url) DO NOTHING
       RETURNING id`,
      [user.id, siteName, podName, workbookId, viewContentUrl, viewName, workbookName]
    );

    if (result.rows.length === 0) {
      console.log('ℹ️ Favorite already exists');
      return res.json({ message: 'Favorite already exists', alreadyExists: true });
    }

    console.log('✅ Favorite added');
    res.json({ message: 'Favorite added successfully', id: result.rows[0].id });
  } catch (error: any) {
    console.error('❌ Error adding favorite:', error);
    res.status(500).json({ error: error.message });
  }
});

// Remove a favorite dashboard
router.delete('/favorites/:id', async (req: Request, res: Response) => {
  try {
    const user = req.user as SessionUser;
    const { id } = req.params;

    console.log(`🗑️ Removing favorite ${id} for user: ${user.email}`);

    const result = await pool.query(
      `DELETE FROM favorite_dashboards
       WHERE id = $1 AND user_id = $2
       RETURNING id`,
      [id, user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Favorite not found' });
    }

    console.log('✅ Favorite removed');
    res.json({ message: 'Favorite removed successfully' });
  } catch (error: any) {
    console.error('❌ Error removing favorite:', error);
    res.status(500).json({ error: error.message });
  }
});

// Check if a dashboard is favorited
router.get('/favorites/check', async (req: Request, res: Response) => {
  try {
    const user = req.user as SessionUser;
    const { siteName, workbookId, viewContentUrl } = req.query;

    if (!siteName || !workbookId || !viewContentUrl) {
      return res.status(400).json({ error: 'siteName, workbookId, and viewContentUrl are required' });
    }

    const result = await pool.query(
      `SELECT id FROM favorite_dashboards
       WHERE user_id = $1 AND site_name = $2 AND workbook_id = $3 AND view_content_url = $4`,
      [user.id, siteName, workbookId, viewContentUrl]
    );

    res.json({
      isFavorite: result.rows.length > 0,
      favoriteId: result.rows.length > 0 ? result.rows[0].id : null,
    });
  } catch (error: any) {
    console.error('❌ Error checking favorite:', error);
    res.status(500).json({ error: error.message });
  }
});

export default router;
