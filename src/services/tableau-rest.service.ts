import axios from 'axios';
import pool from '../config/database';
import { UATJWTService } from './uat-jwt.service';
import { UATConfigService } from './uat-config.service';

interface TableauRestSession {
  token: string;
  siteId: string;
  userId: string;
  expiresAt: number;
}

interface TableauWorkbook {
  id: string;
  name: string;
  contentUrl: string;
  description?: string;
  projectName?: string;
  projectId?: string;
  createdAt?: string;
  updatedAt?: string;
  size?: number;
  webpageUrl?: string;
}

interface TableauView {
  id: string;
  name: string;
  contentUrl: string;
  workbookId: string;
  viewUrlName?: string;
  createdAt?: string;
  updatedAt?: string;
  tags?: string[];
}

export class TableauRestService {
  private static sessions: Map<string, TableauRestSession> = new Map();
  private static readonly API_VERSION = '3.27';

  // Get pod name for a specific site (uses per-user UAT config if userId provided)
  private static async getPodNameForSite(siteName: string, userId?: number): Promise<string | null> {
    try {
      // Get user-specific or active UAT config
      const config = userId
        ? await UATConfigService.getConfigForUser(userId)
        : await UATConfigService.getActiveConfig();

      if (!config) {
        console.log('⚠️  No UAT configuration found');
        return null;
      }

      const siteNames = config.site_name ? config.site_name.split(',') : [];
      const podNames = config.pod_name ? config.pod_name.split(',') : [];

      // Find the index of the site
      const siteIndex = siteNames.findIndex((s: string) => s.trim() === siteName.trim());

      if (siteIndex === -1) {
        console.log(`⚠️  Site ${siteName} not found in UAT configuration`);
        return null;
      }

      const podName = podNames[siteIndex]?.trim() || null;
      console.log(`✅ Found pod name for site ${siteName}: ${podName}${userId ? ` (user ${userId})` : ' (active config)'}`);
      return podName;
    } catch (error: any) {
      console.error('❌ Failed to get pod name:', error.message);
      return null;
    }
  }

  // Get all available sites from UAT configuration (per-user or active)
  static async getAvailableSites(userId?: number): Promise<Array<{ siteName: string; podName: string }>> {
    try {
      let config;

      if (userId) {
        // Get user-specific config (or fall back to active)
        const { UATConfigService } = require('./uat-config.service');
        config = await UATConfigService.getConfigForUser(userId);
      } else {
        // Get active config (backward compatibility)
        const result = await pool.query(
          `SELECT site_name, pod_name FROM uat_config WHERE is_active = true LIMIT 1`
        );
        config = result.rows.length > 0 ? result.rows[0] : null;
      }

      if (!config) {
        return [];
      }

      const siteNames = config.site_name ? config.site_name.split(',') : [];
      const podNames = config.pod_name ? config.pod_name.split(',') : [];

      const sites = siteNames.map((siteName: string, index: number) => ({
        siteName: siteName.trim(),
        podName: podNames[index]?.trim() || '',
      }));

      console.log(`✅ Found ${sites.length} sites in UAT configuration${userId ? ` for user ${userId}` : ''}`);
      return sites;
    } catch (error: any) {
      console.error('❌ Failed to get available sites:', error.message);
      return [];
    }
  }

  // Construct base URL for a site
  private static getBaseUrl(podName: string): string {
    return `https://${podName}.online.tableau.com/api/${this.API_VERSION}`;
  }

  // Sign in to Tableau REST API using UAT JWT (uses per-user UAT config if userId provided)
  private static async signInWithUAT(email: string, siteName: string, userId?: number): Promise<TableauRestSession> {
    const podName = await this.getPodNameForSite(siteName, userId);
    if (!podName) {
      throw new Error(`No pod name found for site: ${siteName}`);
    }

    try {
      console.log('🔑 Signing in to Tableau REST API...');
      console.log('   Email:', email);
      console.log('   Site:', siteName);
      console.log('   Pod:', podName);
      if (userId) {
        console.log('   User ID:', userId, '(using per-user UAT config)');
      }

      // Generate UAT JWT for Tableau REST API (uses portal user's email as username)
      const uatJWT = await UATJWTService.generateUATJWTForTableau(email, userId);

      const baseUrl = this.getBaseUrl(podName);
      const signInUrl = `${baseUrl}/auth/signin`;

      console.log('📡 POST', signInUrl);
      console.log('📡 Request Body:', JSON.stringify({
        credentials: {
          jwt: '<UAT JWT>',
          isUat: true,
          site: { contentUrl: siteName }
        }
      }, null, 2));

      // Sign in using UAT JWT
      const response = await axios.post(
        signInUrl,
        {
          credentials: {
            jwt: uatJWT,
            isUat: true,  // Required for UAT authentication
            site: {
              contentUrl: siteName,
            },
          },
        },
        {
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
          },
        }
      );

      const token = response.data.credentials.token;
      const siteId = response.data.credentials.site.id;
      const tableauUserId = response.data.credentials.user.id;
      const expiresAt = Date.now() + 4 * 60 * 60 * 1000; // 4 hours

      console.log('✅ Signed in to Tableau REST API');
      console.log('   Site ID:', siteId);
      console.log('   Tableau User ID:', tableauUserId);

      const session: TableauRestSession = {
        token,
        siteId,
        userId: tableauUserId,
        expiresAt,
      };

      // Cache session with site-specific key (including userId for per-user configs)
      const sessionKey = `${email}:${siteName}${userId ? `:${userId}` : ''}`;
      this.sessions.set(sessionKey, session);

      return session;
    } catch (error: any) {
      console.error('❌ Tableau REST API sign-in failed:', error.response?.data || error.message);

      if (error.response?.status === 401) {
        throw new Error('Tableau REST API authentication failed. Invalid UAT or permissions.');
      }

      throw new Error(
        `Tableau REST API sign-in failed: ${error.response?.data?.error?.summary || error.message}`
      );
    }
  }

  // Get or create session (uses per-user UAT config if userId provided)
  private static async getSession(email: string, siteName: string, userId?: number): Promise<TableauRestSession> {
    const sessionKey = `${email}:${siteName}${userId ? `:${userId}` : ''}`;
    const cachedSession = this.sessions.get(sessionKey);

    // Check if cached session is still valid (with 5-minute buffer)
    if (cachedSession && Date.now() < cachedSession.expiresAt - 300000) {
      console.log('✅ Using cached Tableau REST API session');
      return cachedSession;
    }

    // Renew session
    console.log('🔄 Renewing Tableau REST API session...');
    return await this.signInWithUAT(email, siteName, userId);
  }

  // Get workbooks for a user on a specific site (uses per-user UAT config if userId provided)
  static async getWorkbooksForSite(email: string, siteName: string, userId?: number): Promise<TableauWorkbook[]> {
    try {
      const session = await this.getSession(email, siteName, userId);
      const podName = await this.getPodNameForSite(siteName, userId);

      if (!podName) {
        throw new Error(`No pod name found for site: ${siteName}`);
      }

      const baseUrl = this.getBaseUrl(podName);
      const workbooksUrl = `${baseUrl}/sites/${session.siteId}/users/${session.userId}/workbooks?isOwner=false`;

      console.log('📡 Tableau REST API Request:');
      console.log('   Method: GET');
      console.log('   URL:', workbooksUrl);
      console.log('   Parameters: isOwner=false (return all workbooks user has read access to)');
      console.log('   Headers:', { 'X-Tableau-Auth': '***', 'Accept': 'application/json' });

      const response = await axios.get(workbooksUrl, {
        headers: {
          'X-Tableau-Auth': session.token,
          'Accept': 'application/json',
        },
      });

      console.log('📡 Tableau REST API Response:');
      console.log('   Status:', response.status, response.statusText);
      console.log('   Response Keys:', Object.keys(response.data));

      const workbooks = response.data.workbooks?.workbook || [];
      console.log(`✅ Found ${workbooks.length} workbooks for ${email} on site ${siteName}`);

      return workbooks.map((wb: any) => ({
        id: wb.id,
        name: wb.name || 'Untitled Workbook',
        contentUrl: wb.contentUrl || '',
        description: wb.description || '',
        projectName: wb.project?.name || 'Default',
        projectId: wb.project?.id || '',
        createdAt: wb.createdAt || '',
        updatedAt: wb.updatedAt || '',
        size: wb.size || 0,
        webpageUrl: wb.webpageUrl || '',
      }));
    } catch (error: any) {
      console.error('❌ Failed to fetch workbooks from Tableau REST API:', error.response?.data || error.message);

      if (error.response?.status === 401) {
        // Clear cached session and retry once
        const sessionKey = `${email}:${siteName}`;
        this.sessions.delete(sessionKey);
      }

      return [];
    }
  }

  // Get views within a workbook (uses per-user UAT config if userId provided)
  static async getWorkbookViews(email: string, siteName: string, workbookId: string, userId?: number): Promise<TableauView[]> {
    try {
      const session = await this.getSession(email, siteName, userId);
      const podName = await this.getPodNameForSite(siteName, userId);

      if (!podName) {
        throw new Error(`No pod name found for site: ${siteName}`);
      }

      const baseUrl = this.getBaseUrl(podName);
      const viewsUrl = `${baseUrl}/sites/${session.siteId}/workbooks/${workbookId}/views`;

      console.log('📡 GET', viewsUrl);

      const response = await axios.get(viewsUrl, {
        headers: {
          'X-Tableau-Auth': session.token,
          'Accept': 'application/json',
        },
      });

      const views = response.data.views?.view || [];
      console.log(`✅ Found ${views.length} views in workbook ${workbookId}`);

      return views.map((view: any) => ({
        id: view.id,
        name: view.name || 'Untitled View',
        contentUrl: view.contentUrl || '',
        workbookId: workbookId,
        viewUrlName: view.viewUrlName || '',
        createdAt: view.createdAt || '',
        updatedAt: view.updatedAt || '',
        tags: view.tags?.tag?.map((t: any) => t.label) || [],
      }));
    } catch (error: any) {
      console.error('❌ Failed to fetch views from Tableau REST API:', error.response?.data || error.message);
      return [];
    }
  }

  // Get preview image for a view (uses per-user UAT config if userId provided)
  static async getViewPreviewImage(
    email: string,
    siteName: string,
    workbookId: string,
    viewId: string,
    userId?: number
  ): Promise<string | null> {
    try {
      const session = await this.getSession(email, siteName, userId);
      const podName = await this.getPodNameForSite(siteName, userId);

      if (!podName) {
        throw new Error(`No pod name found for site: ${siteName}`);
      }

      const baseUrl = this.getBaseUrl(podName);
      const previewUrl = `${baseUrl}/sites/${session.siteId}/workbooks/${workbookId}/views/${viewId}/previewImage`;

      console.log('📡 GET preview image:', previewUrl);

      const response = await axios.get(previewUrl, {
        headers: {
          'X-Tableau-Auth': session.token,
        },
        responseType: 'arraybuffer',
      });

      // Convert image to base64 data URL
      const base64 = Buffer.from(response.data, 'binary').toString('base64');
      const contentType = response.headers['content-type'] || 'image/png';
      const dataUrl = `data:${contentType};base64,${base64}`;

      console.log(`✅ Retrieved preview image for view ${viewId}`);
      return dataUrl;
    } catch (error: any) {
      console.error(`❌ Failed to fetch preview image for view ${viewId}:`, error.message);
      return null;
    }
  }

  // Sign out from Tableau REST API
  static async signOut(email: string, siteName: string): Promise<void> {
    const sessionKey = `${email}:${siteName}`;
    const session = this.sessions.get(sessionKey);

    if (!session) {
      console.log('⚠️  No active Tableau REST API session to sign out from');
      return;
    }

    try {
      const podName = await this.getPodNameForSite(siteName);
      if (!podName) {
        console.log('⚠️  No pod name found, clearing cached session only');
        this.sessions.delete(sessionKey);
        return;
      }

      const baseUrl = this.getBaseUrl(podName);
      const signOutUrl = `${baseUrl}/auth/signout`;

      console.log('📡 POST', signOutUrl);

      await axios.post(
        signOutUrl,
        {},
        {
          headers: {
            'X-Tableau-Auth': session.token,
          },
        }
      );

      console.log('✅ Signed out from Tableau REST API');
    } catch (error: any) {
      console.error('❌ Sign out failed:', error.response?.data || error.message);
    } finally {
      // Always clear cached session
      this.sessions.delete(sessionKey);
    }
  }

  // Sign in to all configured sites for a user
  static async signInAll(email: string): Promise<Map<string, TableauRestSession>> {
    const sites = await this.getAvailableSites();
    const sessions = new Map<string, TableauRestSession>();

    console.log(`🔑 Signing in to ${sites.length} Tableau sites...`);

    for (const site of sites) {
      try {
        const session = await this.signInWithUAT(email, site.siteName);
        sessions.set(site.siteName, session);
        console.log(`✅ Signed in to ${site.siteName}`);
      } catch (error: any) {
        console.error(`❌ Failed to sign in to ${site.siteName}:`, error.message);
      }
    }

    console.log(`✅ Completed sign-in to ${sessions.size}/${sites.length} sites`);
    return sessions;
  }

  // Sign out from all sites for a user
  static async signOutAll(email: string): Promise<void> {
    const sites = await this.getAvailableSites();

    console.log(`📤 Signing out from ${sites.length} Tableau sites...`);

    for (const site of sites) {
      await this.signOut(email, site.siteName);
    }
  }

  // Clear all cached sessions
  static clearAllSessions(): void {
    this.sessions.clear();
    console.log('🔄 Cleared all Tableau REST API sessions');
  }
}
