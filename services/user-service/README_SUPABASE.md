# User Service - Supabase Compatible Version

## 🎯 Overview

This User Service has been **adapted to work with your existing Supabase users table** while providing all the advanced authentication and user management features needed for your universal platform. It maintains **complete compatibility** with your current mobile app and admin panel.

## 🔄 Migration Strategy

### What Changed
- **Adapted to existing `users` table structure** in Supabase
- **Uses Supabase Auth** for password management and authentication
- **Extended with additional tables** for advanced features
- **Maintains API compatibility** with your current mobile/admin apps

### What Stays the Same
- **Your existing users table** structure remains unchanged
- **Current mobile app authentication** will work seamlessly
- **Admin panel access** continues to function
- **All user data** is preserved

## 📊 Database Structure

### Existing Table (Unchanged)
```sql
-- Your existing users table (no changes needed)
create table public.users (
  id uuid not null,
  full_name text null,
  avatar_url text null,
  phone text null,
  address jsonb null,
  preferences jsonb null default '{"currency": "USD", "language": "en", "dark_mode": false, "notifications": true}'::jsonb,
  membership_tier text null default 'basic'::text,
  role text null default 'USER'::text,
  loyalty_points integer null default 0,
  email_verified boolean null default false,
  phone_verified boolean null default false,
  created_at timestamp with time zone not null default timezone ('utc'::text, now()),
  updated_at timestamp with time zone not null default timezone ('utc'::text, now()),
  username text null,
  constraint users_pkey primary key (id),
  constraint users_id_fkey foreign KEY (id) references auth.users (id) on delete CASCADE
);
```

### New Extension Tables
The service adds these **optional** extension tables for advanced features:

- `user_sessions` - JWT session management
- `login_attempts` - Security tracking
- `password_reset_tokens` - Password reset functionality
- `email_verification_tokens` - Email verification
- `phone_verification_codes` - Phone verification
- `two_factor_secrets` - 2FA support
- `user_activity_log` - Activity tracking
- `user_platform_access` - Extended platform permissions
- `user_extended_profiles` - Additional profile data

## 🚀 Quick Setup

### 1. Database Setup
```bash
# Run the compatible schema (adds extension tables only)
psql -h your-supabase-host -U postgres -d postgres < database/supabase_compatible_schema.sql
```

### 2. Environment Configuration
```bash
# Copy and configure environment variables
cp .env.example .env

# Configure your existing Supabase credentials
SUPABASE_URL=your-existing-supabase-url
SUPABASE_SERVICE_ROLE_KEY=your-existing-service-role-key
SUPABASE_ANON_KEY=your-existing-anon-key
```

### 3. Install and Run
```bash
# Install dependencies
npm install

# Start the service
npm run dev
# or
./start.sh
```

## 🔧 API Compatibility

### Authentication Endpoints
All endpoints maintain compatibility with your existing mobile/admin apps:

#### Register (Enhanced)
```typescript
POST /api/v1/auth/register
{
  "email": "user@example.com",
  "password": "SecurePass123!",
  "full_name": "John Doe",
  "username": "johndoe",  // optional
  "phone": "+1234567890", // optional
  "role": "USER",         // USER, ADMIN, SUPERADMIN
  "membership_tier": "basic" // basic, premium, vip
}
```

#### Login (Compatible)
```typescript
POST /api/v1/auth/login
{
  "email": "user@example.com",
  "password": "SecurePass123!",
  "client": "mobile" // mobile, web, admin
}
```

#### Response Format (Same as before)
```typescript
{
  "success": true,
  "data": {
    "user": {
      "id": "uuid",
      "email": "user@example.com",
      "full_name": "John Doe",
      "username": "johndoe",
      "avatar_url": null,
      "phone": "+1234567890",
      "address": {},
      "preferences": {
        "currency": "USD",
        "language": "en",
        "dark_mode": false,
        "notifications": true
      },
      "membership_tier": "basic",
      "role": "USER",
      "loyalty_points": 0,
      "email_verified": true,
      "phone_verified": false,
      "created_at": "2024-01-01T00:00:00Z",
      "updated_at": "2024-01-01T00:00:00Z"
    },
    "tokens": {
      "access_token": "jwt-token",
      "refresh_token": "refresh-token",
      "expires_in": 900
    },
    "session_id": "session-uuid"
  }
}
```

## 🔐 Authentication Flow

### How It Works
1. **Registration**: Creates user in both `auth.users` and `public.users`
2. **Login**: Authenticates via Supabase Auth, manages sessions via JWT
3. **Session Management**: Redis + Database for scalable session handling
4. **Permission System**: Role-based permissions computed from user role

### Migration Path
```typescript
// Your existing mobile app code works as-is
const loginResponse = await fetch('/api/v1/auth/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    email: 'user@example.com',
    password: 'password',
    client: 'mobile'
  })
});

// Same response structure, enhanced features
const { user, tokens } = await loginResponse.json();
```

## 🌟 Enhanced Features

### Advanced User Management
- **Role-based access control** with granular permissions
- **Platform-specific access** for all 9 platform modules
- **User verification** (email, phone, identity levels)
- **Account security** (2FA, login tracking, blocking)

### Session Management
- **Multi-device sessions** with individual session control
- **Session analytics** and monitoring
- **Secure logout** (single session or all sessions)

### Security Features
- **Rate limiting** on login attempts
- **Account lockout** after failed attempts
- **Password reset** with secure tokens
- **Activity logging** for audit trails

## 🔄 Migration Steps for Your Apps

### Mobile App Migration
```typescript
// No changes needed! Your existing code continues to work
// Optional: Add new features like session management

// Example: Get current user sessions
const sessions = await fetch('/api/v1/users/me/sessions', {
  headers: { 'Authorization': `Bearer ${accessToken}` }
});
```

### Admin Panel Migration
```typescript
// Existing admin functions work as before
// Enhanced with new admin capabilities

// Example: Advanced user search
const users = await fetch('/api/v1/users?role=USER&membership_tier=premium', {
  headers: { 'Authorization': `Bearer ${adminToken}` }
});
```

## 📱 Platform Integration

### E-commerce Platform
```typescript
// Check if user can sell products
const canSell = user.membership_tier !== 'basic' || 
                user.role === 'BUSINESS_OWNER';

if (canSell) {
  // Allow product creation
}
```

### Universal Platform Access
```typescript
// Platform access is automatically configured based on:
// - User role (USER, ADMIN, SUPERADMIN)
// - Membership tier (basic, premium, vip)
// - Verification status (email_verified, phone_verified)

const platformAccess = {
  ecommerce: { enabled: true, seller_approved: user.role === 'BUSINESS_OWNER' },
  travel: { enabled: true, agent_verified: user.membership_tier !== 'basic' },
  crypto_hub: { enabled: user.membership_tier !== 'basic' },
  // ... etc for all 9 platforms
};
```

## 🔧 Configuration

### Required Environment Variables
```bash
# Supabase (your existing configuration)
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
SUPABASE_ANON_KEY=your-anon-key

# Redis (for session management)
REDIS_URL=redis://localhost:6379

# JWT Secrets (generate new secure keys)
JWT_SECRET=your-jwt-secret-key
JWT_REFRESH_SECRET=your-refresh-secret-key

# Server Configuration
PORT=3001
NODE_ENV=development
```

### Optional Features
```bash
# Email service (for verification, password reset)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password

# Feature flags
ENABLE_EMAIL_VERIFICATION=true
ENABLE_2FA=true
ENABLE_PHONE_VERIFICATION=true
```

## 🚀 Deployment

### Development
```bash
# Start with development settings
npm run dev

# Or use the startup script
./start.sh
```

### Production
```bash
# Build the application
npm run build

# Run in production
npm start

# Or use Docker
docker-compose up -d
```

### Docker Deployment
```yaml
# docker-compose.yml already configured
# Just update environment variables and run:
docker-compose -f docker-compose.yml up -d
```

## 🔍 Testing Integration

### Test with Your Mobile App
1. **Update the API endpoint** to point to your User Service
2. **Test existing login flow** - should work without changes
3. **Test registration** - now supports additional fields
4. **Verify token handling** - same JWT format

### Test with Admin Panel
1. **Point admin API calls** to User Service
2. **Test user management** - enhanced with new features
3. **Verify admin permissions** - role-based access control
4. **Test user search/filtering** - improved capabilities

## 📊 Monitoring

### Health Check
```bash
curl http://localhost:3001/health
```

### Metrics
```bash
curl http://localhost:3001/metrics
```

### User Analytics
```bash
# Get user statistics
curl -H "Authorization: Bearer $TOKEN" \
     http://localhost:3001/api/v1/users/me/stats

# Get platform statistics (admin only)
curl -H "Authorization: Bearer $ADMIN_TOKEN" \
     http://localhost:3001/api/v1/users/stats/platform
```

## 🆘 Troubleshooting

### Common Issues

1. **"User not found" errors**
   - Ensure your existing users have corresponding `auth.users` entries
   - Run: `SELECT u.id, au.email FROM users u LEFT JOIN auth.users au ON u.id = au.id WHERE au.id IS NULL;`

2. **Permission denied errors**
   - Check RLS policies are correctly applied
   - Verify service role key has necessary permissions

3. **Token validation failures**
   - Ensure JWT secrets are correctly configured
   - Check token expiration settings

### Support Scripts
```bash
# Check database connectivity
npm run db:check

# Validate user data integrity
npm run users:validate

# Test authentication flow
npm run test:auth
```

## 🎯 Next Steps

1. **Deploy the User Service** alongside your existing infrastructure
2. **Update your mobile app** to point to the new service (optional)
3. **Update your admin panel** to use enhanced features (optional)
4. **Test thoroughly** with your existing data
5. **Gradually migrate** to new features as needed

The User Service is designed to be a **drop-in replacement** that enhances your existing authentication system without breaking changes. Your mobile app and admin panel will continue to work while gaining access to powerful new features! 🚀

---

## 📋 Quick Commands

```bash
# Setup
npm install && cp .env.example .env

# Database setup  
psql -h your-host -U postgres -d postgres < database/supabase_compatible_schema.sql

# Development
npm run dev

# Production
npm run build && npm start

# Health check
curl http://localhost:3001/health
```