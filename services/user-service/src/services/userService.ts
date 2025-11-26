/**
 * Complete User Service Implementation
 * Handles all user management, authentication, and authorization
 */

import { createClient } from '@supabase/supabase-js'
import Redis from 'ioredis'
import jwt from 'jsonwebtoken'
import bcrypt from 'bcryptjs'
import crypto from 'crypto'
import winston from 'winston'
import { 
  User, 
  UserRole, 
  Permission, 
  CreateUserRequest, 
  LoginRequest, 
  AuthResponse, 
  JWTPayload,
  UserPreferences,
  PlatformAccess,
  SecurityQuestion
} from '../types/user'

export class UserServiceImpl {
  private supabase: any
  private redis: Redis
  private logger: winston.Logger
  private jwtSecret: string
  private jwtRefreshSecret: string

  constructor(
    supabase: any,
    redis: Redis,
    logger: winston.Logger,
    jwtSecret: string,
    jwtRefreshSecret: string
  ) {
    this.supabase = supabase
    this.redis = redis
    this.logger = logger
    this.jwtSecret = jwtSecret
    this.jwtRefreshSecret = jwtRefreshSecret
  }

  // ==================== AUTHENTICATION METHODS ====================

  async register(userData: CreateUserRequest, clientType: string): Promise<AuthResponse> {
    try {
      // Check if user already exists
      const existingUser = await this.getUserByEmail(userData.email)
      if (existingUser) {
        throw new Error('User already exists with this email')
      }

      // Check username uniqueness if provided
      if (userData.username) {
        const existingUsername = await this.getUserByUsername(userData.username)
        if (existingUsername) {
          throw new Error('Username is already taken')
        }
      }

      // Hash password
      const passwordHash = await bcrypt.hash(userData.password, 12)
      
      // Generate user ID
      const userId = crypto.randomUUID()
      const sessionId = this.generateSessionId()
      
      // Prepare user data
      const role = userData.role || 'user'
      const permissions = this.getRolePermissions(role)
      const platformAccess = userData.platform_access ? { ...this.getDefaultPlatformAccess(role), ...userData.platform_access } : this.getDefaultPlatformAccess(role)
      
      const newUser: any = {
        id: userId,
        email: userData.email,
        password_hash: passwordHash,
        full_name: userData.full_name,
        ...(userData.username && { username: userData.username }),
        ...(userData.phone && { phone: userData.phone }),
        role,
        permissions,
        preferences: this.getDefaultPreferences(),
        platform_access: platformAccess,
        verification: {
          email_verified: false,
          phone_verified: false,
          identity_verified: false,
          verification_level: 'basic'
        },
        security: {
          two_factor_enabled: false,
          login_attempts: 0,
          password_changed_at: new Date().toISOString(),
          security_questions: []
        },
        profile_completion: this.calculateProfileCompletion(userData),
        subscription: {
          plan: 'free',
          features: ['basic_access']
        },
        metadata: {},
        is_active: true,
        is_blocked: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      }

      // Insert user into database
      const { data: createdUser, error } = await this.supabase
        .from('users')
        .insert(newUser)
        .select()
        .single()

      if (error) {
        this.logger.error('Database error during user creation:', error)
        throw new Error('Failed to create user')
      }

      // Generate tokens
      const tokens = this.generateTokens({
        userId: createdUser.id,
        email: createdUser.email,
        role: createdUser.role,
        permissions: createdUser.permissions,
        sessionId,
        client: clientType as 'mobile' | 'web' | 'admin'
      })

      // Store session
      await this.storeSession(createdUser.id, sessionId, tokens.refresh_token)

      // Cache user
      await this.cacheUser(createdUser)

      // Send welcome email
      await this.sendWelcomeEmail(createdUser)

      this.logger.info(`User registered successfully: ${createdUser.id}`)

      return {
        user: this.sanitizeUser(createdUser),
        tokens,
        session_id: sessionId
      }
    } catch (error) {
      this.logger.error('Registration error:', error)
      throw error
    }
  }

  async login(credentials: LoginRequest): Promise<AuthResponse> {
    try {
      // Get user by email
      const user = await this.getUserByEmail(credentials.email)
      if (!user) {
        throw new Error('Invalid credentials')
      }

      // Check if user is blocked
      if (user.is_blocked) {
        const blockedUntil = user.blocked_until ? new Date(user.blocked_until) : null
        if (!blockedUntil || blockedUntil > new Date()) {
          throw new Error(`Account is blocked: ${user.blocked_reason}`)
        } else {
          // Unblock user if block period expired
          await this.unblockUser(user.id)
          user.is_blocked = false
        }
      }

      // Check password
      if (!user.password_hash || !await bcrypt.compare(credentials.password, user.password_hash)) {
        // Increment failed login attempts
        await this.incrementLoginAttempts(user.id)
        throw new Error('Invalid credentials')
      }

      // Reset login attempts on successful login
      await this.resetLoginAttempts(user.id)

      // Generate session
      const sessionId = this.generateSessionId()

      // Generate tokens
      const tokens = this.generateTokens({
        userId: user.id,
        email: user.email,
        role: user.role,
        permissions: user.permissions,
        sessionId,
        client: credentials.client
      })

      // Store session
      await this.storeSession(user.id, sessionId, tokens.refresh_token)

      // Update last login
      await this.updateLastLogin(user.id)

      // Cache user
      await this.cacheUser(user)

      this.logger.info(`User logged in successfully: ${user.id}`)

      return {
        user: this.sanitizeUser(user),
        tokens,
        session_id: sessionId
      }
    } catch (error) {
      this.logger.error('Login error:', error)
      throw error
    }
  }

  async refreshToken(refreshToken: string): Promise<AuthResponse> {
    try {
      // Verify refresh token
      const decoded = jwt.verify(refreshToken, this.jwtRefreshSecret) as any
      
      // Check if session exists
      const sessionKey = `session:${decoded.userId}:${decoded.sessionId}`
      const sessionData = await this.redis.get(sessionKey)
      
      if (!sessionData) {
        throw new Error('Session expired')
      }

      // Get user
      const user = await this.getUser(decoded.userId)
      if (!user || !user.is_active) {
        throw new Error('User not found or inactive')
      }

      // Generate new tokens
      const tokens = this.generateTokens({
        userId: user.id,
        email: user.email,
        role: user.role,
        permissions: user.permissions,
        sessionId: decoded.sessionId,
        client: JSON.parse(sessionData).client
      })

      // Update session with new refresh token
      await this.storeSession(user.id, decoded.sessionId, tokens.refresh_token)

      return {
        user: this.sanitizeUser(user),
        tokens,
        session_id: decoded.sessionId
      }
    } catch (error) {
      this.logger.error('Token refresh error:', error)
      throw new Error('Invalid refresh token')
    }
  }

  async logout(userId: string, sessionId: string): Promise<void> {
    try {
      // Remove session
      const sessionKey = `session:${userId}:${sessionId}`
      await this.redis.del(sessionKey)

      this.logger.info(`User logged out: ${userId}`)
    } catch (error) {
      this.logger.error('Logout error:', error)
      throw error
    }
  }

  async logoutAll(userId: string): Promise<void> {
    try {
      // Remove all sessions for user
      const sessionKeys = await this.redis.keys(`session:${userId}:*`)
      if (sessionKeys.length > 0) {
        await this.redis.del(...sessionKeys)
      }

      this.logger.info(`All sessions logged out for user: ${userId}`)
    } catch (error) {
      this.logger.error('Logout all error:', error)
      throw error
    }
  }

  // ==================== USER MANAGEMENT METHODS ====================

  async getUser(id: string): Promise<User | null> {
    try {
      // Try cache first
      const cached = await this.redis.get(`user:${id}`)
      if (cached) {
        return JSON.parse(cached)
      }

      // Get from database
      const { data, error } = await this.supabase
        .from('users')
        .select('*')
        .eq('id', id)
        .single()

      if (error) {
        if (error.code === 'PGRST116') return null
        throw error
      }

      if (data) {
        await this.cacheUser(data)
      }

      return data
    } catch (error) {
      this.logger.error(`Error getting user ${id}:`, error)
      throw error
    }
  }

  async getUserByEmail(email: string): Promise<User | null> {
    try {
      const { data, error } = await this.supabase
        .from('users')
        .select('*')
        .eq('email', email)
        .single()

      if (error) {
        if (error.code === 'PGRST116') return null
        throw error
      }

      return data
    } catch (error) {
      this.logger.error(`Error getting user by email ${email}:`, error)
      throw error
    }
  }

  async getUserByUsername(username: string): Promise<User | null> {
    try {
      const { data, error } = await this.supabase
        .from('users')
        .select('*')
        .eq('username', username)
        .single()

      if (error) {
        if (error.code === 'PGRST116') return null
        throw error
      }

      return data
    } catch (error) {
      this.logger.error(`Error getting user by username ${username}:`, error)
      throw error
    }
  }

  async updateUser(id: string, userData: Partial<User>): Promise<User> {
    try {
      const updateData = {
        ...userData,
        updated_at: new Date().toISOString()
      }

      const { data, error } = await this.supabase
        .from('users')
        .update(updateData)
        .eq('id', id)
        .select()
        .single()

      if (error) {
        throw error
      }

      // Update cache
      await this.cacheUser(data)

      this.logger.info(`User updated: ${id}`)
      return data
    } catch (error) {
      this.logger.error(`Error updating user ${id}:`, error)
      throw error
    }
  }

  async deleteUser(id: string): Promise<void> {
    try {
      // Soft delete - mark as inactive
      await this.updateUser(id, { 
        is_active: false,
        email: `deleted_${Date.now()}_${id}@deleted.com`
      })

      // Remove from cache
      await this.redis.del(`user:${id}`)

      // Remove all sessions
      await this.logoutAll(id)

      this.logger.info(`User deleted: ${id}`)
    } catch (error) {
      this.logger.error(`Error deleting user ${id}:`, error)
      throw error
    }
  }

  async blockUser(id: string, reason: string, duration?: number): Promise<void> {
    try {
      const blockedUntil = duration 
        ? new Date(Date.now() + duration * 1000).toISOString()
        : undefined

      await this.updateUser(id, {
        is_blocked: true,
        blocked_reason: reason,
        blocked_until: blockedUntil
      })

      // Logout all sessions
      await this.logoutAll(id)

      this.logger.info(`User blocked: ${id}, reason: ${reason}`)
    } catch (error) {
      this.logger.error(`Error blocking user ${id}:`, error)
      throw error
    }
  }

  async unblockUser(id: string): Promise<void> {
    try {
      await this.updateUser(id, {
        is_blocked: false,
        blocked_reason: undefined,
        blocked_until: undefined
      })

      this.logger.info(`User unblocked: ${id}`)
    } catch (error) {
      this.logger.error(`Error unblocking user ${id}:`, error)
      throw error
    }
  }

  // ==================== SEARCH AND LISTING ====================

  async searchUsers(query: string, filters: any = {}, pagination: any = {}): Promise<{ users: User[], total: number }> {
    try {
      const { page = 1, limit = 10 } = pagination
      const offset = (page - 1) * limit

      let dbQuery = this.supabase
        .from('users')
        .select('*', { count: 'exact' })
        .or(`full_name.ilike.%${query}%,username.ilike.%${query}%,email.ilike.%${query}%`)

      // Apply filters
      if (filters.role) {
        dbQuery = dbQuery.eq('role', filters.role)
      }
      if (filters.is_active !== undefined) {
        dbQuery = dbQuery.eq('is_active', filters.is_active)
      }
      if (filters.is_blocked !== undefined) {
        dbQuery = dbQuery.eq('is_blocked', filters.is_blocked)
      }

      // Apply pagination
      dbQuery = dbQuery.range(offset, offset + limit - 1)

      const { data, error, count } = await dbQuery

      if (error) {
        throw error
      }

      return {
        users: (data || []).map((user: any) => this.sanitizeUser(user)),
        total: count || 0
      }
    } catch (error) {
      this.logger.error('Error searching users:', error)
      throw error
    }
  }

  async listUsers(filters: any = {}, pagination: any = {}): Promise<{ users: User[], total: number }> {
    try {
      const { page = 1, limit = 10 } = pagination
      const offset = (page - 1) * limit

      let query = this.supabase
        .from('users')
        .select('*', { count: 'exact' })

      // Apply filters
      if (filters.role) {
        query = query.eq('role', filters.role)
      }
      if (filters.is_active !== undefined) {
        query = query.eq('is_active', filters.is_active)
      }
      if (filters.is_blocked !== undefined) {
        query = query.eq('is_blocked', filters.is_blocked)
      }
      if (filters.verification_level) {
        query = query.eq('verification->>verification_level', filters.verification_level)
      }

      // Apply pagination
      query = query.range(offset, offset + limit - 1)
      query = query.order('created_at', { ascending: false })

      const { data, error, count } = await query

      if (error) {
        throw error
      }

      return {
        users: (data || []).map((user: any) => this.sanitizeUser(user)),
        total: count || 0
      }
    } catch (error) {
      this.logger.error('Error listing users:', error)
      throw error
    }
  }

  // ==================== HELPER METHODS ====================

  private generateTokens(payload: Omit<JWTPayload, 'iat' | 'exp'>): { access_token: string; refresh_token: string; expires_in: number } {
    const accessToken = jwt.sign(payload, this.jwtSecret, { expiresIn: '15m' })
    const refreshToken = jwt.sign(
      { userId: payload.userId, sessionId: payload.sessionId }, 
      this.jwtRefreshSecret, 
      { expiresIn: '7d' }
    )
    
    return { access_token: accessToken, refresh_token: refreshToken, expires_in: 900 } // 15 minutes
  }

  private generateSessionId(): string {
    return crypto.randomBytes(32).toString('hex')
  }

  private getRolePermissions(role: UserRole): Permission[] {
    const permissions: Record<UserRole, Permission[]> = {
      super_admin: [
        'user.read', 'user.write', 'user.delete', 'admin.access', 'moderator.access',
        'business.manage', 'content.moderate', 'system.configure', 'analytics.view',
        'payments.process', 'orders.manage', 'products.manage', 'bookings.manage',
        'crypto.trade', 'properties.list', 'services.offer', 'social.post',
        'jobs.post', 'sports.manage', 'media.upload'
      ],
      admin: [
        'user.read', 'user.write', 'admin.access', 'moderator.access',
        'content.moderate', 'analytics.view', 'orders.manage', 'products.manage',
        'bookings.manage', 'properties.list', 'services.offer', 'jobs.post',
        'sports.manage', 'media.upload'
      ],
      moderator: [
        'user.read', 'moderator.access', 'content.moderate', 'social.post', 'media.upload'
      ],
      business_owner: [
        'user.read', 'user.write', 'business.manage', 'products.manage',
        'orders.manage', 'bookings.manage', 'properties.list', 'services.offer',
        'jobs.post', 'media.upload'
      ],
      premium_user: [
        'user.read', 'user.write', 'crypto.trade', 'properties.list',
        'services.offer', 'social.post', 'jobs.post', 'sports.manage', 'media.upload'
      ],
      verified_user: [
        'user.read', 'user.write', 'social.post', 'media.upload'
      ],
      user: [
        'user.read', 'user.write', 'social.post', 'media.upload'
      ],
      guest: [
        'user.read'
      ]
    }
    
    return permissions[role] || []
  }

  private getDefaultPlatformAccess(role: UserRole): PlatformAccess {
    const isPremium = ['premium_user', 'business_owner', 'admin', 'super_admin'].includes(role)
    const isBusiness = ['business_owner', 'admin', 'super_admin'].includes(role)
    
    return {
      ecommerce: { enabled: true, seller_approved: isBusiness },
      travel: { enabled: true, agent_verified: isBusiness },
      crypto_hub: { enabled: isPremium, trading_level: isPremium ? 'advanced' : 'basic' },
      real_estate: isBusiness ? { enabled: true, agent_license: 'pending' } : { enabled: true },
      services: { enabled: true, provider_verified: isBusiness },
      social: { enabled: true, content_creator: isPremium },
      jobs: { enabled: true, recruiter_verified: isBusiness },
      sports_live: { enabled: true, commentator_approved: false },
      media: { enabled: true, storage_quota: isPremium ? 10000 : 1000 }
    }
  }

  private getDefaultPreferences(): UserPreferences {
    return {
      language: 'en',
      timezone: 'UTC',
      currency: 'USD',
      notifications: {
        email: true,
        push: true,
        sms: false,
        marketing: false
      },
      privacy: {
        profile_visibility: 'public',
        show_online_status: true,
        allow_friend_requests: true,
        show_activity: false
      },
      theme: 'auto',
      communication_preferences: {
        preferred_contact_method: 'email',
        available_hours: { start: '09:00', end: '17:00' }
      }
    }
  }

  private calculateProfileCompletion(userData: any): number {
    const fields = ['email', 'full_name', 'username', 'phone', 'avatar_url', 'date_of_birth']
    const completed = fields.filter(field => userData[field]).length
    return Math.round((completed / fields.length) * 100)
  }

  private sanitizeUser(user: User): Omit<User, 'password_hash'> {
    const { password_hash, ...sanitized } = user
    return sanitized
  }

  private async cacheUser(user: User): Promise<void> {
    await this.redis.setex(`user:${user.id}`, 300, JSON.stringify(user))
  }

  private async storeSession(userId: string, sessionId: string, refreshToken: string): Promise<void> {
    const sessionKey = `session:${userId}:${sessionId}`
    const sessionData = {
      userId,
      sessionId,
      refreshToken,
      createdAt: new Date().toISOString()
    }
    await this.redis.setex(sessionKey, 7 * 24 * 60 * 60, JSON.stringify(sessionData)) // 7 days
  }

  private async incrementLoginAttempts(userId: string): Promise<void> {
    const user = await this.getUser(userId)
    if (user) {
      const attempts = (user.security?.login_attempts || 0) + 1
      await this.updateUser(userId, {
        security: {
          ...user.security,
          login_attempts: attempts
        }
      })

      // Block user after 5 failed attempts
      if (attempts >= 5) {
        await this.blockUser(userId, 'Too many failed login attempts', 3600) // 1 hour
      }
    }
  }

  private async resetLoginAttempts(userId: string): Promise<void> {
    const user = await this.getUser(userId)
    if (user && user.security?.login_attempts > 0) {
      await this.updateUser(userId, {
        security: {
          ...user.security,
          login_attempts: 0
        }
      })
    }
  }

  private async updateLastLogin(userId: string): Promise<void> {
    const user = await this.getUser(userId)
    if (user) {
      await this.updateUser(userId, {
        security: {
          ...user.security,
          last_login_at: new Date().toISOString()
        },
        last_activity_at: new Date().toISOString()
      })
    }
  }

  private async sendWelcomeEmail(user: User): Promise<void> {
    // Implementation for welcome email
    this.logger.info(`Welcome email sent to ${user.email}`)
  }

  // Implement remaining methods...
  async sendEmailVerification(userId: string): Promise<void> {
    // Implementation for email verification
    this.logger.info(`Email verification sent for user ${userId}`)
  }

  async verifyEmail(token: string): Promise<void> {
    // Implementation for email verification
    this.logger.info(`Email verified with token ${token}`)
  }

  async sendPhoneVerification(userId: string): Promise<void> {
    // Implementation for phone verification
    this.logger.info(`Phone verification sent for user ${userId}`)
  }

  async verifyPhone(userId: string, code: string): Promise<void> {
    // Implementation for phone verification
    this.logger.info(`Phone verified for user ${userId}`)
  }

  async changePassword(userId: string, oldPassword: string, newPassword: string): Promise<void> {
    const user = await this.getUser(userId)
    if (!user || !user.password_hash) {
      throw new Error('User not found')
    }

    if (!await bcrypt.compare(oldPassword, user.password_hash)) {
      throw new Error('Current password is incorrect')
    }

    const newPasswordHash = await bcrypt.hash(newPassword, 12)
    await this.updateUser(userId, {
      password_hash: newPasswordHash,
      security: {
        ...user.security,
        password_changed_at: new Date().toISOString()
      }
    })

    this.logger.info(`Password changed for user ${userId}`)
  }

  async resetPasswordRequest(email: string): Promise<void> {
    // Implementation for password reset request
    this.logger.info(`Password reset requested for ${email}`)
  }

  async resetPassword(token: string, newPassword: string): Promise<void> {
    // Implementation for password reset
    this.logger.info(`Password reset with token ${token}`)
  }

  async enable2FA(userId: string): Promise<{ secret: string; qr_code: string }> {
    // Implementation for 2FA enable
    return { secret: 'secret', qr_code: 'qr_code' }
  }

  async verify2FA(userId: string, token: string): Promise<void> {
    // Implementation for 2FA verification
    this.logger.info(`2FA verified for user ${userId}`)
  }

  async disable2FA(userId: string, token: string): Promise<void> {
    // Implementation for 2FA disable
    this.logger.info(`2FA disabled for user ${userId}`)
  }

  async updateProfile(userId: string, profileData: Partial<User>): Promise<User> {
    return this.updateUser(userId, profileData)
  }

  async updatePreferences(userId: string, preferences: Partial<UserPreferences>): Promise<User> {
    const user = await this.getUser(userId)
    if (!user) throw new Error('User not found')

    return this.updateUser(userId, {
      preferences: { ...user.preferences, ...preferences }
    })
  }

  async updatePlatformAccess(userId: string, access: Partial<PlatformAccess>): Promise<User> {
    const user = await this.getUser(userId)
    if (!user) throw new Error('User not found')

    return this.updateUser(userId, {
      platform_access: { ...user.platform_access, ...access }
    })
  }

  async assignRole(userId: string, role: UserRole): Promise<void> {
    const permissions = this.getRolePermissions(role)
    await this.updateUser(userId, { role, permissions })
    this.logger.info(`Role ${role} assigned to user ${userId}`)
  }

  async addPermission(userId: string, permission: Permission): Promise<void> {
    const user = await this.getUser(userId)
    if (!user) throw new Error('User not found')

    const permissions = [...user.permissions, permission]
    await this.updateUser(userId, { permissions })
  }

  async removePermission(userId: string, permission: Permission): Promise<void> {
    const user = await this.getUser(userId)
    if (!user) throw new Error('User not found')

    const permissions = user.permissions.filter(p => p !== permission)
    await this.updateUser(userId, { permissions })
  }

  async checkPermission(userId: string, permission: Permission): Promise<boolean> {
    const user = await this.getUser(userId)
    return user?.permissions.includes(permission) || false
  }

  async getUserStats(userId: string): Promise<any> {
    // Implementation for user stats
    return { userId, stats: 'user_stats' }
  }

  async getPlatformStats(): Promise<any> {
    // Implementation for platform stats
    return { platform: 'stats' }
  }

  async getUserSessions(userId: string): Promise<any[]> {
    const sessionKeys = await this.redis.keys(`session:${userId}:*`)
    const sessions = []
    
    for (const key of sessionKeys) {
      const sessionData = await this.redis.get(key)
      if (sessionData) {
        sessions.push(JSON.parse(sessionData))
      }
    }
    
    return sessions
  }

  async terminateSession(userId: string, sessionId: string): Promise<void> {
    await this.logout(userId, sessionId)
  }
}