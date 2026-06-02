// User types
export interface User {
  id: number;
  email: string;
  role: string;
  created_at: Date;
  last_login: Date | null;
  is_admin?: boolean;
}

// SAML Configuration
export interface SAMLConfig {
  id: number;
  entry_point: string;
  issuer: string;
  cert: string;
  callback_url: string;
  logout_url: string;
  updated_at: Date;
}

// Tableau Configuration
export interface TableauConfig {
  id: number;
  client_id: string;
  secret_id: string;
  secret_key: string;
  server_url: string;
  updated_at: Date;
}

// Dashboard
export interface Dashboard {
  id: number;
  display_name: string;
  tableau_url: string;
  description: string | null;
  thumbnail_url: string | null;
  created_at: Date;
}

// Permission
export interface Permission {
  id: number;
  role: string;
  dashboard_id: number;
}

// User Preference
export interface UserPreference {
  user_id: number;
  default_dashboard_id: number | null;
  updated_at: Date;
}

// Admin User
export interface AdminUser {
  user_id: number;
  granted_at: Date;
}

// Session user (extends Express.User)
export interface SessionUser extends Express.User {
  id: number;
  email: string;
  role: string;
  is_admin: boolean;
}

// SAML Profile from passport-saml
export interface SAMLProfile {
  email?: string;
  role?: string;
  [key: string]: any;
}

// Extend Express Session with UAT tokens
declare module 'express-session' {
  interface SessionData {
    // TCM (Tableau Cloud Manager) session
    tcmSessionToken?: string;
    tcmTenantId?: string;
    tcmExpiresAt?: string;

    // Tableau REST API sessions (one per site)
    tableauSessions?: {
      [siteName: string]: {
        token: string;
        siteId: string;
        userId: string;
        expiresAt: number;
      };
    };

    // Idle session management
    lastActivity?: number;
  }
}
