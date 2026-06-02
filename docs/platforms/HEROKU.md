# Heroku Deployment Guide

Deploy the Analytics Portal to Heroku in under 10 minutes. This guide covers everything from initial setup to production deployment.

## 🎯 Overview

Heroku is a cloud platform-as-a-service (PaaS) that makes deployment simple:

- ✅ Zero infrastructure management
- ✅ Git-based deployment
- ✅ Built-in PostgreSQL add-on
- ✅ Automatic SSL certificates
- ✅ Easy scaling
- ✅ Free tier available for testing

## 📋 Prerequisites

Before you begin:

- ✅ [Heroku account](https://signup.heroku.com/) (free tier works)
- ✅ [Heroku CLI](https://devcenter.heroku.com/articles/heroku-cli) installed
- ✅ Git installed
- ✅ Tableau Connected App credentials
- ✅ SAML IdP configured (optional for initial testing)

## 🚀 Quick Deployment (5 Minutes)

### Step 1: Login to Heroku

```bash
heroku login
```

This will open a browser for authentication.

### Step 2: Create Heroku App

```bash
# Create app with automatic name
heroku create

# Or with custom name
heroku create my-analytics-portal
```

**Output:**
```
Creating app... done, ⬢ my-analytics-portal
https://my-analytics-portal.herokuapp.com/ | https://git.heroku.com/my-analytics-portal.git
```

**Note:** Save your app name and URL!

### Step 3: Add PostgreSQL Database

```bash
heroku addons:create heroku-postgresql:essential-0 --app my-analytics-portal
```

**Output:**
```
Creating heroku-postgresql:essential-0 on ⬢ my-analytics-portal... free
Database has been created and is available
 ! This database is empty. If upgrading, you can transfer
 ! data from another database with pg:copy
Created postgresql-xyz as DATABASE_URL
```

**Cost:** Essential-0 plan ($5/month, required for production)
**Alternative:** `heroku-postgresql:mini` ($5/month) or `essential-1` ($50/month) for larger scale

### Step 4: Generate Encryption Key

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

**Output example:**
```
d3a2f6ef3be1092b6f51f8472f36e158fead3fc0401fe50355bb2a0a843e14bc
```

**⚠️ Important:** Save this key securely! You'll need it if you ever migrate your app.

### Step 5: Set Environment Variables

```bash
heroku config:set ENCRYPTION_KEY=<paste-your-key-here> --app my-analytics-portal
```

**Output:**
```
Setting ENCRYPTION_KEY and restarting ⬢ my-analytics-portal... done
```

**Optional:** Set additional config vars:

```bash
heroku config:set NODE_ENV=production --app my-analytics-portal
```

### Step 6: Deploy the Application

```bash
# Add Heroku remote (if not already added)
heroku git:remote -a my-analytics-portal

# Deploy
git push heroku main
```

**Output (abbreviated):**
```
Enumerating objects: 1234, done.
Compressing objects: 100% (567/567), done.
Writing objects: 100% (1234/1234), 1.23 MiB | 2.34 MiB/s, done.
remote: Compressing source files... done.
remote: Building source:
remote: -----> Building on the Heroku-24 stack
remote: -----> Using buildpack: heroku/nodejs
remote: -----> Node.js app detected
remote: -----> Installing Node.js 18.x
remote: -----> Installing dependencies
remote: -----> Building project
remote: -----> Build succeeded!
remote: -----> Discovering process types
remote:        Procfile declares types     -> web
remote: -----> Compressing...
remote: -----> Launching...
remote:        Released v3
remote:        https://my-analytics-portal.herokuapp.com/ deployed to Heroku
```

Database migrations will run automatically when the dyno starts.

### Step 7: Open Your Application

```bash
heroku open --app my-analytics-portal
```

Your app is now live! 🎉

## 🔐 Initial Configuration

### Access Admin Panel

1. Navigate to: `https://your-app-name.herokuapp.com/admin-login`
2. Login with default credentials:
   - Username: `admin`
   - Password: `admin123`
3. **⚠️ IMMEDIATELY CHANGE THIS PASSWORD**

### Configure Tableau Integration

1. Go to: **Admin → Tableau**
2. Enter your Tableau Connected App details:
   - **Client ID**: `<your-client-id>`
   - **Secret ID**: `<your-secret-id>`
   - **Secret Key**: `<your-secret-key>`
   - **Server URL**: `https://prod-useast-a.online.tableau.com` (adjust for your pod)
3. Click **"Test Connection"**
4. Click **"Save"** when test succeeds

### Configure SAML SSO

1. Go to: **Admin → SAML**
2. Enter your IdP details:
   - **Entry Point**: Your IdP SSO URL
   - **Issuer**: Your IdP Entity ID
   - **Certificate**: X.509 certificate (single-line format)
   - **Callback URL**: `https://your-app-name.herokuapp.com/auth/saml/callback`
3. Click **"Test SAML Configuration"**
4. Click **"Save"** when test succeeds

### Customize Portal Branding

1. Go to: **Admin → Portal Settings**
2. Set your portal title (e.g., "Acme Analytics")
3. Upload your company logo (PNG/JPG/SVG, max 500KB)
4. Update footer text if desired
5. Click **"Save"**

## ⚙️ Configuration

### View All Config Vars

```bash
heroku config --app my-analytics-portal
```

**Output:**
```
=== my-analytics-portal Config Vars
DATABASE_URL:     postgres://user:pass@host:5432/db
ENCRYPTION_KEY:   d3a2f6ef3be1092b6f51f8472f36e158fead...
NODE_ENV:         production
```

### Set Additional Config Vars

```bash
# Set a single var
heroku config:set VAR_NAME=value --app my-analytics-portal

# Set multiple vars
heroku config:set VAR1=value1 VAR2=value2 --app my-analytics-portal
```

### Unset Config Vars

```bash
heroku config:unset VAR_NAME --app my-analytics-portal
```

## 📊 Monitoring & Management

### View Application Logs

```bash
# Tail logs (real-time)
heroku logs --tail --app my-analytics-portal

# Last 100 lines
heroku logs -n 100 --app my-analytics-portal

# Filter by process type
heroku logs --ps web --tail --app my-analytics-portal

# Filter by source
heroku logs --source app --tail --app my-analytics-portal
```

### Check Dyno Status

```bash
heroku ps --app my-analytics-portal
```

**Output:**
```
=== web (Free): npm start (1)
web.1: up 2024/03/19 10:15:23 -0500 (~ 1h ago)
```

### Restart Application

```bash
# Restart all dynos
heroku restart --app my-analytics-portal

# Restart specific dyno
heroku restart web.1 --app my-analytics-portal
```

### Scale Dynos

```bash
# Scale to 2 web dynos
heroku ps:scale web=2 --app my-analytics-portal

# Scale down to 1
heroku ps:scale web=1 --app my-analytics-portal

# Check current scaling
heroku ps --app my-analytics-portal
```

**Costs:**
- Free/Hobby tier: 1 dyno, sleeps after 30 min inactivity
- Standard-1X ($25/month): 512MB RAM, no sleep
- Standard-2X ($50/month): 1GB RAM
- Performance-M ($250/month): 2.5GB RAM

## 🗄️ Database Management

### Connect to PostgreSQL

```bash
heroku pg:psql --app my-analytics-portal
```

You're now in the `psql` interactive terminal:

```sql
-- List all tables
\dt

-- Describe table structure
\d users

-- Query data
SELECT * FROM users;

-- Exit
\q
```

### View Database Info

```bash
heroku pg:info --app my-analytics-portal
```

**Output:**
```
=== DATABASE_URL
Plan:                  Essential 0
Status:                Available
Data Size:             8.2 MB / 1 GB (In compliance)
Tables:                10
Rows:                  1.2k / 10000 (In compliance)
Fork/Follow:           Unsupported
Rollback:              Unsupported
Created:               2024-03-19 10:00 UTC
Region:                us-east-1
Data Encryption:       In Use
Continuous Protection: On
```

### Database Backups

```bash
# Create manual backup
heroku pg:backups:capture --app my-analytics-portal

# List backups
heroku pg:backups --app my-analytics-portal

# Download backup
heroku pg:backups:download --app my-analytics-portal

# Restore from backup
heroku pg:backups:restore b001 DATABASE_URL --app my-analytics-portal
```

**Note:** Essential-0 plan includes daily automatic backups.

### Database Schema Updates

Database migrations run automatically when the application starts. If you need to run custom SQL:

```bash
# Connect to database and run SQL directly
heroku pg:psql --app my-analytics-portal < migrations/add_new_table.sql
```

## 🔄 Deployment Workflow

### Development Workflow

```bash
# 1. Make changes locally
git add .
git commit -m "Add new feature"

# 2. Test locally
npm run dev

# 3. Push to Heroku (migrations run automatically on startup)
git push heroku main

# 4. Verify deployment
heroku open --app my-analytics-portal
```

### Branch Deployment

```bash
# Deploy a specific branch
git push heroku feature-branch:main

# Deploy from a subdirectory
git subtree push --prefix dist heroku main
```

### Rollback Deployment

```bash
# View releases
heroku releases --app my-analytics-portal

# Rollback to previous release
heroku rollback --app my-analytics-portal

# Rollback to specific release
heroku rollback v42 --app my-analytics-portal
```

## 🔒 Security

### Enable Automated Certificate Management

Heroku automatically provisions SSL certificates for custom domains:

```bash
# Add custom domain
heroku domains:add www.myanalytics.com --app my-analytics-portal

# View SSL certificate status
heroku certs:auto --app my-analytics-portal
```

### Force HTTPS

The application automatically redirects HTTP → HTTPS in production mode.

Verify by checking `NODE_ENV`:

```bash
heroku config:get NODE_ENV --app my-analytics-portal
# Should output: production
```

### Database SSL

PostgreSQL SSL is enabled by default on Heroku. The `DATABASE_URL` includes `?sslmode=require`.

### Review Access

```bash
# List collaborators
heroku access --app my-analytics-portal

# Add collaborator
heroku access:add user@example.com --app my-analytics-portal

# Remove collaborator
heroku access:remove user@example.com --app my-analytics-portal
```

## 🧪 Testing

### Run One-Off Commands

```bash
# Run any command on Heroku
heroku run bash --app my-analytics-portal

# Check Node.js version
heroku run node --version --app my-analytics-portal

# Run tests
heroku run npm test --app my-analytics-portal
```

### Review Apps (CI/CD)

Enable Review Apps for pull requests:

1. Connect GitHub repo to Heroku Pipeline
2. Enable automatic review apps
3. Each PR gets a temporary app for testing

**Setup:**
```bash
# Create pipeline
heroku pipelines:create my-analytics --app my-analytics-portal

# Connect to GitHub
heroku pipelines:connect my-analytics --repo myuser/my-repo

# Enable review apps
heroku reviewapps:enable --pipeline my-analytics
```

## 🐛 Troubleshooting

### Application Crashes

**Check logs:**
```bash
heroku logs --tail --app my-analytics-portal
```

**Common issues:**

1. **"Cannot find module"**
   - Ensure dependencies in `package.json`, not `devDependencies`
   - Run `npm install --production` locally to test

2. **"Port already in use"**
   - Ensure app uses `process.env.PORT` (Heroku assigns port dynamically)

   ```javascript
   const PORT = process.env.PORT || 3000;
   ```

3. **"Database connection failed"**
   - Check DATABASE_URL is set: `heroku config:get DATABASE_URL`
   - Verify PostgreSQL addon exists: `heroku addons --app my-analytics-portal`

### Slug Size Too Large

```bash
# Check slug size
heroku apps:info --app my-analytics-portal

# If > 500MB, reduce by:
# 1. Remove unnecessary files in .slugignore
# 2. Use .gitignore to exclude dev files
# 3. Remove unused dependencies
```

**Create `.slugignore`:**
```
# .slugignore
*.md
docs/
tests/
*.test.ts
*.spec.ts
```

### Deployment Timeout

If build takes > 15 minutes:

```bash
# Use longer timeout
git push heroku main -o ci.timeout=3600
```

### Database Connection Pool Exhausted

Upgrade to a larger database plan:

```bash
heroku addons:upgrade heroku-postgresql:essential-1 --app my-analytics-portal
```

Or increase connection pool:

```javascript
// In database config
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 20  // Increase from default 10
});
```

## 💰 Cost Optimization

### Free Tier Limitations

- 550-1000 free dyno hours/month
- App sleeps after 30 min inactivity
- 30-second wake-up time
- No custom domain SSL

### Recommended Production Setup

**Minimal ($5-10/month):**
- Hobby dyno ($7/month)
- Essential-0 PostgreSQL ($5/month)

**Small Business ($30-60/month):**
- Standard-1X dyno ($25/month)
- Essential-1 PostgreSQL ($50/month)

**Enterprise ($250+/month):**
- Performance-M dynos (multiple for HA)
- Standard/Premium PostgreSQL with HA
- Additional add-ons (monitoring, logging)

## 📚 Additional Resources

- **Heroku Dev Center**: https://devcenter.heroku.com/
- **Node.js on Heroku**: https://devcenter.heroku.com/articles/getting-started-with-nodejs
- **PostgreSQL on Heroku**: https://devcenter.heroku.com/articles/heroku-postgresql
- **Heroku CLI Commands**: https://devcenter.heroku.com/articles/heroku-cli-commands

## 🎉 Next Steps

Now that your app is deployed:

1. ✅ Configure SAML SSO for user authentication
2. ✅ Add Tableau dashboards to the registry
3. ✅ Customize portal branding
4. ✅ Set up monitoring (Heroku Metrics or third-party)
5. ✅ Configure automated backups
6. ✅ Add custom domain
7. ✅ Set up staging environment

---

**📖 Related Documentation:**
- [Quick Start Guide](../QUICK_START.md)
- [Deployment Guide](../DEPLOYMENT.md)
- [Security Guide](../SECURITY.md)
- [Docker Deployment](DOCKER.md)
- [Local Development](LOCAL.md)
