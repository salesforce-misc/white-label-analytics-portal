import pool from '../config/database';

/**
 * Run all database migrations
 * This is called on application startup to ensure database schema is up to date
 */
export async function runMigrations(): Promise<void> {
  console.log('Running database migrations...');

  const migrations = `
    CREATE TABLE IF NOT EXISTS saml_config (
      id SERIAL PRIMARY KEY,
      entry_point TEXT NOT NULL,
      issuer TEXT NOT NULL,
      cert TEXT NOT NULL,
      callback_url TEXT NOT NULL,
      logout_url TEXT,
      updated_at TIMESTAMP DEFAULT NOW()
    );

    -- Add logout_url column if it doesn't exist (for existing tables)
    ALTER TABLE saml_config ADD COLUMN IF NOT EXISTS logout_url TEXT;

    CREATE TABLE IF NOT EXISTS tableau_config (
      id SERIAL PRIMARY KEY,
      client_id TEXT NOT NULL,
      secret_id TEXT NOT NULL,
      secret_key TEXT NOT NULL,
      server_url TEXT NOT NULL,
      updated_at TIMESTAMP DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      role TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT NOW(),
      last_login TIMESTAMP
    );

    -- Drop old tables (dashboard and permission management replaced by Tableau REST API)
    DROP TABLE IF EXISTS permissions CASCADE;
    DROP TABLE IF EXISTS dashboards CASCADE;

    -- User preferences now store Tableau contentUrl instead of dashboard_id
    CREATE TABLE IF NOT EXISTS user_preferences (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      default_workbook_id TEXT,
      default_view_content_url TEXT,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    );

    -- Migrate old user_preferences if needed (remove old column if exists)
    ALTER TABLE user_preferences DROP COLUMN IF EXISTS default_dashboard_id CASCADE;
    ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS default_workbook_id TEXT;
    ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS default_view_content_url TEXT;

    CREATE TABLE IF NOT EXISTS tcm_bootstrap (
      id SERIAL PRIMARY KEY,
      pat_name TEXT NOT NULL,
      pat_secret_encrypted TEXT NOT NULL,
      session_token TEXT,
      session_expires_at TIMESTAMP,
      tenant_id TEXT,
      user_id TEXT,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    );

    -- Add tenant_id and user_id columns if they don't exist (for existing tables)
    ALTER TABLE tcm_bootstrap ADD COLUMN IF NOT EXISTS tenant_id TEXT;
    ALTER TABLE tcm_bootstrap ADD COLUMN IF NOT EXISTS user_id TEXT;

    CREATE TABLE IF NOT EXISTS uat_config (
      id SERIAL PRIMARY KEY,
      config_name TEXT NOT NULL,
      uat_config_id TEXT NOT NULL UNIQUE,
      public_key TEXT NOT NULL,
      private_key_encrypted TEXT NOT NULL,
      key_id TEXT NOT NULL,
      scopes TEXT[] NOT NULL,
      tenant_id TEXT,
      site_name TEXT,
      pod_name TEXT,
      issuer_url TEXT,
      tcm_username TEXT,
      connected_app_client_ids TEXT,
      connected_app_secret_ids TEXT,
      connected_app_secret_values TEXT,
      is_active BOOLEAN DEFAULT true,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    );

    -- Add new columns if they don't exist (for existing tables)
    ALTER TABLE uat_config ADD COLUMN IF NOT EXISTS site_name TEXT;
    ALTER TABLE uat_config ADD COLUMN IF NOT EXISTS pod_name TEXT;
    ALTER TABLE uat_config ADD COLUMN IF NOT EXISTS issuer_url TEXT;
    ALTER TABLE uat_config ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT false;
    ALTER TABLE uat_config ADD COLUMN IF NOT EXISTS tcm_username TEXT;
    ALTER TABLE uat_config ADD COLUMN IF NOT EXISTS connected_app_client_ids TEXT;
    ALTER TABLE uat_config ADD COLUMN IF NOT EXISTS connected_app_secret_ids TEXT;
    ALTER TABLE uat_config ADD COLUMN IF NOT EXISTS connected_app_secret_values TEXT;

    CREATE TABLE IF NOT EXISTS tableau_user_licenses (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      tableau_user_id TEXT,
      email TEXT NOT NULL,
      site_role TEXT,
      has_license BOOLEAN DEFAULT false,
      last_synced_at TIMESTAMP DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS admin_users (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      granted_at TIMESTAMP DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS admin_config (
      id SERIAL PRIMARY KEY,
      password_hash TEXT NOT NULL,
      updated_at TIMESTAMP DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS user_tableau_info (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      tableau_user_id TEXT NOT NULL,
      tableau_username TEXT NOT NULL,
      verified_at TIMESTAMP DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS session (
      sid VARCHAR NOT NULL COLLATE "default",
      sess JSON NOT NULL,
      expire TIMESTAMP(6) NOT NULL,
      PRIMARY KEY (sid)
    );

    CREATE INDEX IF NOT EXISTS IDX_session_expire ON session (expire);

    CREATE TABLE IF NOT EXISTS favorite_dashboards (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      site_name VARCHAR(255) NOT NULL,
      pod_name VARCHAR(255) NOT NULL,
      workbook_id VARCHAR(255) NOT NULL,
      view_content_url TEXT NOT NULL,
      view_name VARCHAR(255),
      workbook_name VARCHAR(255),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, site_name, workbook_id, view_content_url)
    );

    CREATE INDEX IF NOT EXISTS idx_favorite_dashboards_user_id ON favorite_dashboards(user_id);

    -- Favorite Pulse Metrics (for Tableau Pulse subscriptions)
    CREATE TABLE IF NOT EXISTS favorite_pulse_metrics (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      site_name VARCHAR(255) NOT NULL,
      pod_name VARCHAR(255) NOT NULL,
      metric_id VARCHAR(255) NOT NULL,
      subscription_id VARCHAR(255) NOT NULL,
      definition_id VARCHAR(255),
      metric_name VARCHAR(255),
      metric_description TEXT,
      specification JSONB,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, site_name, metric_id)
    );

    CREATE INDEX IF NOT EXISTS idx_favorite_pulse_metrics_user_id ON favorite_pulse_metrics(user_id);

    -- Add uat_config_id to user_preferences for per-user UAT assignment
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'user_preferences'
        AND column_name = 'uat_config_id'
      ) THEN
        ALTER TABLE user_preferences
        ADD COLUMN uat_config_id INTEGER REFERENCES uat_config(id) ON DELETE SET NULL;

        CREATE INDEX idx_user_preferences_uat_config ON user_preferences(uat_config_id);
      END IF;
    END $$;

    -- Portal Settings (singleton config table for portal branding)
    CREATE TABLE IF NOT EXISTS portal_settings (
      id SERIAL PRIMARY KEY,
      portal_title VARCHAR(255) NOT NULL DEFAULT 'Analytics Portal',
      logo_type VARCHAR(20) CHECK (logo_type IN ('none', 'base64', 'url')),
      logo_data TEXT,
      footer_text VARCHAR(255) DEFAULT '© 2024 Analytics Portal. All rights reserved.',
      updated_at TIMESTAMP DEFAULT NOW(),
      updated_by INTEGER NULL
    );

    -- Ensure only one row exists (singleton pattern)
    CREATE UNIQUE INDEX IF NOT EXISTS portal_settings_singleton ON portal_settings ((id IS NOT NULL));

    -- Insert default row if table is empty
    INSERT INTO portal_settings (id, portal_title, logo_type, footer_text)
    VALUES (1, 'Analytics Portal', 'none', '© 2024 Analytics Portal. All rights reserved.')
    ON CONFLICT (id) DO NOTHING;
  `;

  await pool.query(migrations);
  console.log('✓ Database migrations completed');
}
