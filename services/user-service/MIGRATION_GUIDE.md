# Migration Guide: Integrating User Service with Existing Apps

## 🎯 Overview

This guide shows you exactly how to integrate the new User Service with your existing mobile app and admin panel **without breaking anything**. The service is designed to be a drop-in replacement that enhances your authentication system.

## 📱 Mobile App Integration

### Current Mobile App Structure
Your mobile app likely has authentication code like this:

```typescript
// Current authentication service
class AuthService {
  private baseURL = 'https://your-supabase-project.supabase.co'
  
  async login(email: string, password: string) {
    // Current Supabase auth
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password
    })
    
    if (error) throw error
    
    // Get user profile
    const { data: profile } = await supabase
      .from('users')
      .select('*')
      .eq('id', data.user.id)
      .single()
    
    return { user: profile, session: data.session }
  }
}
```

### Updated Mobile App (Gradual Migration)

#### Step 1: Add User Service Endpoint (Optional - for testing)
```typescript
// Add User Service as alternative endpoint
class AuthService {
  private supabaseURL = 'https://your-supabase-project.supabase.co'
  private userServiceURL = 'http://your-user-service:3001' // Your User Service
  private useUserService = false // Toggle for testing
  
  async login(email: string, password: string) {
    if (this.useUserService) {
      return this.loginViaUserService(email, password)
    } else {
      return this.loginViaSupabase(email, password)
    }
  }
  
  private async loginViaUserService(email: string, password: string) {
    const response = await fetch(`${this.userServiceURL}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        password,
        client: 'mobile' // Important: identifies your mobile app
      })
    })
    
    if (!response.ok) {
      const error = await response.json()
      throw new Error(error.message || 'Login failed')
    }
    
    const { data } = await response.json()
    return {
      user: data.user,
      tokens: data.tokens,
      session_id: data.session_id
    }
  }
  
  private async loginViaSupabase(email: string, password: string) {
    // Your existing Supabase code
    // ... (keep as fallback)
  }
}
```

#### Step 2: Enhanced Features (When Ready)
```typescript
class AuthService {
  // ... existing code
  
  // New: Session management
  async getCurrentSessions() {
    const response = await fetch(`${this.userServiceURL}/api/v1/users/me/sessions`, {
      headers: { 'Authorization': `Bearer ${this.accessToken}` }
    })
    return response.json()
  }
  
  // New: Logout from all devices
  async logoutAll() {
    await fetch(`${this.userServiceURL}/api/v1/auth/logout-all`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${this.accessToken}` }
    })
  }
  
  // New: Enhanced profile update
  async updateProfile(profileData: any) {
    const response = await fetch(`${this.userServiceURL}/api/v1/users/me`, {
      method: 'PUT',
      headers: { 
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.accessToken}` 
      },
      body: JSON.stringify(profileData)
    })
    return response.json()
  }
}
```

## 🖥️ Admin Panel Integration

### Current Admin Panel
```typescript
// Current admin functions
class AdminService {
  async getUsers(filters?: any) {
    const { data, error } = await supabase
      .from('users')
      .select('*')
      .range(0, 49) // Basic pagination
    
    return data
  }
  
  async updateUser(userId: string, updates: any) {
    const { data, error } = await supabase
      .from('users')
      .update(updates)
      .eq('id', userId)
    
    return data
  }
}
```

### Enhanced Admin Panel
```typescript
class AdminService {
  private userServiceURL = 'http://your-user-service:3001'
  
  // Enhanced user listing with advanced filters
  async getUsers(filters: {
    role?: string
    membership_tier?: string
    email_verified?: boolean
    search?: string
    page?: number
    limit?: number
  } = {}) {
    const params = new URLSearchParams()
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined) params.append(key, value.toString())
    })
    
    const response = await fetch(
      `${this.userServiceURL}/api/v1/users?${params}`,
      {
        headers: { 'Authorization': `Bearer ${this.adminToken}` }
      }
    )
    
    return response.json()
  }
  
  // User search functionality
  async searchUsers(query: string, filters?: any) {
    const params = new URLSearchParams(filters)
    
    const response = await fetch(
      `${this.userServiceURL}/api/v1/users/search/${encodeURIComponent(query)}?${params}`,
      {
        headers: { 'Authorization': `Bearer ${this.adminToken}` }
      }
    )
    
    return response.json()
  }
  
  // Block/unblock users
  async blockUser(userId: string, reason: string, duration?: number) {
    await fetch(`${this.userServiceURL}/api/v1/users/${userId}/block`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.adminToken}` 
      },
      body: JSON.stringify({ reason, duration })
    })
  }
  
  async unblockUser(userId: string) {
    await fetch(`${this.userServiceURL}/api/v1/users/${userId}/unblock`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${this.adminToken}` }
    })
  }
  
  // Role management
  async assignRole(userId: string, role: string) {
    await fetch(`${this.userServiceURL}/api/v1/users/${userId}/assign-role`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.adminToken}` 
      },
      body: JSON.stringify({ role })
    })
  }
  
  // Analytics
  async getPlatformStats() {
    const response = await fetch(
      `${this.userServiceURL}/api/v1/users/stats/platform`,
      {
        headers: { 'Authorization': `Bearer ${this.adminToken}` }
      }
    )
    
    return response.json()
  }
}
```

## 🔧 Environment Configuration for Apps

### Mobile App Environment
```typescript
// config/environment.ts
export const config = {
  // Existing Supabase config
  supabase: {
    url: 'https://your-project.supabase.co',
    anonKey: 'your-anon-key'
  },
  
  // New User Service config (add when ready)
  userService: {
    url: process.env.USER_SERVICE_URL || 'http://localhost:3001',
    enabled: process.env.USE_USER_SERVICE === 'true'
  }
}
```

### Admin Panel Environment
```typescript
// config/admin.ts
export const adminConfig = {
  userService: {
    url: process.env.ADMIN_USER_SERVICE_URL || 'http://localhost:3001',
    enabled: true // Admins can use enhanced features immediately
  }
}
```

## 📊 Data Migration Strategy

### Option 1: No Migration (Recommended)
Your existing data works as-is! The User Service reads from your existing `users` table and adds functionality through extension tables.

### Option 2: Data Enhancement (Optional)
If you want to add enhanced features to existing users:

```sql
-- Add platform access for existing users
INSERT INTO user_platform_access (user_id, platform, enabled, access_data)
SELECT 
  u.id,
  unnest(ARRAY['ecommerce', 'travel', 'crypto_hub', 'real_estate', 'services', 'social', 'jobs', 'sports_live', 'media']) as platform,
  true,
  jsonb_build_object(
    'role', u.role,
    'membership_tier', u.membership_tier,
    'migrated_at', now()
  )
FROM users u
WHERE NOT EXISTS (
  SELECT 1 FROM user_platform_access upa 
  WHERE upa.user_id = u.id
);

-- Add extended profiles for existing users
INSERT INTO user_extended_profiles (user_id, verification_level, profile_completion)
SELECT 
  id,
  CASE 
    WHEN email_verified AND phone_verified THEN 'intermediate'
    WHEN email_verified OR phone_verified THEN 'basic'
    ELSE 'basic'
  END,
  CASE 
    WHEN full_name IS NOT NULL AND avatar_url IS NOT NULL AND phone IS NOT NULL THEN 80
    WHEN full_name IS NOT NULL AND (avatar_url IS NOT NULL OR phone IS NOT NULL) THEN 60
    WHEN full_name IS NOT NULL THEN 40
    ELSE 20
  END
FROM users
WHERE NOT EXISTS (
  SELECT 1 FROM user_extended_profiles uep 
  WHERE uep.user_id = users.id
);
```

## 🚀 Deployment Strategy

### Phase 1: Deploy User Service (No Changes to Apps)
1. Deploy User Service alongside existing infrastructure
2. Test independently
3. Apps continue using existing authentication

### Phase 2: Gradual Mobile App Migration (Optional)
1. Add User Service endpoint as alternative
2. Test with feature flag
3. Gradually switch users over

### Phase 3: Admin Panel Enhancement
1. Update admin panel to use User Service for enhanced features
2. Keep existing functionality as fallback
3. Add new admin capabilities

### Phase 4: Full Migration (When Ready)
1. Switch mobile app to use User Service by default
2. Deprecate old authentication endpoints
3. Enjoy enhanced features

## 🧪 Testing Strategy

### Test Existing Functionality
```bash
# Test your existing mobile app login
curl -X POST http://localhost:3001/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "existing-user@example.com",
    "password": "their-current-password",
    "client": "mobile"
  }'

# Should return same user data format
```

### Test Enhanced Features
```bash
# Test user search (admin)
curl -H "Authorization: Bearer $ADMIN_TOKEN" \
  "http://localhost:3001/api/v1/users/search/john?role=USER&membership_tier=premium"

# Test session management
curl -H "Authorization: Bearer $USER_TOKEN" \
  "http://localhost:3001/api/v1/users/me/sessions"
```

## 🔍 Monitoring Integration

### Health Checks
```typescript
// Add to your monitoring system
class HealthMonitor {
  async checkUserService() {
    try {
      const response = await fetch('http://user-service:3001/health')
      const health = await response.json()
      
      return {
        status: health.status,
        uptime: health.uptime,
        version: health.version
      }
    } catch (error) {
      return { status: 'down', error: error.message }
    }
  }
}
```

### Metrics Integration
```typescript
// Optional: Add metrics to your existing monitoring
class MetricsCollector {
  async getUserServiceMetrics() {
    const response = await fetch('http://user-service:3001/metrics')
    return response.text() // Prometheus format
  }
}
```

## 🚨 Rollback Plan

If anything goes wrong, you can instantly rollback:

1. **Keep existing Supabase authentication** running
2. **Switch apps back** to direct Supabase calls
3. **User Service is additive** - doesn't modify existing data
4. **Remove User Service** if needed without data loss

## 📋 Checklist

### Pre-Migration
- [ ] Backup your current `users` table
- [ ] Test User Service with sample data
- [ ] Verify API compatibility
- [ ] Set up monitoring

### During Migration
- [ ] Deploy User Service in parallel
- [ ] Test with existing user accounts
- [ ] Verify token compatibility
- [ ] Monitor for errors

### Post-Migration
- [ ] Monitor authentication metrics
- [ ] Test all user flows
- [ ] Verify admin functions
- [ ] Document any issues

## 🎯 Success Metrics

- ✅ **Zero downtime** during migration
- ✅ **All existing users** can login without issues
- ✅ **Mobile app** functions normally
- ✅ **Admin panel** retains all functionality
- ✅ **Enhanced features** work as expected

The User Service is designed to enhance your existing system without disruption. Take your time with the migration and test thoroughly at each step! 🚀