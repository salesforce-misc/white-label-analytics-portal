import pool from '../config/database';
import bcrypt from 'bcrypt';

async function seed() {
  try {
    console.log('Seeding database...');

    // Create a default admin user
    const adminEmail = 'admin@example.com';
    const adminRole = 'Administrator';

    // Check if admin user already exists
    const existingAdmin = await pool.query(
      'SELECT id FROM users WHERE email = $1',
      [adminEmail]
    );

    let adminUserId: number;

    if (existingAdmin.rows.length === 0) {
      // Create admin user
      const userResult = await pool.query(
        'INSERT INTO users (email, role, created_at) VALUES ($1, $2, NOW()) RETURNING id',
        [adminEmail, adminRole]
      );
      adminUserId = userResult.rows[0].id;

      // Grant admin privileges
      await pool.query(
        'INSERT INTO admin_users (user_id, granted_at) VALUES ($1, NOW())',
        [adminUserId]
      );

      console.log(`✓ Created admin user: ${adminEmail}`);
    } else {
      adminUserId = existingAdmin.rows[0].id;

      // Ensure admin privileges
      await pool.query(
        'INSERT INTO admin_users (user_id, granted_at) VALUES ($1, NOW()) ON CONFLICT (user_id) DO NOTHING',
        [adminUserId]
      );

      console.log(`✓ Admin user already exists: ${adminEmail}`);
    }

    // Insert default SAML config (placeholder values)
    const samlExists = await pool.query('SELECT id FROM saml_config LIMIT 1');
    if (samlExists.rows.length === 0) {
      await pool.query(`
        INSERT INTO saml_config (entry_point, issuer, cert, callback_url, updated_at)
        VALUES ($1, $2, $3, $4, NOW())
      `, [
        'https://login.salesforce.com/idp/endpoint/HttpRedirect',
        'https://your-domain.my.salesforce.com',
        '-----BEGIN CERTIFICATE-----\nPLACEHOLDER\n-----END CERTIFICATE-----',
        'https://your-app.herokuapp.com/auth/saml/callback'
      ]);
      console.log('✓ Created default SAML configuration (requires update in admin UI)');
    }

    // Insert default Tableau config (placeholder values)
    const tableauExists = await pool.query('SELECT id FROM tableau_config LIMIT 1');
    if (tableauExists.rows.length === 0) {
      await pool.query(`
        INSERT INTO tableau_config (client_id, secret_id, secret_key, server_url, updated_at)
        VALUES ($1, $2, $3, $4, NOW())
      `, [
        'placeholder-client-id',
        'placeholder-secret-id',
        'placeholder-secret-key',
        'https://your-tableau-server.com'
      ]);
      console.log('✓ Created default Tableau configuration (requires update in admin UI)');
    }

    // Create sample dashboards
    const dashboardsExist = await pool.query('SELECT id FROM dashboards LIMIT 1');
    if (dashboardsExist.rows.length === 0) {
      const dashboards = [
        {
          name: 'Sales Performance Dashboard',
          url: 'https://tableau-server.com/views/SalesPerformance',
          description: 'Real-time sales metrics and KPIs',
          role: 'Sales'
        },
        {
          name: 'Executive Summary',
          url: 'https://tableau-server.com/views/ExecutiveSummary',
          description: 'High-level business overview',
          role: 'Executive'
        },
        {
          name: 'Marketing Analytics',
          url: 'https://tableau-server.com/views/Marketing',
          description: 'Campaign performance and ROI',
          role: 'Marketing'
        }
      ];

      for (const dash of dashboards) {
        const result = await pool.query(`
          INSERT INTO dashboards (display_name, tableau_url, description, created_at)
          VALUES ($1, $2, $3, NOW()) RETURNING id
        `, [dash.name, dash.url, dash.description]);

        const dashboardId = result.rows[0].id;

        // Assign permission to role
        await pool.query(`
          INSERT INTO permissions (role, dashboard_id)
          VALUES ($1, $2)
        `, [dash.role, dashboardId]);

        console.log(`✓ Created dashboard: ${dash.name} (assigned to ${dash.role})`);
      }
    }

    console.log('\n✓ Database seeded successfully');
    console.log(`\nDefault Admin Credentials:`);
    console.log(`  Email: ${adminEmail}`);
    console.log(`  (Use SAML SSO to login)\n`);

    await pool.end();
    process.exit(0);
  } catch (error) {
    console.error('✗ Seeding failed:', error);
    process.exit(1);
  }
}

// Run seed if this file is executed directly
if (require.main === module) {
  seed();
}

export default seed;
