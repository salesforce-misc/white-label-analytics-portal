# Docker Deployment Guide

Deploy the Analytics Portal using Docker containers for consistent, portable deployments across any environment.

## 🎯 Overview

Docker containerization provides:

- ✅ Consistent environment across dev/staging/prod
- ✅ Easy local development setup
- ✅ Portable to any Docker host (AWS ECS, Azure Container Instances, GKE, etc.)
- ✅ Simple scaling with Docker Compose or orchestrators
- ✅ Isolated dependencies
- ✅ Quick rollback capability

## 📋 Prerequisites

Before you begin:

- ✅ [Docker](https://docs.docker.com/get-docker/) installed (20.10+)
- ✅ [Docker Compose](https://docs.docker.com/compose/install/) installed (v2.0+)
- ✅ Basic understanding of Docker concepts
- ✅ Tableau Connected App credentials (for full functionality)
- ✅ SAML IdP configured (optional for initial testing)

## 🚀 Quick Start with Docker Compose

### Step 1: Create Dockerfile

Create `Dockerfile` in your project root:

```dockerfile
# Dockerfile
FROM node:18-alpine

# Set working directory
WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci --only=production

# Copy application code
COPY . .

# Build TypeScript
RUN npm run build

# Expose port
EXPOSE 3000

# Set environment to production
ENV NODE_ENV=production

# Start application
CMD ["npm", "start"]
```

### Step 2: Create Docker Compose File

Create `docker-compose.yml` in your project root:

```yaml
version: '3.8'

services:
  # PostgreSQL Database
  postgres:
    image: postgres:15-alpine
    container_name: analytics-postgres
    environment:
      POSTGRES_DB: analytics_portal
      POSTGRES_USER: analytics_user
      POSTGRES_PASSWORD: secure_password_change_me
    volumes:
      - postgres_data:/var/lib/postgresql/data
    ports:
      - "5432:5432"
    networks:
      - analytics-network
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U analytics_user -d analytics_portal"]
      interval: 10s
      timeout: 5s
      retries: 5

  # Analytics Portal Application
  app:
    build: .
    container_name: analytics-portal
    environment:
      NODE_ENV: production
      PORT: 3000
      DATABASE_URL: postgres://analytics_user:secure_password_change_me@postgres:5432/analytics_portal?ssl=false
      ENCRYPTION_KEY: ${ENCRYPTION_KEY}
    ports:
      - "3000:3000"
    depends_on:
      postgres:
        condition: service_healthy
    networks:
      - analytics-network
    restart: unless-stopped

volumes:
  postgres_data:
    driver: local

networks:
  analytics-network:
    driver: bridge
```

### Step 3: Create Environment File

Create `.env` file (never commit this!):

```bash
# Generate encryption key first:
# node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

ENCRYPTION_KEY=d3a2f6ef3be1092b6f51f8472f36e158fead3fc0401fe50355bb2a0a843e14bc
```

### Step 4: Add .dockerignore

Create `.dockerignore` to exclude unnecessary files:

```
# .dockerignore
node_modules
npm-debug.log
.env
.env.local
.git
.gitignore
README.md
.vscode
.idea
dist
.claude
*.test.ts
*.spec.ts
coverage
```

### Step 5: Build and Start

```bash
# Build and start services
docker-compose up -d

# View logs
docker-compose logs -f

# Check status
docker-compose ps
```

**Output:**
```
Creating network "analytics-network" with driver "bridge"
Creating volume "analytics_postgres_data" with default driver
Creating analytics-postgres ... done
Creating analytics-portal   ... done
```

Database migrations will run automatically when the container starts.

### Step 6: Access Application

Open your browser to: `http://localhost:3000`

**Admin login:** `http://localhost:3000/admin-login`
- Username: `admin`
- Password: `admin123`

🎉 **Your application is now running in Docker!**

## 🔨 Docker Commands Reference

### Managing Containers

```bash
# Start services
docker-compose up -d

# Stop services
docker-compose down

# Stop and remove volumes
docker-compose down -v

# Restart services
docker-compose restart

# View logs
docker-compose logs -f app
docker-compose logs -f postgres

# Check status
docker-compose ps

# Execute command in container
docker-compose exec app bash
docker-compose exec postgres psql -U analytics_user -d analytics_portal
```

### Building & Rebuilding

```bash
# Build image
docker-compose build

# Rebuild without cache
docker-compose build --no-cache

# Force recreate containers
docker-compose up -d --force-recreate

# Build and start
docker-compose up -d --build
```

### Viewing Logs

```bash
# All services
docker-compose logs -f

# Specific service
docker-compose logs -f app

# Last 100 lines
docker-compose logs --tail=100 app

# Since specific time
docker-compose logs --since 30m app
```

## 🌐 Production Deployment

### Option 1: Docker Compose with Nginx Reverse Proxy

Create `docker-compose.prod.yml`:

```yaml
version: '3.8'

services:
  postgres:
    image: postgres:15-alpine
    environment:
      POSTGRES_DB: analytics_portal
      POSTGRES_USER: analytics_user
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    volumes:
      - postgres_data:/var/lib/postgresql/data
    networks:
      - analytics-network
    restart: always
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U analytics_user"]
      interval: 10s
      timeout: 5s
      retries: 5

  app:
    build: .
    environment:
      NODE_ENV: production
      DATABASE_URL: postgres://analytics_user:${DB_PASSWORD}@postgres:5432/analytics_portal?ssl=false
      ENCRYPTION_KEY: ${ENCRYPTION_KEY}
    networks:
      - analytics-network
    restart: always
    depends_on:
      postgres:
        condition: service_healthy

  nginx:
    image: nginx:alpine
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./nginx.conf:/etc/nginx/nginx.conf:ro
      - ./ssl:/etc/nginx/ssl:ro
    networks:
      - analytics-network
    depends_on:
      - app
    restart: always

volumes:
  postgres_data:

networks:
  analytics-network:
    driver: bridge
```

Create `nginx.conf`:

```nginx
events {
    worker_connections 1024;
}

http {
    upstream app {
        server app:3000;
    }

    # Redirect HTTP to HTTPS
    server {
        listen 80;
        server_name yourdomain.com;
        return 301 https://$server_name$request_uri;
    }

    # HTTPS server
    server {
        listen 443 ssl http2;
        server_name yourdomain.com;

        ssl_certificate /etc/nginx/ssl/cert.pem;
        ssl_certificate_key /etc/nginx/ssl/key.pem;

        ssl_protocols TLSv1.2 TLSv1.3;
        ssl_ciphers HIGH:!aNULL:!MD5;

        location / {
            proxy_pass http://app;
            proxy_http_version 1.1;
            proxy_set_header Upgrade $http_upgrade;
            proxy_set_header Connection 'upgrade';
            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;
            proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Proto $scheme;
            proxy_cache_bypass $http_upgrade;
        }
    }
}
```

**Deploy:**

```bash
# Set environment variables
export DB_PASSWORD="secure-random-password"
export ENCRYPTION_KEY="your-64-char-hex-key"

# Start with production config (migrations run automatically)
docker-compose -f docker-compose.prod.yml up -d
```

### Option 2: Single Container (Managed PostgreSQL)

For use with managed databases (AWS RDS, Azure Database, etc.):

```yaml
version: '3.8'

services:
  app:
    build: .
    ports:
      - "3000:3000"
    environment:
      NODE_ENV: production
      DATABASE_URL: ${DATABASE_URL}  # External database
      ENCRYPTION_KEY: ${ENCRYPTION_KEY}
    restart: always
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:3000/health"]
      interval: 30s
      timeout: 10s
      retries: 3
```

**Deploy:**

```bash
# Set external database URL
export DATABASE_URL="postgres://user:pass@rds.amazonaws.com:5432/analytics"
export ENCRYPTION_KEY="your-key"

docker-compose up -d
```

## ☁️ Cloud Provider Deployment

### AWS ECS (Elastic Container Service)

**1. Build and push image:**

```bash
# Authenticate with ECR
aws ecr get-login-password --region us-east-1 | \
  docker login --username AWS --password-stdin 123456789.dkr.ecr.us-east-1.amazonaws.com

# Build image
docker build -t analytics-portal .

# Tag image
docker tag analytics-portal:latest 123456789.dkr.ecr.us-east-1.amazonaws.com/analytics-portal:latest

# Push to ECR
docker push 123456789.dkr.ecr.us-east-1.amazonaws.com/analytics-portal:latest
```

**2. Create ECS Task Definition:**

```json
{
  "family": "analytics-portal",
  "containerDefinitions": [
    {
      "name": "analytics-portal",
      "image": "123456789.dkr.ecr.us-east-1.amazonaws.com/analytics-portal:latest",
      "memory": 512,
      "cpu": 256,
      "essential": true,
      "portMappings": [
        {
          "containerPort": 3000,
          "protocol": "tcp"
        }
      ],
      "environment": [
        {
          "name": "NODE_ENV",
          "value": "production"
        }
      ],
      "secrets": [
        {
          "name": "DATABASE_URL",
          "valueFrom": "arn:aws:secretsmanager:us-east-1:123456789:secret:database-url"
        },
        {
          "name": "ENCRYPTION_KEY",
          "valueFrom": "arn:aws:secretsmanager:us-east-1:123456789:secret:encryption-key"
        }
      ]
    }
  ]
}
```

**3. Deploy to ECS:**

```bash
# Create service
aws ecs create-service \
  --cluster analytics-cluster \
  --service-name analytics-portal \
  --task-definition analytics-portal \
  --desired-count 2 \
  --launch-type FARGATE \
  --network-configuration "awsvpcConfiguration={subnets=[subnet-xxx],securityGroups=[sg-xxx],assignPublicIp=ENABLED}"
```

### Azure Container Instances

```bash
# Create resource group
az group create --name analytics-portal-rg --location eastus

# Create container
az container create \
  --resource-group analytics-portal-rg \
  --name analytics-portal \
  --image youracr.azurecr.io/analytics-portal:latest \
  --dns-name-label analytics-portal \
  --ports 3000 \
  --environment-variables \
    NODE_ENV=production \
  --secure-environment-variables \
    DATABASE_URL=$DATABASE_URL \
    ENCRYPTION_KEY=$ENCRYPTION_KEY
```

### Google Cloud Run

```bash
# Build and push to GCR
gcloud builds submit --tag gcr.io/PROJECT_ID/analytics-portal

# Deploy to Cloud Run
gcloud run deploy analytics-portal \
  --image gcr.io/PROJECT_ID/analytics-portal \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated \
  --set-env-vars NODE_ENV=production \
  --set-secrets DATABASE_URL=database-url:latest,ENCRYPTION_KEY=encryption-key:latest \
  --port 3000
```

## 🔐 Security Best Practices

### Use Secrets Management

Never hardcode secrets in `docker-compose.yml` or Dockerfile.

**Docker Swarm Secrets:**

```bash
# Create secrets
echo "your-encryption-key" | docker secret create encryption_key -
echo "your-db-password" | docker secret create db_password -

# Use in stack
docker stack deploy -c docker-compose.yml analytics
```

**Kubernetes Secrets:**

```bash
# Create secrets
kubectl create secret generic app-secrets \
  --from-literal=encryption-key=your-key \
  --from-literal=database-url=your-db-url

# Reference in deployment
env:
  - name: ENCRYPTION_KEY
    valueFrom:
      secretKeyRef:
        name: app-secrets
        key: encryption-key
```

### Run as Non-Root User

Update Dockerfile:

```dockerfile
FROM node:18-alpine

# Create app user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001

WORKDIR /app

# Install dependencies as root
COPY package*.json ./
RUN npm ci --only=production

# Copy app and change ownership
COPY --chown=nodejs:nodejs . .
RUN npm run build

# Switch to app user
USER nodejs

EXPOSE 3000
CMD ["npm", "start"]
```

### Use Health Checks

```dockerfile
# Add to Dockerfile
HEALTHCHECK --interval=30s --timeout=3s --start-period=40s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3000/health', (r) => { process.exit(r.statusCode === 200 ? 0 : 1); });"
```

## 📊 Monitoring

### View Container Stats

```bash
# Real-time stats
docker stats

# Specific container
docker stats analytics-portal
```

### Export Logs to External Service

**Fluentd example:**

```yaml
services:
  app:
    logging:
      driver: "fluentd"
      options:
        fluentd-address: localhost:24224
        tag: analytics.app
```

**JSON file logging:**

```yaml
services:
  app:
    logging:
      driver: "json-file"
      options:
        max-size: "10m"
        max-file: "3"
```

## 🐛 Troubleshooting

### Container Won't Start

```bash
# Check logs
docker-compose logs app

# Common issues:
# 1. Port already in use
#    Solution: Change port mapping: "3001:3000"

# 2. DATABASE_URL not set
#    Solution: Check .env file exists

# 3. Database not ready
#    Solution: Add healthcheck dependency
```

### Database Connection Fails

```bash
# Test database connection
docker-compose exec app node -e "const pg = require('pg'); const pool = new pg.Pool({connectionString: process.env.DATABASE_URL}); pool.query('SELECT NOW()', (err, res) => { console.log(err || res.rows); pool.end(); });"

# Check database is running
docker-compose ps postgres

# Check network connectivity
docker-compose exec app ping postgres
```

### Out of Memory

```bash
# Increase container memory limit
services:
  app:
    deploy:
      resources:
        limits:
          memory: 1G
        reservations:
          memory: 512M
```

### Slow Build Times

```bash
# Use BuildKit
DOCKER_BUILDKIT=1 docker build -t analytics-portal .

# Use layer caching
COPY package*.json ./
RUN npm ci
COPY . .  # This comes after npm install
```

## 🚀 Scaling

### Horizontal Scaling with Docker Compose

```bash
# Scale to 3 instances
docker-compose up -d --scale app=3

# Add load balancer (nginx)
# Update docker-compose.yml with nginx upstream
```

### Kubernetes Deployment

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: analytics-portal
spec:
  replicas: 3
  selector:
    matchLabels:
      app: analytics-portal
  template:
    metadata:
      labels:
        app: analytics-portal
    spec:
      containers:
      - name: analytics-portal
        image: analytics-portal:latest
        ports:
        - containerPort: 3000
        env:
        - name: DATABASE_URL
          valueFrom:
            secretKeyRef:
              name: app-secrets
              key: database-url
        - name: ENCRYPTION_KEY
          valueFrom:
            secretKeyRef:
              name: app-secrets
              key: encryption-key
```

## 📚 Additional Resources

- **Docker Documentation**: https://docs.docker.com/
- **Docker Compose**: https://docs.docker.com/compose/
- **Best Practices**: https://docs.docker.com/develop/dev-best-practices/
- **Security**: https://docs.docker.com/engine/security/

## 🎉 Next Steps

Now that your app is containerized:

1. ✅ Set up CI/CD pipeline (GitHub Actions, GitLab CI)
2. ✅ Deploy to cloud provider (AWS, Azure, GCP)
3. ✅ Configure monitoring (Prometheus, Grafana)
4. ✅ Set up log aggregation (ELK Stack)
5. ✅ Implement blue-green deployments
6. ✅ Configure auto-scaling

---

**📖 Related Documentation:**
- [Quick Start Guide](../QUICK_START.md)
- [Deployment Guide](../DEPLOYMENT.md)
- [Security Guide](../SECURITY.md)
- [Heroku Deployment](HEROKU.md)
- [Local Development](LOCAL.md)
