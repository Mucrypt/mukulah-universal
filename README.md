# 🚀 Mukulah Universal Platform - Quick Start Guide
## Getting Started with Your World-Class E-Commerce Ecosystem

*Version 1.0 | Updated: November 25, 2025*

---

## 📋 Prerequisites

Before starting, ensure you have the following installed:

- **Docker & Docker Compose** (v20.10+)
- **Node.js** (v18+)
- **Git**
- **VS Code** (recommended)

---

## 🎯 Quick Setup (Development)

### 1. Clone and Setup
```bash
# Navigate to your project directory
cd /home/mukulah/mukulah-universal

# Create environment file
cp .env.example .env

# Edit environment variables
nano .env
```

### 2. Environment Configuration
```bash
# Essential Environment Variables
SUPABASE_URL=your_supabase_project_url
SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key

# Optional (for full functionality)
OPENAI_API_KEY=your_openai_api_key
STRIPE_SECRET_KEY=your_stripe_secret_key
CLOUDINARY_CLOUD_NAME=your_cloudinary_cloud_name
CLOUDINARY_API_KEY=your_cloudinary_api_key
CLOUDINARY_API_SECRET=your_cloudinary_api_secret
```

### 3. Start Infrastructure
```bash
# Start all services
docker-compose up -d

# Check service status
docker-compose ps

# View logs
docker-compose logs -f
```

### 4. Access Applications
- **Admin Dashboard**: http://localhost:3000
- **API Gateway**: http://localhost:8000
- **Kong Admin**: http://localhost:8001
- **MinIO Console**: http://localhost:9001
- **Grafana**: http://localhost:3000 (admin/mukulah_grafana_2025)
- **Prometheus**: http://localhost:9090

---

## 🏗️ Architecture Overview

### System Design Implementation
Based on your system design screenshots, here's how each component is implemented:

```
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│   Mobile App    │    │    Web App       │    │  Admin Panel    │
│  (React Native)│    │   (Next.js)      │    │   (Next.js)     │
└─────────────────┘    └──────────────────┘    └─────────────────┘
         │                       │                       │
         └───────────────────────┼───────────────────────┘
                                 │
                    ┌─────────────────────────┐
                    │    CDN & Edge          │
                    │   (Cloudflare)         │
                    └─────────────────────────┘
                                 │
                    ┌─────────────────────────┐
                    │   API Gateway          │
                    │   (Kong)               │
                    └─────────────────────────┘
                                 │
                    ┌─────────────────────────┐
                    │  Load Balancer         │
                    │  (Nginx)               │
                    └─────────────────────────┘
                                 │
         ┌───────────────────────┼───────────────────────┐
         │                       │                       │
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│  User Service   │    │ Product Service │    │ Order Service   │
│   (Node.js)     │    │   (Node.js)     │    │  (Node.js)      │
└─────────────────┘    └─────────────────┘    └─────────────────┘
         │                       │                       │
         └───────────────────────┼───────────────────────┘
                                 │
                    ┌─────────────────────────┐
                    │     Cache Layer        │
                    │   (Redis Cluster)      │
                    └─────────────────────────┘
                                 │
         ┌───────────────────────┼───────────────────────┐
         │                       │                       │
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Supabase      │    │    MongoDB      │    │  Blob Storage   │
│ (PostgreSQL)    │    │    Atlas        │    │   (MinIO/S3)    │
└─────────────────┘    └─────────────────┘    └─────────────────┘
```

---

## 🔧 Development Workflow

### Service Development
```bash
# Develop individual services
cd services/user-service
npm install
npm run dev

# Build and test
npm run build
npm test

# Docker build
npm run docker:build
```

### Database Management
```bash
# Access MongoDB
docker exec -it mukulah-mongodb mongosh

# Access Redis
docker exec -it mukulah-redis redis-cli

# View logs
docker-compose logs mongodb
docker-compose logs redis-cluster
```

### Monitoring & Debugging
```bash
# Check service health
curl http://localhost:3001/health  # User Service
curl http://localhost:3002/health  # Product Service
curl http://localhost:8000/health  # API Gateway

# View metrics
curl http://localhost:3001/metrics  # Service metrics
curl http://localhost:9090/metrics  # Prometheus
```

---

## 📊 Service Endpoints

### API Gateway (Kong) - Port 8000
```
GET  /api/v1/users           # List users
POST /api/v1/users           # Create user
GET  /api/v1/users/:id       # Get user
PUT  /api/v1/users/:id       # Update user

GET  /api/v1/products        # List products
POST /api/v1/products        # Create product
GET  /api/v1/products/:id    # Get product

GET  /api/v1/orders          # List orders
POST /api/v1/orders          # Create order
```

### Direct Service Access (Development)
```
User Service:       http://localhost:3001
Product Service:    http://localhost:3002
Order Service:      http://localhost:3003
Payment Service:    http://localhost:3004
Notification Service: http://localhost:3005
```

---

## 🗄️ Database Strategy

### Multi-Database Implementation
Your architecture uses three databases as planned:

#### 1. **Supabase (Primary)**
- **Purpose**: Users, orders, payments, audit logs
- **Features**: Real-time, RLS, authentication
- **Access**: Via Supabase client in services

#### 2. **MongoDB (Secondary)**
- **Purpose**: Product catalog, content, search data
- **Features**: Document storage, full-text search
- **Access**: Direct MongoDB connection

#### 3. **SQL Server** (Future)
- **Purpose**: Analytics, reporting, BI
- **Features**: Advanced analytics, data warehousing
- **Status**: Ready for integration

### Database Sync
The system includes automatic synchronization between databases:
```typescript
// Example: Product sync from Supabase to MongoDB
Product created in Supabase → Automatically synced to MongoDB → Available for search
```

---

## 🔐 Security Features

### Implemented Security
- **JWT Authentication** via Supabase
- **Rate Limiting** (100 requests/minute per IP)
- **CORS Protection** (configurable origins)
- **Request Size Limits** (10MB max)
- **Security Headers** (Helmet.js)
- **API Key Protection** for sensitive endpoints

### Rate Limiting Configuration
```yaml
# Kong API Gateway
rate-limiting:
  minute: 1000
  hour: 10000
  day: 100000
```

---

## 📈 Monitoring & Observability

### Metrics Dashboard (Grafana)
- **System Metrics**: CPU, Memory, Disk usage
- **Application Metrics**: Request rate, response time, errors
- **Database Metrics**: Connection pool, query performance
- **Cache Metrics**: Hit rate, memory usage

### Log Management
- **Centralized Logging**: All services log to stdout
- **Log Levels**: ERROR, WARN, INFO, DEBUG
- **Structured Logging**: JSON format for parsing

### Health Checks
```bash
# Service health endpoints
/health           # Basic health check
/metrics          # Prometheus metrics
/api/v1/stats     # Service-specific statistics
```

---

## 🚀 Deployment Options

### 1. Development (Current Setup)
```bash
docker-compose up -d  # All services locally
```

### 2. Staging/Production
```bash
# Use docker-compose.prod.yml
docker-compose -f docker-compose.prod.yml up -d

# Or use Kubernetes
kubectl apply -f k8s/
```

### 3. Cloud Deployment
- **AWS**: ECS/EKS with Application Load Balancer
- **Google Cloud**: GKE with Ingress
- **Azure**: AKS with Application Gateway

---

## 🔧 Customization

### Adding New Services
1. Create service directory: `services/my-service/`
2. Use service template structure
3. Add to `docker-compose.yml`
4. Configure Kong routing
5. Update monitoring

### Scaling Services
```bash
# Scale specific services
docker-compose up -d --scale user-service=3
docker-compose up -d --scale product-service=2
```

### Environment-Specific Configuration
```bash
# Development
cp .env.development .env

# Production
cp .env.production .env

# Testing
cp .env.test .env
```

---

## 🛠️ Troubleshooting

### Common Issues

#### Services Won't Start
```bash
# Check logs
docker-compose logs service-name

# Restart specific service
docker-compose restart service-name

# Clean rebuild
docker-compose down
docker-compose build --no-cache
docker-compose up -d
```

#### Database Connection Issues
```bash
# Check database status
docker-compose ps | grep mongo
docker-compose ps | grep redis

# Test connections
docker exec -it mukulah-mongodb mongosh
docker exec -it mukulah-redis redis-cli ping
```

#### Performance Issues
```bash
# Check metrics
curl http://localhost:9090/api/v1/query?query=up

# Monitor resources
docker stats

# Check service health
curl http://localhost:3001/health
```

---

## 📚 Next Steps

### Phase 1: Foundation ✅
- [x] Infrastructure setup
- [x] API Gateway configuration
- [x] Basic services
- [x] Monitoring setup

### Phase 2: Enhancement (Current)
- [ ] Complete all microservices
- [ ] Advanced caching strategies
- [ ] Security hardening
- [ ] Performance optimization

### Phase 3: Scale
- [ ] Kubernetes deployment
- [ ] Multi-region setup
- [ ] Advanced monitoring
- [ ] CI/CD pipelines

---

## 🤝 Support

### Documentation
- **System Architecture**: `MUKULAH_UNIVERSAL_SYSTEM_ARCHITECTURE.md`
- **API Documentation**: Available at `/api/docs` when services are running
- **Service Documentation**: In each service's README

### Development Team
- Review the implementation against your system design
- Customize configurations as needed
- Add your specific business logic
- Deploy to your preferred cloud provider

---

*This setup provides you with a production-ready, scalable e-commerce platform that matches your system design specifications. Each component is containerized, monitored, and ready for horizontal scaling.*

**Happy Coding! 🚀**