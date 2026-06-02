# Analytics Portal Setup Checklist

Use this checklist when deploying the analytics portal to a new environment.

## Pre-Deployment

- [ ] Clone the repository from GitHub
- [ ] Verify Node.js version >= 18.0.0 is available
- [ ] Review and update dependencies if needed

## Heroku Setup

- [ ] Create Heroku app or verify existing app name
- [ ] Provision Heroku Postgres addon (essential-0 or higher)
  ```bash
  heroku addons:create heroku-postgresql:essential-0 --app <app-name>
  ```

## Environment Configuration

- [ ] Generate encryption key
  ```bash
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  ```
- [ ] Set ENCRYPTION_KEY config var
  ```bash
  heroku config:set ENCRYPTION_KEY=<generated-key> --app <app-name>
  ```
- [ ] **IMPORTANT**: Back up the encryption key in a secure location (password manager, vault, etc.)
- [ ] Document where the key backup is stored

## Database Setup

- [ ] Build the application locally
  ```bash
  npm install
  npm run build
  ```
- [ ] Run database migrations
  ```bash
  export NODE_ENV=production
  export DATABASE_URL=$(heroku config:get DATABASE_URL --app <app-name>)
  node dist/src/database/migrate.js
  ```
- [ ] Verify migrations succeeded (check for "✓ Database migrations completed successfully")

## Deployment

- [ ] Commit all code changes
- [ ] Push to Heroku
  ```bash
  git push heroku main
  ```
- [ ] Wait for build to complete
- [ ] Verify deployment succeeded

## Post-Deployment Verification

- [ ] Open the application URL
- [ ] Verify the admin UI loads
- [ ] Log in with default credentials (admin/admin123)
- [ ] **IMMEDIATELY change the default admin password**

## Application Configuration

### Step 1: Tableau Connected App Setup
- [ ] Obtain Tableau Connected App credentials (Client ID, Secret ID, Secret Key)
- [ ] Navigate to Admin > Tableau tab
- [ ] Perform TCM Bootstrap Authentication
- [ ] Verify authentication succeeds

### Step 2: SAML Configuration
- [ ] Obtain SAML metadata from your Identity Provider
- [ ] Navigate to Admin > SAML tab
- [ ] Configure SAML settings (Entry Point, Issuer, Certificate, Callback URL)
- [ ] Save and test SAML authentication

### Step 3: Dashboard Setup
- [ ] Navigate to Admin > Dashboards tab
- [ ] Add Tableau dashboards to the registry
- [ ] Set display names, descriptions, and thumbnails
- [ ] Configure role-based permissions

### Step 4: User Management
- [ ] Configure roles and permissions
- [ ] Test user login flow
- [ ] Verify dashboards are visible based on user roles

## Security Checklist

- [ ] Default admin password changed
- [ ] ENCRYPTION_KEY backed up securely
- [ ] SAML SSO configured and tested
- [ ] Role-based access control configured
- [ ] Review Heroku app access permissions

## For Future Reference

Important files and documentation:
- `ENCRYPTION_KEY_SETUP.md` - Detailed encryption key documentation
- `SETUP_CHECKLIST.md` - This checklist
- `migrations/` - Database migration files
- `README.md` - Application documentation (if available)

## Troubleshooting

Common issues and solutions:
- **ENCRYPTION_KEY not set**: See `ENCRYPTION_KEY_SETUP.md`
- **Database connection fails**: Verify DATABASE_URL is set, check SSL settings
- **SAML login fails**: Verify callback URL matches your Heroku app URL
- **Tableau embed fails**: Verify Connected App credentials, check CORS settings

## Environment Variables Summary

Required environment variables:
- `DATABASE_URL` - Set automatically by Heroku Postgres addon
- `ENCRYPTION_KEY` - Must be set manually (64-character hex string)

Optional environment variables:
- `NODE_ENV` - Set to "production" in Heroku automatically
- `PORT` - Set by Heroku automatically

