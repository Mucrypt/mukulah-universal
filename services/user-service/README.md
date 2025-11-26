# User Service - Complete Implementation Guide

## Overview

The **User Service** is the core authentication and user management microservice for the Mukulah Universal Platform. It provides comprehensive user management, authentication, authorization, and session handling for all platform modules including E-commerce, Travel, Crypto Hub, Real Estate, Services, Social Network, Jobs, Sports Live, and Media.

## Features

### 🔐 Authentication & Authorization
- **JWT-based authentication** with access and refresh tokens
- **Role-based access control** (RBAC) with granular permissions
- **Multi-client support** (Mobile, Web, Admin dashboard)
- **Session management** with device tracking
- **Rate limiting** for security

### 👤 User Management
- **Complete user profiles** with preferences and platform access
- **User search and filtering** with pagination
- **Account verification** (email, phone, identity)
- **Profile completion tracking**
- **Social media integration**

### 🛡️ Security Features
- **Password strength requirements** with bcrypt hashing
- **Two-factor authentication** (2FA) support
- **Account lockout** after failed attempts
- **Password reset** with secure tokens
- **Activity logging** for audit trails

### 📊 Platform Integration
- **Universal platform access** control per module
- **Subscription management** (Free, Premium, Business, Enterprise)
- **Permission-based feature access**
- **Cross-platform user synchronization**

### 📈 Monitoring & Analytics
- **Prometheus metrics** integration
- **Health checks** and performance monitoring
- **User activity analytics**
- **Platform usage statistics**

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    User Service Architecture                │
├─────────────────────────────────────────────────────────────┤
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐        │
│  │   Mobile    │  │     Web     │  │    Admin    │        │
│  │     App     │  │     App     │  │  Dashboard  │        │
│  └─────────────┘  └─────────────┘  └─────────────┘        │
│         │                 │                 │              │
│         └─────────────────┼─────────────────┘              │
│                          │                                 │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │              Kong API Gateway                          │ │
│  │            (Rate Limiting & Routing)                   │ │
│  └─────────────────────────────────────────────────────────┘ │
│                          │                                 │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │                User Service                            │ │
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐    │ │
│  │  │    Auth     │  │    User     │  │   Session   │    │ │
│  │  │ Controller  │  │ Controller  │  │ Controller  │    │ │
│  │  └─────────────┘  └─────────────┘  └─────────────┘    │ │
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐    │ │
│  │  │   Validation│  │    Auth     │  │   Logging   │    │ │
│  │  │ Middleware  │  │ Middleware  │  │ Middleware  │    │ │
│  │  └─────────────┘  └─────────────┘  └─────────────┘    │ │
│  └─────────────────────────────────────────────────────────┘ │
│                          │                                 │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │                  Data Layer                            │ │
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐    │ │
│  │  │  Supabase   │  │    Redis    │  │ Prometheus  │    │ │
│  │  │ PostgreSQL  │  │   Cache     │  │  Metrics    │    │ │
│  │  └─────────────┘  └─────────────┘  └─────────────┘    │ │
│  └─────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
```

## Database Schema

### Core Tables

#### Users Table
- **Primary user data** with comprehensive profile information
- **Role-based permissions** with JSON arrays
- **Platform access control** per module
- **Preferences and settings** in JSONB format
- **Security and verification** status tracking

#### User Sessions Table
- **JWT session management** with refresh tokens
- **Multi-device support** with client type tracking
- **Session expiration** and activity monitoring
- **IP and user agent** tracking for security

#### Authentication Tables
- **Login attempts** tracking for security
- **Password reset tokens** with expiration
- **Email verification tokens**
- **Phone verification codes**
- **2FA secrets** storage

### Key Features
- **Row Level Security** (RLS) enabled
- **Optimized indexes** for performance
- **JSON/JSONB** for flexible data storage
- **Automatic cleanup** of expired tokens
- **Activity logging** for audit trails

## API Endpoints

### Authentication Endpoints

#### POST /api/v1/auth/register
Register a new user account.

**Request Body:**
```json
{
  "email": "user@example.com",
  "password": "SecurePassword123!",
  "full_name": "John Doe",
  "username": "johndoe",
  "phone": "+1234567890",
  "client": "mobile"
}
```

#### POST /api/v1/auth/login
Authenticate user and receive tokens.

**Request Body:**
```json
{
  "email": "user@example.com",
  "password": "SecurePassword123!",
  "client": "mobile",
  "remember_me": true
}
```

#### POST /api/v1/auth/refresh
Refresh access token using refresh token.

#### POST /api/v1/auth/logout
Logout from current session.

#### POST /api/v1/auth/logout-all
Logout from all devices.

### User Management Endpoints

#### GET /api/v1/users/me
Get current user profile.

#### GET /api/v1/users/:id
Get user by ID (admin or self only).

#### PUT /api/v1/users/:id
Update user profile.

#### GET /api/v1/users
List users with filtering and pagination (admin only).

#### GET /api/v1/users/search/:query
Search users by name, username, or email.

### Security Endpoints

#### POST /api/v1/users/:id/change-password
Change user password.

#### POST /api/v1/auth/password-reset-request
Request password reset.

#### POST /api/v1/users/:id/2fa/enable
Enable two-factor authentication.

### Admin Endpoints

#### POST /api/v1/users/:id/block
Block user account (admin only).

#### POST /api/v1/users/:id/assign-role
Assign role to user (admin only).

## Configuration

### Environment Variables

```bash
# Server Configuration
PORT=3001
NODE_ENV=production
LOG_LEVEL=info

# Database
SUPABASE_URL=your_supabase_url
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key

# Redis Cache
REDIS_URL=redis://localhost:6379

# JWT Security
JWT_SECRET=your_secret_key_32_chars_minimum
JWT_REFRESH_SECRET=your_refresh_secret_key
JWT_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d

# Email Service
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your_email@gmail.com
SMTP_PASS=your_app_password

# Security
ALLOWED_ORIGINS=http://localhost:3000,http://localhost:19006
BCRYPT_ROUNDS=12
MAX_LOGIN_ATTEMPTS=5
```

### User Roles & Permissions

#### Role Hierarchy
1. **super_admin** - Full system access
2. **admin** - Administrative access
3. **moderator** - Content moderation
4. **business_owner** - Business features
5. **premium_user** - Premium features
6. **verified_user** - Verified account
7. **user** - Standard user
8. **guest** - Limited access

#### Permission System
- **Granular permissions** for each platform module
- **Role-based defaults** with custom overrides
- **Dynamic permission checking** in middleware
- **Platform-specific access** control

### Platform Access Control

Each user has configurable access to platform modules:

```json
{
  "ecommerce": {"enabled": true, "seller_approved": false},
  "travel": {"enabled": true, "agent_verified": false},
  "crypto_hub": {"enabled": false, "trading_level": "basic"},
  "real_estate": {"enabled": true, "agent_license": null},
  "services": {"enabled": true, "provider_verified": false},
  "social": {"enabled": true, "content_creator": false},
  "jobs": {"enabled": true, "recruiter_verified": false},
  "sports_live": {"enabled": true, "commentator_approved": false},
  "media": {"enabled": true, "storage_quota": 1000}
}
```

## Deployment

### Docker Deployment

1. **Build the service:**
```bash
docker build -t mukulah/user-service:latest .
```

2. **Run with Docker Compose:**
```bash
docker-compose up -d
```

3. **Scale the service:**
```bash
docker-compose up -d --scale user-service=3
```

### Production Considerations

#### Security
- **Use strong JWT secrets** (32+ characters)
- **Enable HTTPS** in production
- **Configure proper CORS** origins
- **Set up rate limiting** per environment
- **Regular security audits** and updates

#### Performance
- **Redis clustering** for high availability
- **Database connection pooling**
- **Horizontal scaling** with load balancer
- **CDN integration** for static assets
- **Monitoring and alerting** setup

#### Monitoring
- **Prometheus metrics** collection
- **Grafana dashboards** for visualization
- **Application logs** with structured logging
- **Health checks** for service discovery
- **Error tracking** and notifications

## Integration with Kong API Gateway

The User Service integrates seamlessly with Kong API Gateway:

### Service Registration
```yaml
services:
  - name: user-service
    url: http://user-service:3001
    routes:
      - name: auth-routes
        paths: ["/api/v1/auth"]
      - name: user-routes
        paths: ["/api/v1/users"]
    plugins:
      - name: jwt
      - name: rate-limiting
        config:
          minute: 100
          hour: 1000
```

### Authentication Flow
1. **User authenticates** through User Service
2. **JWT token issued** with user claims
3. **Kong validates JWT** on subsequent requests
4. **User context passed** to downstream services
5. **Permissions checked** at service level

## Testing

### Unit Tests
```bash
npm test
```

### Integration Tests
```bash
npm run test:integration
```

### Load Testing
```bash
npm run test:load
```

## Monitoring & Metrics

### Prometheus Metrics
- **HTTP request metrics** (duration, count, status)
- **Authentication metrics** (success/failure rates)
- **Active user sessions** gauge
- **Database query performance**
- **Cache hit/miss ratios**

### Health Checks
- **/health** endpoint for service status
- **Database connectivity** check
- **Redis connectivity** check
- **External service** dependencies

## Troubleshooting

### Common Issues

#### Authentication Failures
- Check JWT secret configuration
- Verify token expiration settings
- Review rate limiting configuration
- Check user account status

#### Database Connection Issues
- Verify Supabase credentials
- Check network connectivity
- Review connection pool settings
- Monitor database performance

#### Redis Cache Issues
- Verify Redis connection string
- Check Redis server status
- Review cache expiration settings
- Monitor memory usage

### Logging

Structured logging with Winston:
- **Error logs** for troubleshooting
- **Info logs** for audit trails
- **Debug logs** for development
- **Metrics logs** for monitoring

## Development

### Local Development Setup

1. **Clone repository**
2. **Install dependencies:** `npm install`
3. **Configure environment:** Copy `.env.example` to `.env`
4. **Start development server:** `npm run dev`
5. **Run tests:** `npm test`

### Code Quality
- **TypeScript** for type safety
- **ESLint** for code linting
- **Prettier** for code formatting
- **Husky** for pre-commit hooks
- **Jest** for testing

## Security Best Practices

1. **Password Security**
   - Minimum 8 characters
   - Require uppercase, lowercase, numbers, symbols
   - Bcrypt hashing with cost factor 12

2. **JWT Security**
   - Short-lived access tokens (15 minutes)
   - Secure refresh token rotation
   - Proper token storage and transmission

3. **Rate Limiting**
   - General API: 100 requests/minute
   - Login attempts: 5 attempts/5 minutes
   - Password reset: 3 attempts/hour

4. **Account Security**
   - Account lockout after 5 failed attempts
   - Email verification required
   - Optional 2FA for enhanced security

## Support & Maintenance

### Regular Maintenance Tasks
- **Database cleanup** of expired tokens
- **Log rotation** and archival
- **Security updates** and patches
- **Performance monitoring** and optimization
- **Backup verification** and testing

### Support Channels
- **Documentation:** Complete API documentation
- **Issue tracking:** GitHub Issues
- **Community:** Discord/Slack channels
- **Enterprise:** Dedicated support team

---

## Quick Start Commands

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Build for production
npm run build

# Start production server
npm start

# Run tests
npm test

# Build Docker image
docker build -t mukulah/user-service .

# Start with Docker Compose
docker-compose up -d

# View logs
docker-compose logs -f user-service

# Scale service
docker-compose up -d --scale user-service=3
```

This User Service provides a robust, scalable, and secure foundation for user management across the entire Mukulah Universal Platform.