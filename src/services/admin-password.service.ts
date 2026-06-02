import bcrypt from 'bcrypt';
import pool from '../config/database';

export class AdminPasswordService {
  private static readonly SALT_ROUNDS = 10;
  private static readonly DEFAULT_PASSWORD = 'admin123'; // Initial password

  /**
   * Initialize admin password if not exists
   */
  static async initialize() {
    try {
      const result = await pool.query('SELECT id FROM admin_config LIMIT 1');

      if (result.rows.length === 0) {
        // No password set, create default
        const hash = await bcrypt.hash(this.DEFAULT_PASSWORD, this.SALT_ROUNDS);
        await pool.query(
          'INSERT INTO admin_config (password_hash) VALUES ($1)',
          [hash]
        );
        console.log('⚠️  Default admin password set. Please change it via Admin UI.');
        console.log(`   Default password: ${this.DEFAULT_PASSWORD}`);
      }
    } catch (error) {
      console.error('Failed to initialize admin password:', error);
    }
  }

  /**
   * Verify admin password
   */
  static async verifyPassword(password: string): Promise<boolean> {
    try {
      const result = await pool.query('SELECT password_hash FROM admin_config LIMIT 1');

      if (result.rows.length === 0) {
        return false;
      }

      const hash = result.rows[0].password_hash;
      return await bcrypt.compare(password, hash);
    } catch (error) {
      console.error('Failed to verify admin password:', error);
      return false;
    }
  }

  /**
   * Change admin password
   */
  static async changePassword(oldPassword: string, newPassword: string): Promise<{ success: boolean; message: string }> {
    try {
      // Verify old password
      const isValid = await this.verifyPassword(oldPassword);
      if (!isValid) {
        return { success: false, message: 'Current password is incorrect' };
      }

      // Hash new password
      const hash = await bcrypt.hash(newPassword, this.SALT_ROUNDS);

      // Update password
      await pool.query(
        'UPDATE admin_config SET password_hash = $1, updated_at = NOW()',
        [hash]
      );

      return { success: true, message: 'Password changed successfully' };
    } catch (error) {
      console.error('Failed to change admin password:', error);
      return { success: false, message: 'Failed to change password' };
    }
  }

  /**
   * Get default password (for display on first run only)
   */
  static getDefaultPassword(): string {
    return this.DEFAULT_PASSWORD;
  }
}
