# Analytics Portal with Tableau Embedding

A white-label analytics portal that gives users a single place to browse, favorite, and consume Tableau dashboards and Tableau Pulse metrics across configured Tableau sites. Built with React, TypeScript, Node.js, Express, and PostgreSQL, the portal supports API calls via Unified Access Tokens (UATs), secure embedding with Tableau Connected Apps, enterprise SSO with SAML to Salesforce, admin-managed branding, and role-aware access for both end users and administrators.

## 🎬 Demo

Watch the Tableau Analytics Portal user experience walkthrough below:

https://github.com/user-attachments/assets/b12b4115-bf36-4f17-884f-554b1e534c30

## ✨ Key Features

- **🔐 Enterprise SSO**: SAML 2.0 authentication with Salesforce IdP support
- **📊 Tableau Integration**: Seamless dashboard and Pulse metric embedding using Connected Apps
- **👥 Role-Based Access**: Granular permissions per dashboard and user role
- **🎨 Dynamic Branding**: Customizable portal title and logo via Admin UI
- **⚙️ Admin Management**: Comprehensive admin interface for configuration
- **🔒 Data Security**: AES-256-GCM encryption for sensitive credentials
- **📱 Responsive Design**: Mobile-friendly interface built with Tailwind CSS
- **⚡ Production Ready**: Deployed and tested on Heroku, portable to any platform

## 👤 User Experience

This portal is designed to give users a single, branded entry point to Tableau analytics across one or more Tableau sites. Instead of navigating separately to dashboards and Tableau Pulse, users can discover content, save favorites, and return to the items they care about most from one place.

### End User Journey

1. **Sign In**
   - Users sign in through the configured authentication flow.
   - After login, they land in the portal shell with navigation for **Home**, **Dashboard Gallery**, and **Pulse Gallery**.
   - If the user is an administrator, they also see the **Admin** menu for setup and configuration.

2. **Land on Home**
   - If the user has not saved any favorites yet, the Home page acts as a welcome screen with clear entry points to:
     - **Dashboard Gallery**
     - **Pulse Gallery**
   - If the user already has favorites, Home becomes a personalized landing page titled **My Dashboards / Pulse Metrics**.

3. **Browse Dashboards**
   - In **Dashboard Gallery**, the user first selects a Tableau site.
   - The portal then loads available workbooks for that site.
   - Users can:
     - search workbooks
     - expand a workbook to view its available views
     - preview dashboards
     - click into a dashboard for full embedded viewing
     - add or remove dashboard views from favorites using the star icon

4. **Browse Pulse Metrics**
   - In **Pulse Gallery**, the user selects a Tableau site and can search available Pulse metric definitions.
   - Each metric tile helps the user understand what the metric represents before expanding it.
   - Users can:
     - explore Pulse metric definitions
     - expand a definition to see available metrics
     - subscribe or unsubscribe to metrics
     - add metrics to their favorites for quicker access later

5. **Return to a Personalized Home Page**
   - Favorited dashboard views and Pulse metric subscriptions are surfaced on the Home page.
   - Dashboard favorites and Pulse favorites are grouped in a sidebar for quick access.
   - This gives the user a lightweight “analytics hub” experience instead of forcing them to search every time.

6. **View Dashboards in Context**
   - When a user opens a dashboard, it is rendered inside the portal using Tableau Embedding API and Connected Apps authentication.
   - The embedded view is sized to fit the page and can also be added to or removed from favorites directly.

### Admin Experience

Administrators have access to a dedicated setup and management area in the portal. From the Admin menu, they can configure:

- encryption key setup
- SAML settings
- Tableau settings
- user access
- portal branding and title
- password management

This allows administrators to tailor the portal for their own environment while keeping the end-user experience simple and business-friendly.

### Why This Experience Matters

The portal is not just a technical embedding sample. It is a reusable experience layer for Tableau that helps administrators demonstrate how to:

- Create a branded analytics front door
- Unify dashboards and Pulse metrics in one place
- Support multi-site Tableau scenarios
- Give users a favorites-based, self-service experience
- Separate administrator setup from day-to-day user consumption

## 🚀 Quick Start

Choose your deployment platform:

- **[Local Development Setup](docs/platforms/LOCAL.md)** - Run on your machine in minutes
- **[Heroku Deployment](docs/platforms/HEROKU.md)** - One-click deploy to Heroku
- **[Docker Deployment](docs/platforms/DOCKER.md)** - Containerized deployment
- **[Quick Start Guide](docs/QUICK_START.md)** - General setup overview

## 📋 Prerequisites

- **Node.js** >= 18.0.0
- **PostgreSQL** >= 12
- **Tableau Cloud** account with Connected App credentials
- **SAML IdP** (Okta, OneLogin, Azure AD, etc.) for SSO

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     Frontend (React)                        │
│  • Home Dashboard View                                      │
│  • Tableau Embedded Analytics                               │
│  • Tableau Pulse Metrics                                    │
│  • Admin Configuration UI                                   │
└─────────────────────┬───────────────────────────────────────┘
                      │
┌─────────────────────▼───────────────────────────────────────┐
│                  Backend (Node.js/Express)                  │
│  • REST API                                                 │
│  • SAML Authentication Middleware                           │
│  • Tableau Connected App JWT Generation                     │
│  • Role-Based Access Control                                │
└─────────────────────┬───────────────────────────────────────┘
                      │
┌─────────────────────▼───────────────────────────────────────┐
│              PostgreSQL Database                            │
│  • User Management                                          │
│  • Dashboard Registry                                       │
│  • SAML/Tableau Config                                      │
│  • Encrypted Credentials                                    │
└─────────────────────────────────────────────────────────────┘
```

## 📦 Tech Stack

**Frontend:**
- React 18 + TypeScript
- Vite (build tool)
- Tailwind CSS
- Tableau Embedding API v3
- Axios (HTTP client)

**Backend:**
- Node.js + Express
- TypeScript
- Passport.js (SAML authentication)
- express-session (session management)
- pg (PostgreSQL client)

**Database:**
- PostgreSQL 12+
- Connection pooling
- Encrypted credential storage

## 🔧 Configuration

### Required Environment Variables

| Variable | Description | Example |
|----------|-------------|---------|
| `DATABASE_URL` | PostgreSQL connection string | `postgres://user:pass@localhost:5432/dbname` |
| `ENCRYPTION_KEY` | 64-char hex key for credential encryption | `d3a2f6ef3be1092b6f51f8472f36e158fead...` |

### Optional Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `NODE_ENV` | Environment mode | `production` |
| `PORT` | Server port | `3000` |

**🔐 Security Note**: Never commit `.env` files or encryption keys to version control. See [Security Guide](docs/SECURITY.md) for best practices.

## 📖 Documentation

### Getting Started
- [Quick Start Guide](docs/QUICK_START.md) - 5-minute setup overview
- [Setup Checklist](docs/SETUP_CHECKLIST.md) - Comprehensive deployment checklist

### Platform-Specific Guides
- [Local Development](docs/platforms/LOCAL.md) - Development environment setup
- [Heroku](docs/platforms/HEROKU.md) - Deploy to Heroku platform
- [Docker](docs/platforms/DOCKER.md) - Containerized deployment

### Features & Configuration
- [Security & Encryption](docs/SECURITY.md) - Encryption key setup and best practices
- [Deployment Guide](docs/DEPLOYMENT.md) - Production deployment strategies

## 🔐 Initial Setup

1. **Generate Encryption Key**
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

2. **Set Environment Variables**
   ```bash
   export ENCRYPTION_KEY=<your-generated-key>
   export DATABASE_URL=<your-database-url>
   ```
   Note: `DATABASE_URL` requres SSL for `NODE_ENV=production`

## 🛠️ Development

```bash
export NODE_ENV=development
```

1. ### Install Dependencies

```bash
npm install
```

2. ### Build Project

```bash
npm run build
```

3. ### Start Backend Server

```bash
npm run dev
```

Database migrations will run automatically on server startup.

4. ### Start Frontend Server

```bash
cd client && npm run dev
```

The application will be available at `http://localhost:3000` (backend) and `http://localhost:5173` (frontend).

## 🏭 Production

```bash
export NODE_ENV=production
npm run build
npm start
```

## 🌐 Admin Web Interface

1. **Access Admin UI**
   - Navigate to `/admin-login`
   - Default credentials: `admin` / `admin123`
   - **⚠️ Change immediately after first login**

2. **Configure Integrations**
   - **Tableau Settings**: Set Connected App credentials
   - **SAML Settings**: Configure your IdP
   - **Portal Settings**: Customize branding and title

## 🎨 Admin Features
- **👥 Users**: View and manage user access
- **⚙️ Tableau Config**: Connected App credentials and authentication
- **🔐 SAML Config**: SSO identity provider settings
- **🎨 Portal Settings**: Customize portal title, logo, and branding
- **🔑 Encryption Key**: Setup and verify encryption configuration

## 🛠️ Hands-on Tutorial

This tutorial [here](https://quip.com/MSEHA5gsPbGP) gives you hands-on exposure to key implementation patterns that are highly relevant in real custom projects. You will see how Tableau REST API can be used to retrieve and organize content dynamically, how Tableau Embedding can be used to surface dashboards seamlessly inside a custom web application, and how authentication and site-specific configuration can be managed in a structured way. In other words, it helps you move from simply knowing Tableau features to understanding how to operationalize them in a modern portal experience.

Just as importantly, the tutorial provides a reusable design pattern for unified access across one or more Tableau sites. You can learn how to configure site and pod information, support user-specific assignments, and create a curated analytics experience that feels simple for end users while still being flexible for administrators. This makes the project valuable not only as a learning exercise, but also as a reference architecture that can accelerate partner demos, prototypes, and customer solutions.

## 🧪 Testing

Run the test suite:

```bash
npm test
```

## 📊 Database Tables

The application uses the following PostgreSQL tables:

| Table | Purpose |
|-------|---------|
| `users` | User accounts from SAML authentication |
| `admin_users` | Admin access control |
| `dashboards` | Tableau dashboard registry |
| `permissions` | Role-based dashboard access |
| `saml_config` | SAML SSO configuration |
| `tableau_config` | Tableau Connected App credentials |
| `portal_settings` | Portal branding and customization |
| `user_preferences` | User-specific settings |
| `favorite_dashboards` | User dashboard favorites |
| `session` | Express session storage |

## 🔒 Security Features

- **AES-256-GCM Encryption**: All sensitive credentials encrypted at rest
- **SAML 2.0 SSO**: Enterprise-grade authentication
- **Session Management**: Secure, database-backed sessions
- **CSRF Protection**: Built into admin routes
- **Role-Based Access Control**: Granular permissions per resource
- **Secure Headers**: Helmet.js for HTTP security headers

## 🌐 Deployment

The application is designed to be platform-agnostic and can be deployed to:

- ✅ **Heroku** - [Deployment Guide](docs/platforms/HEROKU.md)
- ✅ **Docker** - [Deployment Guide](docs/platforms/DOCKER.md)
- ✅ **AWS** (Elastic Beanstalk, ECS, Lambda)
- ✅ **Google Cloud** (Cloud Run, App Engine)
- ✅ **Azure** (App Service)
- ✅ **Kubernetes** - Standard Node.js deployment
- ✅ **Traditional Servers** - PM2 or systemd

See [Deployment Guide](docs/DEPLOYMENT.md) for platform-specific instructions.

## 🐛 Troubleshooting

### Common Issues

**"ENCRYPTION_KEY not set" error**
- Generate a key: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
- Set it: `export ENCRYPTION_KEY=<your-key>`
- See [Security Guide](docs/SECURITY.md) for details

**Database connection fails**
- Verify `DATABASE_URL` is set correctly
- Check PostgreSQL is running
- Ensure migrations have been run

**SAML login fails**
- Verify callback URL matches your deployment URL
- Check SAML certificate formatting (must be single-line with proper escaping)
- Test SAML config in Admin UI before use

**Tableau embed fails**
- Verify Connected App credentials in Admin → Tableau
- Check that dashboard URLs use correct format

## 💬 Support

- **Documentation**: Check the [docs/](docs/) directory

---

**Built with ❤️ using Tableau, React, and Node.js**