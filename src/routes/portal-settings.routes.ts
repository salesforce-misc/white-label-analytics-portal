import { Router, Request, Response } from 'express';
import { requireAdmin } from '../middleware/auth';
import { PortalSettingsService } from '../services/portal-settings.service';

const router = Router();

/**
 * Public Routes (no authentication required)
 * These allow the frontend to display portal branding for all users
 */

// Get portal settings (public)
router.get('/public', async (req: Request, res: Response) => {
  try {
    const settings = await PortalSettingsService.getSettings();

    if (!settings) {
      console.warn('⚠️ Portal settings not found, returning defaults');
      return res.json({
        portal_title: 'Analytics Portal',
        logo_type: 'none',
        logo_data: null,
        footer_text: '© 2024 Analytics Portal. All rights reserved.',
      });
    }

    // Return only public fields (exclude audit fields)
    res.json({
      portal_title: settings.portal_title,
      logo_type: settings.logo_type,
      logo_data: settings.logo_data,
      footer_text: settings.footer_text,
    });
  } catch (error: any) {
    console.error('❌ Error fetching public portal settings:', error);
    // ALWAYS return defaults on error to avoid breaking the UI
    // This ensures the portal remains functional even if the database is unavailable
    res.json({
      portal_title: 'Analytics Portal',
      logo_type: 'none',
      logo_data: null,
      footer_text: '© 2024 Analytics Portal. All rights reserved.',
    });
  }
});

/**
 * Admin Routes (authentication required)
 * These allow admins to manage portal branding
 */

// Get portal settings (admin - includes audit fields)
router.get('/', requireAdmin, async (req: Request, res: Response) => {
  try {
    const settings = await PortalSettingsService.getSettings();

    if (!settings) {
      return res.status(404).json({ error: 'Portal settings not found' });
    }

    res.json(settings);
  } catch (error: any) {
    console.error('Error fetching portal settings:', error);
    res.status(500).json({ error: error.message });
  }
});

// Update portal settings
router.put('/', requireAdmin, async (req: Request, res: Response) => {
  try {
    const { portal_title, logo_type, logo_data, footer_text } = req.body;

    // Validate required fields
    if (portal_title !== undefined && typeof portal_title !== 'string') {
      return res.status(400).json({ error: 'portal_title must be a string' });
    }

    if (logo_type !== undefined && !['none', 'base64', 'url'].includes(logo_type)) {
      return res.status(400).json({
        error: 'logo_type must be one of: none, base64, url'
      });
    }

    // Validate logo data if provided
    if (logo_type && logo_type !== 'none') {
      const validation = PortalSettingsService.validateLogo(logo_type, logo_data);
      if (!validation.valid) {
        return res.status(400).json({ error: validation.error });
      }
    }

    // Get user ID from session for audit trail
    const userId = (req as any).user?.id;

    // Update settings
    const updatedSettings = await PortalSettingsService.updateSettings(
      {
        portal_title,
        logo_type,
        logo_data: logo_type === 'none' ? null : logo_data,
        footer_text,
        updated_by: userId,
      },
      userId
    );

    res.json({
      message: 'Portal settings updated successfully',
      settings: updatedSettings,
    });
  } catch (error: any) {
    console.error('Error updating portal settings:', error);
    res.status(500).json({ error: error.message });
  }
});

// Reset portal settings to defaults
router.post('/reset', requireAdmin, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;
    const defaultSettings = await PortalSettingsService.resetToDefaults(userId);

    res.json({
      message: 'Portal settings reset to defaults',
      settings: defaultSettings,
    });
  } catch (error: any) {
    console.error('Error resetting portal settings:', error);
    res.status(500).json({ error: error.message });
  }
});

// Validate logo (utility endpoint for frontend)
router.post('/validate-logo', requireAdmin, async (req: Request, res: Response) => {
  try {
    const { logo_type, logo_data } = req.body;

    if (!logo_type) {
      return res.status(400).json({ error: 'logo_type is required' });
    }

    const validation = PortalSettingsService.validateLogo(logo_type, logo_data);

    if (validation.valid) {
      res.json({ valid: true, message: 'Logo is valid' });
    } else {
      res.status(400).json({ valid: false, error: validation.error });
    }
  } catch (error: any) {
    console.error('Error validating logo:', error);
    res.status(500).json({ error: error.message });
  }
});

export default router;
