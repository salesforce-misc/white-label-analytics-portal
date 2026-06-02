# Security Guide

This document provides comprehensive security guidance for deploying and operating the Analytics Portal in production environments.

## 📋 Table of Contents

- [Overview](#overview)
- [Encryption Key Setup](#encryption-key-setup)
- [Data Encryption](#data-encryption)
- [Authentication & Authorization](#authentication--authorization)
- [Network Security](#network-security)
- [Database Security](#database-security)
- [Application Security](#application-security)
- [Secrets Management](#secrets-management)
- [Security Checklist](#security-checklist)
- [Incident Response](#incident-response)

## Overview

The Analytics Portal implements multiple layers of security to protect sensitive data and user access:

- **🔐 AES-256-GCM Encryption**: All sensitive credentials encrypted at rest
- **🔑 SAML 2.0 SSO**: Enterprise-grade authentication
- **👤 Role-Based Access Control**: Granular permissions per resource
- **🛡️ Security Headers**: Helmet.js for HTTP security
- **🔒 Secure Sessions**: Database-backed with secure cookies
- **📝 Audit Logging**: Track sensitive operations

## Encryption Key Setup

### What is the Encryption Key?

The `ENCRYPTION_KEY` is a 64-character hexadecimal string (32 bytes) used for AES-256-GCM encryption of sensitive data including:

- Tableau Connected App credentials (Secret ID, Secret Key)
- Personal Access Tokens (PATs)
- Other sensitive configuration data

### Security Properties

- **Algorithm**: AES-256-GCM (Advanced Encryption Standard with Galois/Counter Mode)
- **Key Size**: 256 bits (32 bytes, 64 hex characters)
- **Authentication**: Built-in authentication tag prevents tampering
- **Initialization Vector**: Random IV per encryption ensures unique ciphertexts

### Generating an Encryption Key

**Method 1: Command Line (Recommended)**

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Output example:
```
d3a2f6ef3be1092b6f51f8472f36e158fead3fc0401fe50355bb2a0a843e14bc
```

**Method 2: Admin UI**

1. Navigate to: `/admin/encryption-key`
2. Click **"Generate New Key"**
3. Copy the generated key
4. Set it as an environment variable

**Method 3: Python**

```python
import secrets
print(secrets.token_hex(32))
```

**Method 4: OpenSSL**

```bash
openssl rand -hex 32
```

### Setting the Encryption Key

**⚠️ CRITICAL**: Set the encryption key BEFORE saving any sensitive data. Changing it later will make existing encrypted data unrecoverable.

#### Heroku

```bash
heroku config:set ENCRYPTION_KEY=<your-generated-key> --app your-app-name
```

#### Docker

Add to `.env` file:
```bash
ENCRYPTION_KEY=d3a2f6ef3be1092b6f51f8472f36e158fead3fc0401fe50355bb2a0a843e14bc
```

Or in `docker-compose.yml`:
```yaml
services:
  app:
    environment:
      - ENCRYPTION_KEY=d3a2f6ef3be1092b6f51f8472f36e158fead3fc0401fe50355bb2a0a843e14bc
```

#### AWS Elastic Beanstalk

```bash
eb setenv ENCRYPTION_KEY=<your-generated-key>
```

#### Kubernetes

Create a secret:
```bash
kubectl create secret generic app-secrets \
  --from-literal=encryption-key=<your-generated-key>
```

Reference in deployment:
```yaml
env:
  - name: ENCRYPTION_KEY
    valueFrom:
      secretKeyRef:
        name: app-secrets
        key: encryption-key
```

#### Traditional Server

Add to `/etc/environment`:
```bash
ENCRYPTION_KEY=d3a2f6ef3be1092b6f51f8472f36e158fead3fc0401fe50355bb2a0a843e14bc
```

Or export in shell profile (`~/.bashrc` or `~/.bash_profile`):
```bash
export ENCRYPTION_KEY=d3a2f6ef3be1092b6f51f8472f36e158fead3fc0401fe50355bb2a0a843e14bc
```

### Verification

Check that the key is set correctly:

1. Navigate to: `/admin/encryption-key`
2. Status should show: **"Encryption Key Configured ✓"** (green)
3. Key length should be: **64 characters**

### Security Best Practices

#### ✅ DO:

1. **Generate unique keys per environment**
   - Production: Unique key
   - Staging: Different unique key
   - Development: Different unique key
   - Never reuse keys across environments

2. **Back up the key securely**
   - Store in password manager (1Password, LastPass, Bitwarden)
   - Store in secret management service (AWS Secrets Manager, Azure Key Vault)
   - Document the location of backups
   - Test backup retrieval process

3. **Set key BEFORE first use**
   - Configure on new deployments before saving any data
   - Run migrations before setting credentials

4. **Restrict access**
   - Limit who can view/modify environment variables
   - Use IAM policies to control access
   - Audit access logs regularly

5. **Rotate periodically** (advanced)
   - Plan rotation strategy for long-lived systems
   - Requires decryption with old key → re-encryption with new key
   - Test rotation process in staging first

#### ❌ DON'T:

1. **Never commit keys to version control**
   - Add `.env` to `.gitignore`
   - Never include keys in code or config files
   - Use environment variables only

2. **Never share keys insecurely**
   - Don't send via email or Slack
   - Don't share across environments
   - Don't store in plaintext documents

3. **Never change keys after encrypting data**
   - Changing key makes existing data unrecoverable
   - If you must change, decrypt → change → re-encrypt

4. **Never use weak keys**
   - Always use cryptographically secure random generation
   - Don't use passwords or passphrases as keys
   - Don't use short or predictable keys

## Data Encryption

### What Gets Encrypted

The following data is automatically encrypted in the database:

| Data Type | Table | Column | Purpose |
|-----------|-------|--------|---------|
| Tableau Secret ID | `tableau_config` | `secret_id` | Connected App authentication |
| Tableau Secret Key | `tableau_config` | `secret_key` | Connected App authentication |
| Personal Access Tokens | `tableau_config` | `pat_token` | Alternative auth method |

### Encryption Format

Encrypted data is stored in the format:
```
<iv>:<authTag>:<encryptedData>
```

- **IV**: Initialization Vector (random per encryption)
- **authTag**: Authentication tag for integrity verification
- **encryptedData**: The encrypted payload

Example:
```
f5a8d9c2e3b1a7f6d4c2e8b3:a1b2c3d4e5f6a7b8c9d0e1f2:d3e4f5a6b7c8d9e0f1a2b3c4...
```

### Encryption Service

The `CryptoService` class handles all encryption/decryption:

```typescript
// Encrypt data
const encrypted = CryptoService.encrypt('sensitive-data');

// Decrypt data
const decrypted = CryptoService.decrypt(encrypted);
```

**Key Features:**
- Uses Node.js built-in `crypto` module
- AES-256-GCM authenticated encryption
- Random IV per operation
- Automatic authentication tag validation
- Constant-time comparison (prevents timing attacks)

### What Happens Without Encryption Key?

If `ENCRYPTION_KEY` is not set, you'll encounter errors when:

- Saving Tableau Connected App credentials
- Performing TCM Bootstrap authentication
- Accessing any encrypted configuration

**Error Message:**
```
ENCRYPTION_KEY environment variable not set
```

**Resolution:**
1. Generate a key (see [Generating an Encryption Key](#generating-an-encryption-key))
2. Set as environment variable
3. Restart application
4. Verify in Admin → Setup Encryption Key

## Authentication & Authorization

### SAML 2.0 SSO

The portal enforces enterprise SSO using SAML 2.0:

**Supported Identity Providers:**
- Okta
- OneLogin
- Azure Active Directory
- Google Workspace
- Ping Identity
- Auth0
- Any SAML 2.0 compliant IdP

**Security Features:**
- XML signature validation
- Certificate-based trust
- Signed assertions
- Assertion replay protection
- Audience restriction validation

**Configuration:**

1. Navigate to: **Admin → SAML**
2. Configure:
   - **Entry Point**: IdP SSO URL
   - **Issuer**: Entity ID
   - **Certificate**: X.509 certificate (single-line format)
   - **Callback URL**: Your app's callback endpoint

3. Test configuration before enabling

**Certificate Format:**

The X.509 certificate must be in single-line format without line breaks:

```text
MIIDXTCCAkWgAwIBAgIJAKL...rest-of-cert...==
```

Not multi-line:
```text
-----BEGIN CERTIFICATE-----
MIIDXTCCAkWgAwIBAgIJAKL
...
-----END CERTIFICATE-----
```

### Role-Based Access Control (RBAC)

**User Roles:**

Users are assigned roles via SAML attributes:

| Role | Access Level | Permissions |
|------|--------------|-------------|
| `admin` | Full access | All dashboards + admin panel |
| `manager` | Read/write | Assigned dashboards + user features |
| `analyst` | Read-only | Assigned dashboards |
| `viewer` | Limited | Public dashboards only |

**Configuring Permissions:**

1. Navigate to: **Admin → Dashboards**
2. For each dashboard, set which roles can access it
3. Changes take effect immediately

**Authorization Flow:**

```
User Login (SAML)
    ↓
Role extracted from SAML assertion
    ↓
User record created/updated with role
    ↓
Dashboard permissions checked against role
    ↓
User sees only authorized dashboards
```

### Admin Access

Admin panel access requires:

1. **User account** in `users` table
2. **Admin privileges** in `admin_users` table
3. **Valid session**

**Granting Admin Access:**

```sql
-- From psql
INSERT INTO admin_users (user_id)
SELECT id FROM users WHERE email = 'admin@company.com';
```

**Default Admin:**

- Username: `admin`
- Password: `admin123`
- **⚠️ CHANGE IMMEDIATELY IN PRODUCTION**

### Session Management

**Session Configuration:**
- **Store**: PostgreSQL (`session` table)
- **Duration**: 24 hours
- **Cookie**: `httpOnly`, `secure` (HTTPS only)
- **SameSite**: `lax` (CSRF protection)

**Session Security:**
```javascript
{
  secret: process.env.SESSION_SECRET || randomBytes(32),
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: process.env.NODE_ENV === 'production', // HTTPS only
    httpOnly: true, // Prevent XSS
    maxAge: 24 * 60 * 60 * 1000, // 24 hours
    sameSite: 'lax' // CSRF protection
  }
}
```

**Session Cleanup:**

Old sessions are automatically cleaned up by PostgreSQL. To manually clean:

```sql
DELETE FROM session WHERE expire < NOW();
```

## Network Security

### HTTPS/TLS

**⚠️ CRITICAL**: Always use HTTPS in production.

**Heroku:** SSL is automatic
**Docker:** Use reverse proxy (nginx, Traefik)
**AWS/Azure/GCP:** Use built-in SSL termination

**Force HTTPS:**

The application automatically redirects HTTP → HTTPS in production mode.

### CORS Configuration

Cross-Origin Resource Sharing is configured for Tableau embedding:

```javascript
app.use(cors({
  origin: process.env.CORS_ORIGINS?.split(',') || '*',
  credentials: true
}));
```

**Production Setup:**

```bash
export CORS_ORIGINS=https://yourdomain.com,https://prod-useast-a.online.tableau.com
```

### Security Headers

Helmet.js provides security headers:

```javascript
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "https://prod-useast-a.online.tableau.com"],
      frameSrc: ["'self'", "https://*.online.tableau.com"]
    }
  }
}));
```

**Headers Applied:**
- `Strict-Transport-Security` (HSTS)
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: SAMEORIGIN`
- `X-XSS-Protection: 1; mode=block`
- `Content-Security-Policy`

## Database Security

### Connection Security

**Always use SSL:**

```bash
DATABASE_URL=postgres://user:pass@host:5432/db?ssl=true&sslmode=require
```

**SSL Modes:**
- `require`: Requires SSL (recommended)
- `verify-ca`: Verify CA certificate
- `verify-full`: Verify hostname

### Access Control

**Firewall Rules:**

Restrict database access to application IP addresses only:

```bash
# Example: AWS Security Group
aws ec2 authorize-security-group-ingress \
  --group-id sg-xxxxx \
  --protocol tcp \
  --port 5432 \
  --source-group sg-yyyyy  # App security group
```

**Database User Permissions:**

Use least privilege:

```sql
-- Create app-specific user
CREATE USER analytics_app WITH PASSWORD 'strong-random-password';

-- Grant only required permissions
GRANT CONNECT ON DATABASE analytics_portal TO analytics_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO analytics_app;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO analytics_app;

-- Revoke unnecessary permissions
REVOKE CREATE ON SCHEMA public FROM analytics_app;
```

### Backup Security

**Backup Strategy:**
- Automated daily backups
- Retention: 30 days minimum
- Encrypted at rest
- Test restore monthly

**Backup Encryption:**

```bash
# Encrypted backup
pg_dump $DATABASE_URL | openssl aes-256-cbc -salt -out backup.sql.enc

# Restore
openssl aes-256-cbc -d -in backup.sql.enc | psql $DATABASE_URL
```

## Application Security

### Input Validation

**SQL Injection Prevention:**

All queries use parameterized statements:

```typescript
// ✅ Safe
const result = await pool.query(
  'SELECT * FROM users WHERE email = $1',
  [email]
);

// ❌ Unsafe (never do this)
const result = await pool.query(
  `SELECT * FROM users WHERE email = '${email}'`
);
```

**XSS Prevention:**

React automatically escapes output. For rare cases needing HTML:

```typescript
// Use DOMPurify to sanitize
import DOMPurify from 'dompurify';
const clean = DOMPurify.sanitize(dirty);
```

### Dependency Security

**Audit regularly:**

```bash
# Check for vulnerabilities
npm audit

# Fix automatically
npm audit fix

# Check for outdated packages
npm outdated
```

**Update strategy:**
- Security patches: Apply immediately
- Minor updates: Weekly review
- Major updates: Quarterly with testing

### Rate Limiting

Implement rate limiting on sensitive endpoints:

```javascript
import rateLimit from 'express-rate-limit';

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // 5 requests per window
  message: 'Too many login attempts, please try again later'
});

app.post('/api/login', loginLimiter, loginHandler);
```

## Secrets Management

### Environment Variables

**Development (.env file):**

```bash
# .env
DATABASE_URL=postgres://localhost:5432/analytics_dev
ENCRYPTION_KEY=dev-key-here-not-for-production
NODE_ENV=development
```

**Add to .gitignore:**

```gitignore
.env
.env.local
.env.*.local
```

### Secret Management Services

**AWS Secrets Manager:**

```bash
# Store secret
aws secretsmanager create-secret \
  --name analytics-portal/encryption-key \
  --secret-string "d3a2f6ef3be1092b..."

# Retrieve in application
aws secretsmanager get-secret-value \
  --secret-id analytics-portal/encryption-key \
  --query SecretString --output text
```

**Azure Key Vault:**

```bash
# Store secret
az keyvault secret set \
  --vault-name my-vault \
  --name encryption-key \
  --value "d3a2f6ef3be1092b..."

# Retrieve
az keyvault secret show \
  --vault-name my-vault \
  --name encryption-key \
  --query value --output tsv
```

**HashiCorp Vault:**

```bash
# Write secret
vault kv put secret/analytics-portal \
  encryption_key="d3a2f6ef3be1092b..."

# Read secret
vault kv get -field=encryption_key secret/analytics-portal
```

### Credential Rotation

**Encryption Key Rotation (Advanced):**

```typescript
// 1. Add new key to environment
process.env.ENCRYPTION_KEY_NEW = 'new-key-here';

// 2. Decrypt with old, encrypt with new
const oldEncrypted = await getEncryptedData();
const decrypted = CryptoService.decrypt(oldEncrypted, process.env.ENCRYPTION_KEY);
const newEncrypted = CryptoService.encrypt(decrypted, process.env.ENCRYPTION_KEY_NEW);
await saveEncryptedData(newEncrypted);

// 3. Replace old key with new
process.env.ENCRYPTION_KEY = process.env.ENCRYPTION_KEY_NEW;
```

## Security Checklist

Use this checklist before going to production:

### Pre-Launch

- [ ] Change default admin password
- [ ] Generate unique encryption key for production
- [ ] Enable HTTPS/SSL on all endpoints
- [ ] Configure SAML SSO with production IdP
- [ ] Set secure session cookies (`secure: true`)
- [ ] Enable database SSL connection
- [ ] Restrict database firewall to app IPs only
- [ ] Remove development/test users
- [ ] Review and set CORS origins
- [ ] Configure security headers (Helmet.js)
- [ ] Enable automated database backups
- [ ] Set up monitoring and alerting
- [ ] Document incident response procedures

### Post-Launch

- [ ] Monitor application logs for security events
- [ ] Run `npm audit` weekly
- [ ] Test backup restore process monthly
- [ ] Review user access quarterly
- [ ] Audit admin access logs
- [ ] Update dependencies regularly
- [ ] Review SAML certificate expiration dates
- [ ] Test disaster recovery procedures

### Ongoing

- [ ] Security patches applied within 7 days
- [ ] Quarterly penetration testing
- [ ] Annual security audit
- [ ] User security awareness training
- [ ] Incident response drills

## Incident Response

### Security Incident Types

1. **Unauthorized Access Attempt**
   - Multiple failed login attempts
   - Access from unusual locations

2. **Data Breach**
   - Unauthorized access to sensitive data
   - Data exfiltration

3. **Service Disruption**
   - DDoS attacks
   - Resource exhaustion

### Response Procedure

**1. Detect**
- Monitor logs for suspicious activity
- Set up alerts for anomalies

**2. Contain**
- Disable compromised accounts
- Block malicious IP addresses
- Isolate affected systems

**3. Investigate**
- Collect logs and evidence
- Identify attack vector
- Assess scope of impact

**4. Remediate**
- Patch vulnerabilities
- Reset compromised credentials
- Update security controls

**5. Recover**
- Restore from clean backups
- Verify system integrity
- Resume normal operations

**6. Document**
- Write incident report
- Update response procedures
- Conduct post-mortem

### Emergency Contacts

Document key contacts:

- **Security Team Lead**: [Name, Email, Phone]
- **Database Administrator**: [Name, Email, Phone]
- **Hosting Provider Support**: [Email, Phone, Account ID]
- **Legal/Compliance**: [Name, Email, Phone]

## Security Resources

- **OWASP Top 10**: https://owasp.org/www-project-top-ten/
- **Node.js Security Best Practices**: https://nodejs.org/en/docs/guides/security/
- **PostgreSQL Security**: https://www.postgresql.org/docs/current/security.html
- **SAML 2.0 Specification**: https://www.oasis-open.org/committees/security/

---

**🔒 Security is an ongoing process, not a one-time task. Stay vigilant!**

**📚 Related Documentation:**
- [Deployment Guide](DEPLOYMENT.md)
- [Quick Start](QUICK_START.md)
- [Database Schema](DATABASE_SCHEMA.md)
