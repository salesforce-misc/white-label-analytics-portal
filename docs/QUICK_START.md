# Quick Start Guide

Get your Analytics Portal up and running in 5 minutes! This guide provides a streamlined path to deployment.

## 🎯 Overview

The Analytics Portal is a production-ready application that embeds Tableau dashboards and Pulse metrics with enterprise SSO authentication. This guide will help you deploy it quickly.

## ⚡ Prerequisites

Before you begin, ensure you have:

- ✅ **Node.js** >= 18.0.0 installed
- ✅ **PostgreSQL** database (local or cloud)
- ✅ **Tableau Cloud** account with Connected App credentials
- ✅ **SAML Identity Provider** (Okta, Azure AD, OneLogin, etc.)

## 🚀 5-Minute Setup

### Step 1: Clone and Install (1 minute)

```bash
# Clone the repository
git clone <your-repo-url>
cd <repo-directory>

# Install dependencies
npm install

# Build project
npm run build
```

### Step 2: Configure Environment (1 minute)

```bash
# Generate encryption key
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# Create .env file
cat > .env << EOF
DATABASE_URL=postgres://user:password@localhost:5432/analytics_portal
ENCRYPTION_KEY=<paste-generated-key-here>
NODE_ENV=development
PORT=3000
EOF
```

**⚠️ Important**: Replace the `DATABASE_URL` with your actual PostgreSQL connection string.

### Step 3: Start the Application (1 minute)

```bash
# Start the server
npm start
```

Database migrations will run automatically on startup. The application will be available at:
- **Frontend**: http://localhost:5173
- **Backend API**: http://localhost:3000
- **Admin Panel**: http://localhost:5173/admin

### Step 4: Initial Configuration (1 minute)

1. **Access Admin Panel**
   - Navigate to: http://localhost:5173/admin/login
   - Login with default credentials:
     - Username: `admin`
     - Password: `admin123`
   - **🔒 Change this immediately!**

2. **Configure Tableau Integration**
   - Go to: **Admin → Tableau**
   - Enter your Tableau Connected App credentials:
     - Client ID
     - Secret ID
     - Secret Key
     - Server URL (e.g., `https://prod-useast-a.online.tableau.com`)
   - Click **"Test Connection"** to verify

3. **Configure SAML SSO** (Optional - can skip for initial testing)
   - Go to: **Admin → SAML**
   - Enter your IdP details:
     - Entry Point URL
     - Issuer
     - Certificate
     - Callback URL

4. **Add Dashboards**
   - Go to: **Admin → Dashboards**
   - Click **"Add Dashboard"**
   - Enter Tableau dashboard details:
     - Display Name
     - Tableau URL
     - Description
     - Thumbnail URL (optional)
   - Assign role permissions

## 🎨 Customize Your Portal

### Change Portal Title and Logo

1. Go to: **Admin → Portal Settings**
2. Update the portal title (e.g., "Acme Analytics")
3. Upload your company logo (PNG, JPG, SVG - max 500KB)
4. Save changes

Your branding will immediately apply to all pages!

## 📦 Platform-Specific Deployment

Choose your deployment platform for detailed instructions:

### Heroku
The fastest way to deploy to production:

```bash
# Create Heroku app
heroku create my-analytics-portal

# Add PostgreSQL
heroku addons:create heroku-postgresql:essential-0

# Set encryption key
heroku config:set ENCRYPTION_KEY=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")

# Deploy (migrations will run automatically on startup)
git push heroku main
```

**📖 Full Guide**: [Heroku Deployment](platforms/HEROKU.md)

### Docker
Perfect for containerized environments:

```bash
# Build image
docker build -t analytics-portal .

# Run with PostgreSQL
docker-compose up
```

**📖 Full Guide**: [Docker Deployment](platforms/DOCKER.md)

### Local Development
For development and testing:

```bash
# Follow Steps 1-4 above
npm run dev
```

**📖 Full Guide**: [Local Development Setup](platforms/LOCAL.md)

## ✅ Verification Checklist

After setup, verify everything works:

- [ ] Application loads at the specified URL
- [ ] Admin panel is accessible
- [ ] Tableau connection test succeeds
- [ ] Can add dashboards to registry
- [ ] Portal title displays correctly
- [ ] Logo appears in header (if uploaded)
- [ ] SAML login works (if configured)
- [ ] Dashboards embed correctly on home page

## 🔐 Security Best Practices

Before going to production:

1. **Change Default Password**
   - Never use `admin/admin123` in production
   - Update immediately after first login

2. **Secure Your Encryption Key**
   - Never commit `.env` files to Git
   - Store encryption keys in a password manager
   - Use different keys for dev/staging/production

3. **Configure SAML SSO**
   - Enforce SSO for all users
   - Disable basic auth in production

4. **Review Permissions**
   - Set up role-based access control
   - Test with different user roles

**📖 Full Security Guide**: [Security Documentation](SECURITY.md)

## 📊 Add Your First Dashboard

1. **Get Tableau Dashboard URL**
   - Open your dashboard in Tableau Cloud
   - Copy the full URL (e.g., `https://prod-useast-a.online.tableau.com/t/site-name/views/dashboard`)

2. **Add to Registry**
   - Go to **Admin → Dashboards → Add Dashboard**
   - Fill in:
     - Display Name: "Sales Overview"
     - Tableau URL: *paste URL*
     - Description: "Monthly sales metrics"
     - Roles: Select which roles can view it

3. **View Dashboard**
   - Logout of admin
   - Login as a regular user (via SAML)
   - Dashboard appears on home page!

## 🐛 Troubleshooting

### "ENCRYPTION_KEY not set" error
```bash
# Generate new key
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# Set in environment
export ENCRYPTION_KEY=<generated-key>
```

### "Database connection failed"
- Verify PostgreSQL is running: `pg_isready`
- Check DATABASE_URL format: `postgres://user:pass@host:port/dbname`
- Ensure database exists: `createdb analytics_portal`

### "Tableau embed not working"
- Verify Connected App credentials in Admin → Tableau
- Test connection in Admin UI
- Check Tableau Cloud CORS settings
- Ensure dashboard URL format is correct

### "SAML login fails"
- Verify callback URL matches deployment URL exactly
- Check certificate formatting (single line, no line breaks)
- Test SAML config in Admin UI before using

## 📚 Next Steps

Now that your portal is running:

1. **📖 Read Full Documentation**
   - [Deployment Guide](DEPLOYMENT.md) - Production deployment strategies
   - [Security Guide](SECURITY.md) - Best practices and encryption
   - [Database Schema](DATABASE_SCHEMA.md) - Database structure reference

2. **🎨 Customize Further**
   - [Portal Settings Guide](features/PORTAL_SETTINGS.md) - Advanced branding
   - Configure user roles and permissions
   - Set up dashboard thumbnails

3. **🚀 Deploy to Production**
   - Choose your platform: [Heroku](platforms/HEROKU.md) | [Docker](platforms/DOCKER.md)
   - Set up monitoring and backups
   - Configure SSL/HTTPS

4. **👥 Add Users**
   - Configure SAML IdP
   - Set up role mappings
   - Test user access

## 💬 Need Help?

- **Documentation**: Check the [docs/](../) directory
- **Common Issues**: See [Troubleshooting](#troubleshooting) above
- **Platform Guides**: [platforms/](platforms/) directory
- **GitHub Issues**: Report bugs or request features

## 🎉 Success!

You now have a fully functional Analytics Portal! Your users can:

- ✅ Login via SAML SSO
- ✅ View personalized dashboards based on their role
- ✅ Interact with embedded Tableau visualizations
- ✅ Track metrics with Tableau Pulse
- ✅ Customize their experience

**Happy analyzing! 📊**

---

**⏱️ Time to complete**: ~5 minutes
**Difficulty**: Beginner-friendly
**Platform**: Cross-platform (Heroku, Docker, Local, AWS, Azure, GCP)
