import axios from 'axios';
import pool from '../config/database';
import { UATAuthService } from './uat-auth.service';

interface TableauUser {
  id: string;
  name: string;
  email?: string;
  siteRole: string;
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

export class TableauUATRestService {
  private static TCM_BASE_URL = 'https://cloudmanager.tableau.com/api/v1';

  // Get admin email from environment or configuration
  private static getAdminEmail(): string {
    const adminEmail = process.env.TABLEAU_ADMIN_EMAIL;
    if (!adminEmail) {
      throw new Error('TABLEAU_ADMIN_EMAIL environment variable not set');
    }
    return adminEmail;
  }

  // Verify if user exists in Tableau Cloud
  static async verifyUser(email: string): Promise<TableauUser | null> {
    try {
      const adminEmail = this.getAdminEmail();
      const sessionToken = await UATAuthService.getSessionToken(adminEmail);
      const tenantId = await UATAuthService.getTenantId();

      if (!tenantId) {
        throw new Error('No tenant ID available. Please sign in with UAT first.');
      }

      console.log(`🔍 Verifying user in Tableau: ${email}`);
      const apiUrl = `${this.TCM_BASE_URL}/tenants/${tenantId}/users`;
      console.log(`📡 API Request: GET ${apiUrl}`);
      console.log(`📡 Query Params:`, { 'filter[email]': email });

      // Query TCM Users API
      const response = await axios.get(apiUrl, {
        headers: {
          'x-tableau-session-token': sessionToken,
        },
        params: {
          'filter[email]': email,
        },
      });

      console.log(`📡 API Response Status: ${response.status}`);
      console.log(`📡 API Response Data:`, JSON.stringify(response.data, null, 2));

      if (response.data.data && response.data.data.length > 0) {
        const user = response.data.data[0];
        console.log('✅ User found in Tableau:', user.attributes.name, 'ID:', user.id);

        return {
          id: user.id,
          name: user.attributes.name,
          email: user.attributes.email,
          siteRole: user.attributes.siteRole || 'Viewer',
        };
      }

      console.log('⚠️ User not found in Tableau:', email);
      console.log('⚠️ Response contained:', response.data.data?.length || 0, 'users');
      return null;
    } catch (error: any) {
      console.error('❌ User verification failed:', error.response?.data || error.message);
      console.error('❌ Full error:', JSON.stringify(error.response?.data, null, 2));

      if (error.response?.status === 401) {
        // Try to re-authenticate
        UATAuthService.clearSession();
        console.log('🔄 Session expired, will retry on next request');
      }

      return null;
    }
  }

  // Get user's accessible workbooks with full metadata
  static async getUserWorkbooks(userId: string): Promise<TableauWorkbook[]> {
    try {
      const adminEmail = this.getAdminEmail();
      const sessionToken = await UATAuthService.getSessionToken(adminEmail);
      const tenantId = await UATAuthService.getTenantId();

      if (!tenantId) {
        throw new Error('No tenant ID available');
      }

      console.log(`🔍 Fetching workbooks for user: ${userId}`);
      const apiUrl = `${this.TCM_BASE_URL}/tenants/${tenantId}/users/${userId}/workbooks`;
      console.log(`📡 API Request: GET ${apiUrl}`);

      // Query workbooks the user has access to
      const response = await axios.get(apiUrl, {
        headers: {
          'x-tableau-session-token': sessionToken,
        },
      });

      console.log(`📡 API Response Status: ${response.status}`);
      console.log(`📡 API Response Data:`, JSON.stringify(response.data, null, 2));

      const workbooks = response.data.data.map((wb: any) => ({
        id: wb.id,
        name: wb.attributes?.name || 'Untitled Workbook',
        contentUrl: wb.attributes?.contentUrl || '',
        description: wb.attributes?.description || '',
        projectName: wb.attributes?.project?.name || 'Default',
        projectId: wb.attributes?.project?.id || '',
        createdAt: wb.attributes?.createdAt || '',
        updatedAt: wb.attributes?.updatedAt || '',
        size: wb.attributes?.size || 0,
        webpageUrl: wb.attributes?.webpageUrl || '',
      }));

      console.log(`✅ Found ${workbooks.length} workbooks for user ${userId}`);
      return workbooks;
    } catch (error: any) {
      console.error('❌ Failed to fetch workbooks:', error.response?.data || error.message);
      console.error('❌ Full error:', JSON.stringify(error.response?.data, null, 2));
      console.error('❌ Error status:', error.response?.status);

      if (error.response?.status === 401) {
        UATAuthService.clearSession();
      }

      return [];
    }
  }

  // Get workbooks for authenticated user by email
  static async getMyWorkbooks(email: string): Promise<TableauWorkbook[]> {
    console.log(`🔍 Fetching workbooks for authenticated user: ${email}`);

    // First, get the Tableau user ID
    const tableauUser = await this.verifyUser(email);
    if (!tableauUser) {
      console.log('⚠️ User not found in Tableau, returning empty workbook list');
      return [];
    }

    // Fetch workbooks for this user
    return this.getUserWorkbooks(tableauUser.id);
  }

  // Get views within a workbook
  static async getWorkbookViews(workbookId: string): Promise<TableauView[]> {
    try {
      const adminEmail = this.getAdminEmail();
      const sessionToken = await UATAuthService.getSessionToken(adminEmail);
      const tenantId = await UATAuthService.getTenantId();

      if (!tenantId) {
        throw new Error('No tenant ID available');
      }

      console.log(`🔍 Fetching views for workbook: ${workbookId}`);

      // Query views within the workbook
      const response = await axios.get(
        `${this.TCM_BASE_URL}/tenants/${tenantId}/workbooks/${workbookId}/views`,
        {
          headers: {
            'x-tableau-session-token': sessionToken,
          },
        }
      );

      const views = response.data.data.map((view: any) => ({
        id: view.id,
        name: view.attributes?.name || 'Untitled View',
        contentUrl: view.attributes?.contentUrl || '',
        workbookId: workbookId,
        viewUrlName: view.attributes?.viewUrlName || '',
        createdAt: view.attributes?.createdAt || '',
        updatedAt: view.attributes?.updatedAt || '',
        tags: view.attributes?.tags || [],
      }));

      console.log(`✅ Found ${views.length} views in workbook ${workbookId}`);
      return views;
    } catch (error: any) {
      console.error('❌ Failed to fetch workbook views:', error.response?.data || error.message);

      if (error.response?.status === 401) {
        UATAuthService.clearSession();
      }

      return [];
    }
  }

  // Sync user license info
  static async syncUserLicense(portalUserId: number, email: string): Promise<void> {
    console.log(`🔄 Syncing license for user ${portalUserId} (${email})`);

    const tableauUser = await this.verifyUser(email);

    if (tableauUser) {
      await pool.query(
        `INSERT INTO tableau_user_licenses (user_id, tableau_user_id, email, site_role, has_license, last_synced_at)
         VALUES ($1, $2, $3, $4, true, NOW())
         ON CONFLICT (user_id) DO UPDATE
         SET tableau_user_id = $2, email = $3, site_role = $4, has_license = true, last_synced_at = NOW()`,
        [portalUserId, tableauUser.id, email, tableauUser.siteRole]
      );

      console.log('✅ User license synced - HAS LICENSE');
    } else {
      await pool.query(
        `INSERT INTO tableau_user_licenses (user_id, tableau_user_id, email, site_role, has_license, last_synced_at)
         VALUES ($1, '', $2, 'None', false, NOW())
         ON CONFLICT (user_id) DO UPDATE
         SET has_license = false, last_synced_at = NOW()`,
        [portalUserId, email]
      );

      console.log('⚠️ User license synced - NO LICENSE');
    }
  }

  // Get filtered dashboards based on Tableau permissions
  static async getAuthorizedDashboards(portalUserId: number, email: string): Promise<any[]> {
    console.log(`🔍 Getting authorized dashboards for user ${portalUserId} (${email})`);

    // Get user's Tableau workbooks
    const licenseInfo = await pool.query(
      `SELECT tableau_user_id, has_license FROM tableau_user_licenses WHERE user_id = $1`,
      [portalUserId]
    );

    if (licenseInfo.rows.length === 0 || !licenseInfo.rows[0].has_license) {
      console.log('⚠️ User not licensed');
      return []; // User not licensed
    }

    const tableauUserId = licenseInfo.rows[0].tableau_user_id;
    const workbooks = await this.getUserWorkbooks(tableauUserId);

    // Get registered dashboards from portal
    const dashboards = await pool.query(`SELECT * FROM dashboards`);

    // Extract content URLs from Tableau workbooks
    const accessibleContentUrls = new Set(
      workbooks.map((wb) => wb.contentUrl.toLowerCase())
    );

    // Filter dashboards based on Tableau permissions
    const authorizedDashboards = dashboards.rows.filter((dashboard) => {
      const contentUrl = this.extractContentUrl(dashboard.tableau_url);
      if (!contentUrl) return false;

      return accessibleContentUrls.has(contentUrl.toLowerCase());
    });

    console.log(`✅ User has access to ${authorizedDashboards.length} dashboards`);
    return authorizedDashboards;
  }

  // Extract content URL from full Tableau URL
  private static extractContentUrl(tableauUrl: string): string | null {
    // Example: https://10az.online.tableau.com/#/site/yoursite/views/WorkbookName/DashboardName
    const match = tableauUrl.match(/\/views\/([^?#]+)/);
    return match ? match[1] : null;
  }

  // Check if user has Tableau license
  static async hasLicense(portalUserId: number): Promise<boolean> {
    const result = await pool.query(
      `SELECT has_license FROM tableau_user_licenses WHERE user_id = $1`,
      [portalUserId]
    );

    return result.rows.length > 0 && result.rows[0].has_license;
  }
}
