import axios from 'axios';
import type {
  User,
  TableauWorkbook,
  TableauView,
  SAMLConfig,
  TableauConfig,
  UserPreference,
} from '../types';

const api = axios.create({
  baseURL: '/',
  withCredentials: true,
});

// Auth API
export const authAPI = {
  getCurrentUser: () => api.get<{ user: User }>('/auth/me'),
  adminLogin: (password: string) => api.post('/auth/admin-login', { password }),
  login: () => {
    window.location.href = '/auth/login';
  },
  logout: () => {
    window.location.href = '/auth/logout';
  },
};

// User API
export const userAPI = {
  // Get available sites from UAT configuration
  getSites: () =>
    api.get<Array<{ siteName: string; podName: string }>>('/api/user/sites'),
  // Get user's workbooks from Tableau for a specific site
  getWorkbooks: (siteName: string) =>
    api.get<TableauWorkbook[]>('/api/user/dashboards', { params: { siteName } }),
  // Get default dashboard preference
  getDefaultDashboard: () => api.get<UserPreference | null>('/api/user/dashboard/default'),
  // Set default dashboard by workbookId and viewContentUrl
  setDefaultDashboard: (workbookId: string, viewContentUrl: string) =>
    api.post('/api/user/dashboard/default', { workbookId, viewContentUrl }),
  // Clear default dashboard
  clearDefaultDashboard: () => api.delete('/api/user/dashboard/default'),
  // Favorites
  getFavorites: () => api.get<Array<import('../types').FavoriteDashboard>>('/api/user/favorites'),
  addFavorite: (data: {
    siteName: string;
    podName: string;
    workbookId: string;
    viewContentUrl: string;
    viewName?: string;
    workbookName?: string;
  }) => api.post('/api/user/favorites', data),
  removeFavorite: (id: number) => api.delete(`/api/user/favorites/${id}`),
  checkFavorite: (siteName: string, workbookId: string, viewContentUrl: string) =>
    api.get<{ isFavorite: boolean; favoriteId: number | null }>('/api/user/favorites/check', {
      params: { siteName, workbookId, viewContentUrl },
    }),
};

// Admin API
export const adminAPI = {
  // SAML
  getSAMLConfig: () => api.get<SAMLConfig>('/api/admin/saml-config'),
  updateSAMLConfig: (data: SAMLConfig) => api.put('/api/admin/saml-config', data),
  testSAMLConfig: (data: SAMLConfig) =>
    api.post<{ valid: boolean; message: string }>('/api/admin/saml-config/test', data),

  // Tableau
  getTableauConfig: () => api.get<TableauConfig>('/api/admin/tableau-config'),
  updateTableauConfig: (data: TableauConfig) => api.put('/api/admin/tableau-config', data),
  testTableauConfig: (data: TableauConfig) =>
    api.post<{ success: boolean; message: string }>('/api/admin/tableau-config/test', data),

  // Users
  getUsers: () => api.get('/api/admin/users', { params: { _: Date.now() } }),
  createUser: (data: { email: string; uat_config_id?: number; is_admin: boolean }) =>
    api.post('/api/admin/users', data),
  grantAdmin: (userId: number) => api.post(`/api/admin/users/${userId}/grant-admin`),
  revokeAdmin: (userId: number) => api.delete(`/api/admin/users/${userId}/revoke-admin`),
  deleteUser: (userId: number) => api.delete(`/api/admin/users/${userId}`),

  // User UAT Configuration Assignment
  assignUATConfig: (userId: number, uatConfigId: number) =>
    api.post(`/api/admin/users/${userId}/uat-config`, { uatConfigId }),
  removeUATConfig: (userId: number) => api.delete(`/api/admin/users/${userId}/uat-config`),
  getConfigUsers: (configId: number) => api.get(`/api/admin/uat-configs/${configId}/users`),
  bulkAssignUATConfig: (configId: number, userIds: number[]) =>
    api.post(`/api/admin/uat-configs/${configId}/assign-users`, { userIds }),

  // Password
  changePassword: (oldPassword: string, newPassword: string) =>
    api.post<{ message: string }>('/api/admin/change-password', { oldPassword, newPassword }),
};

// Tableau API
export const tableauAPI = {
  getToken: (params?: { purpose?: 'rest' | 'embedding'; siteName?: string }) =>
    api.get<{ token: string }>('/api/tableau/token', { params }),
  getServerUrl: () => api.get<{ server_url: string }>('/api/tableau/server-url'),
  // Get user's workbooks from Tableau for a specific site
  getMyWorkbooks: (siteName: string) =>
    api.get<{ workbooks: TableauWorkbook[] }>('/api/tableau/my-workbooks', {
      params: { siteName },
    }),
  // Get views within a workbook for a specific site
  getWorkbookViews: (workbookId: string, siteName: string) =>
    api.get<{ views: TableauView[] }>(`/api/tableau/workbook/${workbookId}/views`, {
      params: { siteName },
    }),
  // Get preview image for a view
  getViewPreviewImage: (workbookId: string, viewId: string, siteName: string) =>
    api.get<{ previewImage: string }>(`/api/tableau/workbook/${workbookId}/views/${viewId}/previewImage`, {
      params: { siteName },
    }),
};

// Pulse API
export const pulseAPI = {
  // Get pulse metric definitions for a site
  getDefinitions: (siteName: string) =>
    api.get<{ definitions: Array<any> }>('/api/pulse/definitions', {
      params: { siteName },
    }),
  // Get metrics for a specific definition
  getMetrics: (siteName: string, definitionId: string, pageSize?: number, pageToken?: string) =>
    api.get<{
      metrics: Array<any>;
      next_page_token?: string;
      total_available?: number;
      offset?: number;
    }>(`/api/pulse/definitions/${definitionId}/metrics`, {
      params: {
        siteName,
        ...(pageSize && { pageSize }),
        ...(pageToken && { pageToken }),
      },
    }),
  // Get user's favorite pulse metrics
  getFavorites: () => api.get<Array<import('../types').FavoritePulseMetric>>('/api/pulse/favorites'),
  // Add pulse metric to favorites (creates subscription via Tableau API)
  addFavorite: (data: {
    siteName: string;
    metricId: string;
  }) => api.post('/api/pulse/favorites', data),
  // Remove pulse metric from favorites (deletes subscription via Tableau API)
  removeFavorite: (subscriptionId: string, siteName: string) =>
    api.delete(`/api/pulse/favorites/${subscriptionId}`, {
      params: { siteName },
    }),
  // Check if metric is favorited
  checkFavorite: (siteName: string, metricId: string) =>
    api.get<{ isFavorite: boolean; favoriteId: number | null }>('/api/pulse/favorites/check', {
      params: { siteName, metricId },
    }),
  // Get subscriptions from Tableau Pulse API
  getSubscriptions: (siteName: string) =>
    api.get<{ subscriptions: Array<any> }>('/api/pulse/subscriptions', {
      params: { siteName },
    }),
  // Get subscriptions from ALL configured sites
  getAllSubscriptions: () =>
    api.get<{
      subscriptions: Array<any>;
      sites: Array<{ siteName: string; podName: string; count: number }>;
      totalCount: number;
    }>('/api/pulse/subscriptions/all'),
  // Get pulse insights for a metric
  getInsights: (data: {
    siteName: string;
    definitionId: string;
    metricId: string;
    definitionName: string;
    metricDescription?: string;
    definition?: any;
  }) => api.post('/api/pulse/insights', data),
};

// TCM API (UAT Configuration)
export const tcmAPI = {
  // Bootstrap
  bootstrap: (data: { patName: string; patSecret: string }) =>
    api.post('/api/tcm/bootstrap', data),
  getBootstrapStatus: () => api.get<{ bootstrapped: boolean }>('/api/tcm/bootstrap/status'),

  // Key Generation
  generateKeys: () =>
    api.post<{ publicKey: string; privateKey: string; keyId: string; warning: string }>(
      '/api/tcm/generate-keys'
    ),

  // Sites
  getSites: () =>
    api.get<{
      sites: Array<{
        id: string;
        name: string;
        contentUrl: string;
        displayName: string;
        podName?: string;
      }>;
    }>('/api/tcm/sites'),

  // UAT Configuration
  createUATConfig: (data: {
    configName: string;
    publicKey: string;
    privateKey: string;
    keyId: string;
    scopes: string[];
    siteNames?: string[];
  }) => api.post('/api/tcm/uat-config', data),
  getUATConfigStatus: () =>
    api.get<{
      configured: boolean;
      configName?: string;
      configId?: string;
      keyId?: string;
      scopes?: string[];
      tenantId?: string;
      siteName?: string;
      createdAt?: string;
    }>('/api/tcm/uat-config/status'),
  getAllUATConfigs: () =>
    api.get<{
      configs: Array<{
        id: number;
        config_name: string;
        uat_config_id: string;
        key_id: string;
        scopes: string[];
        tenant_id: string;
        site_name: string;
        pod_name: string;
        issuer_url: string;
        is_active: boolean;
        created_at: string;
      }>;
    }>('/api/tcm/uat-configs', { params: { _: Date.now() } }),
  deleteUATConfig: (id: number) => api.delete(`/api/tcm/uat-config/${id}`),
  setActiveUATConfig: (id: number) => api.post(`/api/tcm/uat-config/${id}/activate`),
  // Compare UAT configurations between TCM and Database
  compareUATConfigs: () =>
    api.get<{
      tcmConfigs: Array<any>;
      dbConfigs: Array<any>;
      dbOnlyConfigs: Array<any>;
      summary: {
        tcmCount: number;
        dbCount: number;
        inBoth: number;
        tcmOnly: number;
        dbOnly: number;
      };
    }>('/api/admin/uat-configs/compare'),
  // Get a single UAT configuration from TCM
  getTCMUATConfig: (configId: string) =>
    api.get<{ config: any }>(`/api/admin/uat-configs/tcm/${configId}`),
  // Delete UAT configuration from TCM only
  deleteTCMUATConfig: (configId: string) =>
    api.delete(`/api/admin/uat-configs/tcm/${configId}`),
  // Test UAT JWT with TCM REST API
  testTCMSignIn: (userEmail: string) =>
    api.post<{ success: boolean; data?: any; error?: any }>('/api/admin/uat-configs/test-tcm', {
      userEmail,
    }),
  // Test UAT JWT with Tableau REST API
  testTableauSignIn: (userEmail: string, siteName: string, podName: string) =>
    api.post<{ success: boolean; data?: any; error?: any }>(
      '/api/admin/uat-configs/test-tableau',
      {
        userEmail,
        siteName,
        podName,
      }
    ),
  // Test UAT JWT with Tableau Embedding API
  testEmbeddingSignIn: (userEmail: string, siteName: string, podName: string) =>
    api.post<{ success: boolean; data?: any; error?: any; status?: number; details?: any }>(
      '/api/admin/uat-configs/test-embedding',
      {
        userEmail,
        siteName,
        podName,
      }
    ),
  // Generate UAT JWT token
  generateJWT: (userEmail: string) =>
    api.post<{ success: boolean; jwt?: string; error?: any }>(
      '/api/admin/uat-configs/generate-jwt',
      {
        userEmail,
      }
    ),
};

export default api;
