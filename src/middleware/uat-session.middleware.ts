import { Request, Response, NextFunction } from 'express';
import { UATAuthService } from '../services/uat-auth.service';
import { TableauRestService } from '../services/tableau-rest.service';

// Idle timeout: 30 minutes in milliseconds
const IDLE_TIMEOUT = 30 * 60 * 1000;

// Token refresh buffer: refresh 5 minutes before expiry
const REFRESH_BUFFER = 5 * 60 * 1000;

/**
 * Middleware to manage UAT session timeouts and auto-refresh
 */
export async function uatSessionManager(req: Request, res: Response, next: NextFunction) {
  // Only apply to authenticated users
  if (!req.isAuthenticated() || !req.user) {
    return next();
  }

  const user = req.user as any;
  const userEmail = user.email;
  const now = Date.now();

  // Initialize lastActivity if not set
  if (!req.session.lastActivity) {
    req.session.lastActivity = now;
  }

  // Check for idle timeout (30 minutes of inactivity)
  const timeSinceLastActivity = now - (req.session.lastActivity || 0);

  if (timeSinceLastActivity > IDLE_TIMEOUT) {
    console.log('⏰ Session idle timeout detected, refreshing UAT tokens...');
    console.log(`   User: ${userEmail}`);
    console.log(`   Idle time: ${Math.round(timeSinceLastActivity / 60000)} minutes`);

    try {
      // Refresh TCM session
      if (req.session.tcmSessionToken) {
        console.log('🔄 Refreshing TCM session...');
        const tcmSession = await UATAuthService.signInWithUAT(userEmail);
        req.session.tcmSessionToken = tcmSession.sessionToken;
        req.session.tcmTenantId = tcmSession.tenantId;
        req.session.tcmExpiresAt = tcmSession.expiresAt;
        console.log('✅ TCM session refreshed');
      }

      // Refresh Tableau sessions
      if (req.session.tableauSessions && Object.keys(req.session.tableauSessions).length > 0) {
        console.log('🔄 Refreshing Tableau sessions...');
        const tableauSessions = await TableauRestService.signInAll(userEmail);
        req.session.tableauSessions = {};
        tableauSessions.forEach((session, siteName) => {
          req.session.tableauSessions![siteName] = {
            token: session.token,
            siteId: session.siteId,
            userId: session.userId,
            expiresAt: session.expiresAt
          };
        });
        console.log(`✅ Refreshed ${tableauSessions.size} Tableau site session(s)`);
      }
    } catch (error: any) {
      console.error('⚠️  Failed to refresh UAT sessions:', error.message);
      // Continue anyway - let the API calls fail naturally if tokens are invalid
    }
  }

  // Check if tokens are about to expire and refresh preemptively
  try {
    // Check TCM token expiry
    if (req.session.tcmExpiresAt) {
      const tcmExpiry = new Date(req.session.tcmExpiresAt).getTime();
      if (now > tcmExpiry - REFRESH_BUFFER) {
        console.log('⏰ TCM token expiring soon, refreshing...');
        const tcmSession = await UATAuthService.signInWithUAT(userEmail);
        req.session.tcmSessionToken = tcmSession.sessionToken;
        req.session.tcmTenantId = tcmSession.tenantId;
        req.session.tcmExpiresAt = tcmSession.expiresAt;
        console.log('✅ TCM token refreshed preemptively');
      }
    }

    // Check Tableau token expiries
    if (req.session.tableauSessions) {
      const sitesNeedingRefresh: string[] = [];

      for (const [siteName, session] of Object.entries(req.session.tableauSessions)) {
        if (session.expiresAt && now > session.expiresAt - REFRESH_BUFFER) {
          sitesNeedingRefresh.push(siteName);
        }
      }

      if (sitesNeedingRefresh.length > 0) {
        console.log(`⏰ ${sitesNeedingRefresh.length} Tableau token(s) expiring soon, refreshing...`);
        const tableauSessions = await TableauRestService.signInAll(userEmail);
        req.session.tableauSessions = {};
        tableauSessions.forEach((session, siteName) => {
          req.session.tableauSessions![siteName] = {
            token: session.token,
            siteId: session.siteId,
            userId: session.userId,
            expiresAt: session.expiresAt
          };
        });
        console.log('✅ Tableau tokens refreshed preemptively');
      }
    }
  } catch (error: any) {
    console.error('⚠️  Failed to preemptively refresh tokens:', error.message);
  }

  // Update last activity timestamp
  req.session.lastActivity = now;

  next();
}

/**
 * Middleware to inject UAT authentication headers into proxied API requests
 */
export function injectUATHeaders(req: Request, res: Response, next: NextFunction) {
  // Only apply to authenticated users
  if (!req.isAuthenticated()) {
    return next();
  }

  // Inject TCM session token if available
  if (req.session.tcmSessionToken) {
    req.headers['x-tableau-session-token'] = req.session.tcmSessionToken;
  }

  // For Tableau REST API requests, inject the appropriate site token
  // The calling code will need to specify which site it's accessing
  // by setting req.tableauSiteName before calling the API

  next();
}

/**
 * Helper function to get Tableau token for a specific site from session
 */
export function getTableauTokenForSite(req: Request, siteName: string): string | null {
  if (!req.session.tableauSessions || !req.session.tableauSessions[siteName]) {
    return null;
  }
  return req.session.tableauSessions[siteName].token;
}
