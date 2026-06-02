import pool from '../config/database';

export interface PortalSettings {
  id: number;
  portal_title: string;
  logo_type: 'none' | 'base64' | 'url' | null;
  logo_data: string | null;
  footer_text: string;
  updated_at: Date;
  updated_by: number | null;
}

export interface PortalSettingsUpdate {
  portal_title?: string;
  logo_type?: 'none' | 'base64' | 'url';
  logo_data?: string | null;
  footer_text?: string;
  updated_by?: number;
}

export class PortalSettingsService {
  /**
   * Get portal settings (singleton - always returns the single row with id=1)
   */
  static async getSettings(): Promise<PortalSettings | null> {
    try {
      const result = await pool.query(
        `SELECT id, portal_title, logo_type, logo_data, footer_text, updated_at, updated_by
         FROM portal_settings
         WHERE id = 1`
      );

      if (result.rows.length > 0) {
        console.log('✅ Portal settings retrieved');
        return result.rows[0];
      }

      // If no settings exist, insert default row
      console.log('ℹ️ No portal settings found, creating default...');
      await this.initializeSettings();
      return await this.getSettings();
    } catch (error: any) {
      console.error('❌ Error retrieving portal settings:', error);

      // If table doesn't exist, try to create it
      if (error.code === '42P01') { // PostgreSQL error code for "undefined table"
        console.log('⚠️ Portal settings table does not exist, attempting to create...');
        try {
          await this.createTable();
          return await this.getSettings();
        } catch (createError) {
          console.error('❌ Failed to create portal settings table:', createError);
          throw createError;
        }
      }

      throw error;
    }
  }

  /**
   * Update portal settings
   * @param updates - Partial updates to apply
   * @param userId - User ID making the update (for audit trail)
   */
  static async updateSettings(
    updates: PortalSettingsUpdate,
    userId?: number
  ): Promise<PortalSettings> {
    try {
      console.log('💾 Updating portal settings...', updates);

      // Build dynamic UPDATE query
      const fields: string[] = [];
      const values: any[] = [];
      let paramIndex = 1;

      if (updates.portal_title !== undefined) {
        fields.push(`portal_title = $${paramIndex++}`);
        values.push(updates.portal_title);
      }

      if (updates.logo_type !== undefined) {
        fields.push(`logo_type = $${paramIndex++}`);
        values.push(updates.logo_type);
      }

      if (updates.logo_data !== undefined) {
        fields.push(`logo_data = $${paramIndex++}`);
        values.push(updates.logo_data);
      }

      if (updates.footer_text !== undefined) {
        fields.push(`footer_text = $${paramIndex++}`);
        values.push(updates.footer_text);
      }

      if (userId !== undefined) {
        fields.push(`updated_by = $${paramIndex++}`);
        values.push(userId);
      }

      // Always update timestamp
      fields.push(`updated_at = NOW()`);

      if (fields.length === 1) {
        // Only timestamp was added, no actual updates
        console.log('ℹ️ No fields to update');
        return (await this.getSettings())!;
      }

      const query = `
        UPDATE portal_settings
        SET ${fields.join(', ')}
        WHERE id = 1
        RETURNING id, portal_title, logo_type, logo_data, footer_text, updated_at, updated_by
      `;

      const result = await pool.query(query, values);

      if (result.rows.length === 0) {
        throw new Error('Failed to update portal settings');
      }

      console.log('✅ Portal settings updated successfully');
      return result.rows[0];
    } catch (error) {
      console.error('❌ Error updating portal settings:', error);
      throw error;
    }
  }

  /**
   * Create portal settings table (fallback if migrations didn't run)
   */
  static async createTable(): Promise<void> {
    try {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS portal_settings (
          id SERIAL PRIMARY KEY,
          portal_title VARCHAR(255) NOT NULL DEFAULT 'Analytics Portal',
          logo_type VARCHAR(20) CHECK (logo_type IN ('none', 'base64', 'url')),
          logo_data TEXT,
          footer_text VARCHAR(255) DEFAULT '© 2024 Analytics Portal. All rights reserved.',
          updated_at TIMESTAMP DEFAULT NOW(),
          updated_by INTEGER REFERENCES users(id)
        );

        CREATE UNIQUE INDEX IF NOT EXISTS portal_settings_singleton ON portal_settings ((id IS NOT NULL));

        INSERT INTO portal_settings (id, portal_title, logo_type, footer_text)
        VALUES (1, 'Analytics Portal', 'none', '© 2024 Analytics Portal. All rights reserved.')
        ON CONFLICT (id) DO NOTHING;
      `);
      console.log('✅ Portal settings table created');
    } catch (error) {
      console.error('❌ Error creating portal settings table:', error);
      throw error;
    }
  }

  /**
   * Initialize default portal settings (called automatically if no settings exist)
   */
  static async initializeSettings(): Promise<void> {
    try {
      await pool.query(
        `INSERT INTO portal_settings (id, portal_title, logo_type, footer_text)
         VALUES (1, 'Analytics Portal', 'none', '© 2024 Analytics Portal. All rights reserved.')
         ON CONFLICT (id) DO NOTHING`
      );
      console.log('✅ Default portal settings initialized');
    } catch (error) {
      console.error('❌ Error initializing portal settings:', error);
      throw error;
    }
  }

  /**
   * Reset portal settings to defaults
   * @param userId - User ID performing the reset
   */
  static async resetToDefaults(userId?: number): Promise<PortalSettings> {
    console.log('🔄 Resetting portal settings to defaults...');

    return await this.updateSettings(
      {
        portal_title: 'Analytics Portal',
        logo_type: 'none',
        logo_data: null,
        footer_text: '© 2024 Analytics Portal. All rights reserved.',
        updated_by: userId,
      },
      userId
    );
  }

  /**
   * Validate logo data
   * @param logoType - Type of logo (base64 or url)
   * @param logoData - Logo data to validate
   * @returns Validation result
   */
  static validateLogo(logoType: string, logoData: string | null): {
    valid: boolean;
    error?: string;
  } {
    if (logoType === 'none') {
      return { valid: true };
    }

    if (!logoData) {
      return { valid: false, error: 'Logo data is required when logo type is not "none"' };
    }

    if (logoType === 'base64') {
      // Check if it's a valid data URI
      if (!logoData.startsWith('data:image/')) {
        return { valid: false, error: 'Base64 logo must be a data URI (data:image/...)' };
      }

      // Check size (max 500KB encoded)
      const sizeInBytes = (logoData.length * 3) / 4;
      const maxSize = 500 * 1024; // 500KB

      if (sizeInBytes > maxSize) {
        return {
          valid: false,
          error: `Logo size (${Math.round(sizeInBytes / 1024)}KB) exceeds maximum (500KB)`,
        };
      }

      // Check format (PNG, JPG, SVG)
      const allowedFormats = ['image/png', 'image/jpeg', 'image/jpg', 'image/svg+xml'];
      const format = logoData.substring(5, logoData.indexOf(';'));

      if (!allowedFormats.includes(format)) {
        return {
          valid: false,
          error: `Invalid format: ${format}. Allowed: PNG, JPG, SVG`,
        };
      }

      return { valid: true };
    }

    if (logoType === 'url') {
      // Basic URL validation
      try {
        new URL(logoData);
        return { valid: true };
      } catch {
        return { valid: false, error: 'Invalid logo URL' };
      }
    }

    return { valid: false, error: 'Invalid logo type' };
  }
}
