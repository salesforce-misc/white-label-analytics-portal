# Deployment Guide

This guide covers production deployment strategies for the Analytics Portal across various platforms and environments.

## 📋 Table of Contents

- [Overview](#overview)
- [Pre-Deployment Checklist](#pre-deployment-checklist)
- [Platform Options](#platform-options)
- [Environment Variables](#environment-variables)
- [Database Setup](#database-setup)
- [Security Hardening](#security-hardening)
- [Post-Deployment Verification](#post-deployment-verification)
- [Rollback Strategy](#rollback-strategy)
- [Monitoring](#monitoring)

## Overview

The Analytics Portal is built as a cloud-native, twelve-factor application and can be deployed to any platform that supports Node.js and PostgreSQL:

- ✅ **PaaS**: Heroku, Google App Engine, Azure App Service
- ✅ **Containers**: Docker, Kubernetes, AWS ECS/Fargate
- ✅ **Serverless**: AWS Lambda (with adapter)
- ✅ **Traditional**: VPS, dedicated servers with PM2/systemd

## Pre-Deployment Checklist

Before deploying to production, ensure:

### ✅ Code Preparation
- [ ] All code committed to version control
- [ ] `.env` file is in `.gitignore`
- [ ] Production dependencies are locked (`package-lock.json`)
- [ ] Build succeeds locally: `npm run build`
- [ ] Tests pass: `npm test`

### ✅ Infrastructure
- [ ] PostgreSQL database provisioned (12+)
- [ ] Database connection string obtained
- [ ] SSL/TLS certificate for custom domain (if applicable)
- [ ] CDN configured (optional, for static assets)

### ✅ Credentials
- [ ] Encryption key generated (64 hex characters)
- [ ] Tableau Connected App credentials obtained
- [ ] SAML IdP configured and tested
- [ ] Admin password changed from default

### ✅ Configuration
- [ ] Environment variables documented
- [ ] Backup strategy planned
- [ ] Monitoring tools selected
- [ ] Team access permissions configured

## Platform Options

Choose the deployment platform that best fits your needs:

### 🚀 Heroku (Recommended for Quick Start)

**Pros:**
- Zero infrastructure management
- Built-in PostgreSQL add-on
- Automatic SSL certificates
- Git-based deployment
- Review apps for pull requests

**Cons:**
- Higher cost at scale
- Cold start latency on free/hobby dynos

**📖 Full Guide**: [Heroku Deployment](platforms/HEROKU.md)

### 🐳 Docker (Recommended for Flexibility)

**Pros:**
- Consistent across environments
- Easy local development
- Works on any container orchestrator
- Simple scaling

**Cons:**
- Requires container registry
- Need to manage database separately

**📖 Full Guide**: [Docker Deployment](platforms/DOCKER.md)

### ☁️ AWS Elastic Beanstalk

**Pros:**
- Managed platform with AWS integration
- Auto-scaling out of the box
- Load balancer included
- Multiple deployment strategies

**Setup:**
```bash
# Install EB CLI
pip install awsebcli

# Initialize
eb init -p node.js-18 analytics-portal

# Create environment with PostgreSQL RDS
eb create production --database.engine postgres

# Deploy
eb deploy
```

**Environment Variables:**
```bash
eb setenv ENCRYPTION_KEY=<your-key>
eb setenv NODE_ENV=production
```

### ☁️ Google Cloud Run

**Pros:**
- Serverless container platform
- Pay-per-request pricing
- Automatic HTTPS
- Fast cold starts

**Setup:**
```bash
# Build and push container
gcloud builds submit --tag gcr.io/PROJECT_ID/analytics-portal

# Deploy
gcloud run deploy analytics-portal \
  --image gcr.io/PROJECT_ID/analytics-portal \
  --platform managed \
  --region us-central1 \
  --set-env-vars ENCRYPTION_KEY=<key>,DATABASE_URL=<url>
```

### ☁️ Azure App Service

**Pros:**
- Integrated with Azure ecosystem
- Deployment slots for staging
- Built-in auth options
- Application Insights monitoring

**Setup:**
```bash
# Create app
az webapp create --name analytics-portal \
  --resource-group myResourceGroup \
  --plan myAppServicePlan \
  --runtime "NODE|18-lts"

# Configure environment
az webapp config appsettings set \
  --name analytics-portal \
  --resource-group myResourceGroup \
  --settings ENCRYPTION_KEY=<key> DATABASE_URL=<url>

# Deploy
az webapp deployment source config-local-git \
  --name analytics-portal \
  --resource-group myResourceGroup
```

### ⚓ Kubernetes

**Pros:**
- Ultimate flexibility and control
- Advanced deployment strategies
- Multi-cloud portable
- Horizontal pod autoscaling

**Setup:**
```yaml
# deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: analytics-portal
spec:
  replicas: 3
  template:
    spec:
      containers:
      - name: analytics-portal
        image: your-registry/analytics-portal:latest
        env:
        - name: DATABASE_URL
          valueFrom:
            secretKeyRef:
              name: db-credentials
              key: url
        - name: ENCRYPTION_KEY
          valueFrom:
            secretKeyRef:
              name: app-secrets
              key: encryption-key
```

### 🖥️ Traditional Server (VPS/Dedicated)

**Pros:**
- Full control
- Predictable costs
- No vendor lock-in

**Setup:**
```bash
# Install Node.js
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs postgresql

# Clone and build
git clone <repo-url>
cd analytics-portal
npm install
npm run build

# Setup with PM2
npm install -g pm2
pm2 start dist/src/server.js --name analytics-portal

# Persist on reboot
pm2 startup
pm2 save
```

## Environment Variables

### Required Variables

| Variable | Description | Example |
|----------|-------------|---------|
| `DATABASE_URL` | PostgreSQL connection string (with SSL) | `postgres://user:pass@host:5432/db?ssl=true` |
| `ENCRYPTION_KEY` | 64-character hex key for AES-256-GCM encryption | Generated via `crypto.randomBytes(32).toString('hex')` |

### Optional Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `NODE_ENV` | Environment mode | `production` |
| `PORT` | Application port | `3000` |
| `SESSION_SECRET` | Express session secret | Auto-generated |
| `LOG_LEVEL` | Logging verbosity | `info` |

### Setting Environment Variables by Platform

**Heroku:**
```bash
heroku config:set ENCRYPTION_KEY=<key> --app app-name
```

**Docker:**
```bash
# .env file
ENCRYPTION_KEY=d3a2f6ef3be1092b6f51f8472f36e158fead3fc0401fe50355bb2a0a843e14bc
DATABASE_URL=postgres://user:pass@postgres:5432/analytics
```

**AWS Elastic Beanstalk:**
```bash
eb setenv ENCRYPTION_KEY=<key>
```

**Kubernetes:**
```bash
kubectl create secret generic app-secrets \
  --from-literal=encryption-key=<key>
```

**Traditional Server:**
```bash
# /etc/environment or ~/.bashrc
export ENCRYPTION_KEY=<key>
export DATABASE_URL=<url>
```

## Database Setup

### Step 1: Provision PostgreSQL

Ensure you have PostgreSQL 12 or higher with the following specs:

**Minimum Requirements:**
- **Version**: PostgreSQL 12+
- **Storage**: 10GB (scales with user data)
- **Memory**: 1GB+ RAM
- **Connections**: 20+ concurrent connections

**Recommended for Production:**
- **Storage**: 50GB+ with automatic backups
- **Memory**: 4GB+ RAM
- **Connections**: 100+ pooled connections
- **High Availability**: Multi-AZ or replica set

### Step 2: Configure SSL Connection

Always use SSL in production:

```javascript
// Included by default in DATABASE_URL format:
postgres://user:pass@host:5432/db?ssl=true&sslmode=require
```

### Step 3: Build Application

```bash
# Set environment
export DATABASE_URL=<your-production-database-url>
export NODE_ENV=production

# Build application
npm run build
```

Database migrations will run automatically when the application starts.

### Step 4: Verify Schema

```bash
# Connect to database
psql $DATABASE_URL

# List tables
\dt

# Expected tables:
# - users
# - admin_users
# - dashboards
# - permissions
# - saml_config
# - tableau_config
# - portal_settings
# - user_preferences
# - favorite_dashboards
# - session
```

## Security Hardening

### 🔐 Encryption Key Management

**Generate Unique Keys:**
```bash
# Production
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# Staging
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# Development
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

**Storage Best Practices:**
- ✅ Use environment variables (never hardcode)
- ✅ Store in password manager (1Password, LastPass)
- ✅ Use platform secret managers (AWS Secrets Manager, Azure Key Vault)
- ❌ Never commit to Git
- ❌ Never share keys between environments

### 🔒 Database Security

- ✅ Use SSL/TLS for all connections
- ✅ Restrict database access by IP (firewall rules)
- ✅ Use strong, unique passwords
- ✅ Enable automatic backups with point-in-time recovery
- ✅ Encrypt backups at rest

### 🌐 Application Security

- ✅ Use HTTPS only (redirect HTTP → HTTPS)
- ✅ Set secure session cookies: `secure: true, httpOnly: true`
- ✅ Implement rate limiting on auth endpoints
- ✅ Use Helmet.js for security headers (already included)
- ✅ Keep dependencies updated: `npm audit fix`

### 👤 Authentication Security

- ✅ Enforce SAML SSO in production
- ✅ Disable default admin credentials
- ✅ Implement MFA for admin users (via IdP)
- ✅ Set session timeout (default: 24 hours)
- ✅ Logout on browser close

## Post-Deployment Verification

After deploying, verify all systems:

### ✅ Health Checks

1. **Application Start**
   ```bash
   curl https://your-app-url/health
   # Expected: {"status": "ok"}
   ```

2. **Database Connection**
   - Check application logs for "Database connected successfully"
   - No migration errors

3. **Admin Access**
   - Navigate to `/admin/login`
   - Login with admin credentials
   - Access should be granted

### ✅ Feature Tests

1. **Tableau Integration**
   - Admin → Tableau Settings
   - Test Connection → Should succeed
   - Save credentials → Should save without errors

2. **SAML SSO**
   - Logout from admin
   - Navigate to `/login`
   - Should redirect to SAML IdP
   - Successful login should redirect to dashboard

3. **Dashboard Embedding**
   - Add a test dashboard in Admin → Dashboards
   - View home page as user
   - Dashboard should embed correctly

4. **Portal Branding**
   - Admin → Portal Settings
   - Update portal title
   - Upload logo
   - Verify changes reflect on all pages

### ✅ Performance Tests

```bash
# Basic load test
ab -n 1000 -c 10 https://your-app-url/

# Expected: < 500ms median response time
```

## Rollback Strategy

### Quick Rollback

**Heroku:**
```bash
heroku rollback --app app-name
```

**Docker:**
```bash
docker service update --rollback analytics-portal
```

**Kubernetes:**
```bash
kubectl rollout undo deployment/analytics-portal
```

### Database Rollback

If migrations fail:
```bash
# Restore from backup
pg_restore -d $DATABASE_URL backup.dump

# Or manually revert migrations
psql $DATABASE_URL < migrations/revert.sql
```

## Monitoring

### Application Logs

**Heroku:**
```bash
heroku logs --tail --app app-name
```

**Docker:**
```bash
docker logs -f analytics-portal
```

**Kubernetes:**
```bash
kubectl logs -f deployment/analytics-portal
```

### Key Metrics to Monitor

- **Uptime**: Target 99.9%
- **Response Time**: < 500ms p95
- **Error Rate**: < 1%
- **Database Connections**: < 80% of pool
- **Memory Usage**: < 80% of limit
- **CPU Usage**: < 70% average

### Monitoring Tools

**Free/Open Source:**
- Prometheus + Grafana
- ELK Stack (Elasticsearch, Logstash, Kibana)
- Heroku built-in metrics

**Commercial:**
- DataDog
- New Relic
- Application Insights (Azure)
- CloudWatch (AWS)

### Alerting Rules

Set up alerts for:
- ⚠️ Application down (5+ minutes)
- ⚠️ High error rate (> 5% for 10 minutes)
- ⚠️ Slow response time (> 2s p95 for 15 minutes)
- ⚠️ Database connection pool exhausted
- ⚠️ SSL certificate expiring (< 30 days)

## Backup Strategy

### Database Backups

**Automated:**
- Enable daily automated backups on your database provider
- Retain backups for 30 days minimum
- Test restore process monthly

**Manual:**
```bash
# Create backup
pg_dump $DATABASE_URL > backup-$(date +%Y%m%d).sql

# Restore backup
psql $DATABASE_URL < backup-20240101.sql
```

### Application Configuration

Backup these regularly:
- Environment variables (encrypted)
- SAML certificates
- Tableau Connected App credentials
- Portal branding assets

## Scaling Strategy

### Horizontal Scaling

**Heroku:**
```bash
heroku ps:scale web=5 --app app-name
```

**Kubernetes:**
```bash
kubectl scale deployment/analytics-portal --replicas=5
```

### Vertical Scaling

Increase dyno/instance size as needed:
- Start: 512MB RAM, 1 CPU
- Growth: 1GB RAM, 2 CPU
- Enterprise: 2GB+ RAM, 4+ CPU

### Database Scaling

- Enable connection pooling (PgBouncer)
- Add read replicas for analytics queries
- Upgrade to larger instance size
- Consider sharding for multi-tenant setups

## Troubleshooting

### Common Deployment Issues

**Build Fails:**
- Check Node.js version matches (18+)
- Verify `package-lock.json` is committed
- Run `npm ci` instead of `npm install`

**Database Connection Fails:**
- Verify DATABASE_URL format
- Check SSL is enabled: `?ssl=true`
- Verify firewall allows connection from app
- Check database credentials are correct

**Migrations Fail:**
- Check if tables already exist
- Verify PostgreSQL version (12+)
- Check user has CREATE TABLE permissions
- Review migration logs for specific errors

**Application Won't Start:**
- Check `PORT` environment variable
- Verify all required env vars are set
- Review application logs for errors
- Ensure database is accessible

## Next Steps

- ✅ Set up monitoring and alerting
- ✅ Configure automated backups
- ✅ Set up staging environment
- ✅ Document disaster recovery plan
- ✅ Schedule regular security audits

---

**📚 Related Documentation:**
- [Quick Start](QUICK_START.md)
- [Security Guide](SECURITY.md)
- [Heroku Deployment](platforms/HEROKU.md)
- [Docker Deployment](platforms/DOCKER.md)
- [Local Development](platforms/LOCAL.md)
