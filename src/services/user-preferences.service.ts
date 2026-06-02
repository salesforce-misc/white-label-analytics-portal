import pool from '../config/database';

export class UserPreferencesService {
  // Set default dashboard
  static async setDefaultDashboard(userId: number, dashboardId: number): Promise<void> {
    console.log(`💾 Setting default dashboard for user ${userId}: dashboard ${dashboardId}`);

    await pool.query(
      `INSERT INTO user_preferences (user_id, default_dashboard_id, created_at, updated_at)
       VALUES ($1, $2, NOW(), NOW())
       ON CONFLICT (user_id) DO UPDATE
       SET default_dashboard_id = $2, updated_at = NOW()`,
      [userId, dashboardId]
    );

    console.log('✅ Default dashboard set successfully');
  }

  // Get default dashboard
  static async getDefaultDashboard(userId: number): Promise<number | null> {
    const result = await pool.query(
      `SELECT default_dashboard_id FROM user_preferences WHERE user_id = $1`,
      [userId]
    );

    if (result.rows.length > 0 && result.rows[0].default_dashboard_id) {
      console.log(
        `✅ Default dashboard for user ${userId}: ${result.rows[0].default_dashboard_id}`
      );
      return result.rows[0].default_dashboard_id;
    }

    console.log(`ℹ️ No default dashboard set for user ${userId}`);
    return null;
  }

  // Get default dashboard details
  static async getDefaultDashboardDetails(userId: number): Promise<any | null> {
    const result = await pool.query(
      `SELECT d.* FROM dashboards d
       JOIN user_preferences up ON d.id = up.default_dashboard_id
       WHERE up.user_id = $1`,
      [userId]
    );

    return result.rows.length > 0 ? result.rows[0] : null;
  }

  // Clear default dashboard
  static async clearDefaultDashboard(userId: number): Promise<void> {
    console.log(`🗑️ Clearing default dashboard for user ${userId}`);

    await pool.query(
      `UPDATE user_preferences SET default_dashboard_id = NULL, updated_at = NOW() WHERE user_id = $1`,
      [userId]
    );

    console.log('✅ Default dashboard cleared');
  }

  // Check if a dashboard is set as default for user
  static async isDefaultDashboard(userId: number, dashboardId: number): Promise<boolean> {
    const result = await pool.query(
      `SELECT 1 FROM user_preferences WHERE user_id = $1 AND default_dashboard_id = $2`,
      [userId, dashboardId]
    );

    return result.rows.length > 0;
  }
}
