import { Request, Response, NextFunction } from 'express';
import { TableauRestService } from '../services/tableau-rest.service';
import { TableauUATRestService } from '../services/tableau-uat-rest.service';

/**
 * Middleware to verify user exists in Tableau after SAML authentication
 * Redirects to access denied page if user doesn't have Tableau license
 */
export async function verifyTableauAccess(req: Request, res: Response, next: NextFunction) {
  try {
    // Skip for admin password login (id = 0)
    if (req.user && (req.user as any).id === 0) {
      return next();
    }

    // Skip if already verified (check session or database)
    if (req.user && (req.user as any).id) {
      const userId = (req.user as any).id;
      const email = (req.user as any).email;

      // Check if user is verified in Tableau
      const tableauUser = await TableauRestService.verifyUser(email);

      if (!tableauUser) {
        // User doesn't exist in Tableau - redirect to access denied
        return res.redirect('/access-denied');
      }

      // Store Tableau user info for this session
      await TableauRestService.storeTableauUserInfo(userId, email);
    }

    next();
  } catch (error) {
    console.error('Tableau verification error:', error);
    // Don't block on errors - let them through but log the issue
    next();
  }
}

/**
 * Middleware to ensure user has Tableau access for protected routes
 * Returns 403 if user doesn't have Tableau license
 */
export async function requireTableauAccess(req: Request, res: Response, next: NextFunction) {
  try {
    // Skip for admin password login (id = 0)
    if (req.user && (req.user as any).id === 0) {
      return next();
    }

    if (!req.user) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    const email = (req.user as any).email;

    // Verify user exists in Tableau
    const tableauUser = await TableauRestService.verifyUser(email);

    if (!tableauUser) {
      return res.status(403).json({
        error: 'Tableau access denied',
        message: 'You do not have a Tableau license or account',
      });
    }

    // Store verified user info in request for later use
    (req as any).tableauUser = tableauUser;

    next();
  } catch (error) {
    console.error('Tableau access check failed:', error);
    res.status(500).json({ error: 'Failed to verify Tableau access' });
  }
}

/**
 * NEW: UAT-based middleware to check Tableau license
 * Uses Tableau Cloud Manager API with Unified Access Token
 */
export async function requireTableauLicense(req: Request, res: Response, next: NextFunction) {
  if (!req.isAuthenticated()) {
    console.log('⚠️ User not authenticated');
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const user = req.user as any;

  // Skip for admin password login (id = 0)
  if (user.id === 0) {
    return next();
  }

  try {
    console.log(`🔍 Checking Tableau license for user: ${user.email}`);

    // Sync user license status from Tableau Cloud via UAT
    await TableauUATRestService.syncUserLicense(user.id, user.email);

    // Check if user has license
    const hasLicense = await TableauUATRestService.hasLicense(user.id);

    if (!hasLicense) {
      console.log(`❌ User ${user.email} does not have Tableau license`);
      return res.status(403).json({
        error: 'Tableau license required',
        message:
          'You must have a Tableau Cloud license to access dashboards. Please contact your administrator.',
      });
    }

    console.log(`✅ User ${user.email} has Tableau license`);
    next();
  } catch (error: any) {
    console.error('❌ Tableau license check failed:', error);
    res.status(500).json({ error: 'Failed to verify Tableau access' });
  }
}
