export interface User {
  id: number;
  email: string;
  role: string;
  is_admin: boolean;
}

// Tableau Workbook from REST API
export interface TableauWorkbook {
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

// Tableau View (Dashboard) from REST API
export interface TableauView {
  id: string;
  name: string;
  contentUrl: string;
  workbookId: string;
  viewUrlName?: string;
  createdAt?: string;
  updatedAt?: string;
  tags?: string[];
}

// Legacy Dashboard interface (deprecated - kept for reference)
export interface Dashboard {
  id: number;
  display_name: string;
  tableau_url: string;
  description: string | null;
  thumbnail_url: string | null;
  created_at: string;
}

export interface SAMLConfig {
  id?: number;
  entry_point: string;
  issuer: string;
  cert: string;
  callback_url: string;
  logout_url: string;
}

export interface TableauConfig {
  id?: number;
  client_id: string;
  secret_id: string;
  secret_key: string;
  server_url: string;
}

// Legacy Permission interface (deprecated - kept for reference)
export interface Permission {
  id: number;
  role: string;
  dashboard_id: number;
  display_name?: string;
}

export interface UserPreference {
  workbookId: string;
  viewContentUrl: string;
}

export interface FavoriteDashboard {
  id: number;
  site_name: string;
  pod_name: string;
  workbook_id: string;
  view_content_url: string;
  view_name: string | null;
  workbook_name: string | null;
  created_at: string;
}

export interface FavoritePulseMetric {
  id: number;
  user_id: number;
  site_name: string;
  pod_name: string;
  metric_id: string;
  subscription_id: string;
  definition_id: string | null;
  metric_name: string | null;
  metric_description: string | null;
  specification: any;
  created_at: string;
}
