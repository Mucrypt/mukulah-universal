/**
 * Supabase Compatible User Service Implementation
 * Works with existing Supabase users table structure
 */

import { createClient } from '@supabase/supabase-js'
import Redis from 'ioredis'
import jwt from 'jsonwebtoken'
import bcrypt from 'bcryptjs'
import crypto from 'crypto'
import winston from 'winston'

// Types that match existing structure
interface User {
  id: string
  email?: string
  full_name?: string
  username?: string
  avatar_url?: string
  phone?: string
  address?: any
  role: 'USER' | 'ADMIN' | 'SUPERADMIN' | 'MODERATOR' | 'BUSINESS_OWNER' | 'PREMIUM_USER' | 'VERIFIED_USER' | 'GUEST'
  permissions?: string[]
  preferences?: {
    currency?: string
    language?: string
    dark_mode?: boolean
    notifications?: boolean
    [key: string]: any
  }
  membership_tier: 'basic' | 'premium' | 'vip'
  loyalty_points: number
  email_verified: boolean
  phone_verified: boolean
  created_at: string
  updated_at: string
  // Extended fields
  platform_access?: any
  verification?: any
  security?: any
  profile_completion?: number
  social_links?: any
  metadata?: any
  is_active?: boolean
  is_blocked?: boolean
  blocked_reason?: string
  blocked_until?: string
  last_activity_at?: string
}

interface CreateUserRequest {
  email: string
  password: string
  full_name: string
  username?: string
  phone?: string
  role?: 'USER' | 'ADMIN' | 'SUPERADMIN'
  membership_tier?: 'basic' | 'premium' | 'vip'
  preferences?: any
  address?: any
}

interface LoginRequest {
  email: string
  password: string
  client: 'mobile' | 'web' | 'admin'
  remember_me?: boolean
}

interface AuthResponse {
  user: Omit<User, 'password_hash'>
  tokens: {
    access_token: string
    refresh_token: string
    expires_in: number
  }
  session_id: string
}

interface JWTPayload {
  userId: string
  email: string
  role: string
  permissions: string[]
  sessionId: string
  client: 'mobile' | 'web' | 'admin'
  iat: number
  exp: number
}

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
      // Create auth user first
      const { data: authUser, error: authError } = await this.supabase.auth.signUp({
        email: userData.email,
        password: userData.password
      })

      if (authError) {
        this.logger.error('Auth creation error:', authError)
        throw new Error(`Registration failed: ${authError.message}`)
      }

      if (!authUser.user) {
        throw new Error('Failed to create authentication user')
      }

      // Check username uniqueness if provided
      if (userData.username) {
        const existingUsername = await this.getUserByUsername(userData.username)
        if (existingUsername) {
          throw new Error('Username is already taken')
        }
      }

      // Prepare profile data for public.users table
      const profileData = {
        id: authUser.user.id,
        full_name: userData.full_name,
        username: userData.username || null,
        phone: userData.phone || null,
        address: userData.address || null,
        preferences: userData.preferences || {
          currency: 'USD',
          language: 'en',
          dark_mode: false,
          notifications: true
        },
        membership_tier: userData.membership_tier || 'basic',
        role: userData.role || 'USER',
        loyalty_points: 0,
        email_verified: false,
        phone_verified: false
      }

      // Insert into public.users table
      const { data: createdUser, error: profileError } = await this.supabase
        .from('users')
        .insert(profileData)
        .select()
        .single()

      if (profileError) {
        this.logger.error('Profile creation error:', profileError)
        // Clean up auth user if profile creation fails
        await this.supabase.auth.admin.deleteUser(authUser.user.id)
        throw new Error('Failed to create user profile')
      }

      // Generate session
      const sessionId = this.generateSessionId()
      const permissions = this.getRolePermissions(createdUser.role)

      // Generate tokens
      const tokens = this.generateTokens({
        userId: createdUser.id,
        email: userData.email,
        role: createdUser.role,
        permissions,
        sessionId,
        client: clientType as 'mobile' | 'web' | 'admin'
      })

      // Store session
      await this.storeSession(createdUser.id, sessionId, tokens.refresh_token, clientType)

      // Cache user with email
      const userWithEmail = { ...createdUser, email: userData.email }
      await this.cacheUser(userWithEmail)

      // Create extended profile
      await this.createExtendedProfile(createdUser.id)

      // Initialize platform access
      await this.initializePlatformAccess(createdUser.id, createdUser.role, createdUser.membership_tier)

      this.logger.info(`User registered successfully: ${createdUser.id}`)

      return {
        user: { ...this.sanitizeUser(userWithEmail), permissions },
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
      // Authenticate with Supabase Auth
      const { data: authData, error: authError } = await this.supabase.auth.signInWithPassword({
        email: credentials.email,
        password: credentials.password
      })

      if (authError) {
        this.logger.error('Auth login error:', authError)
        // Log failed login attempt
        await this.logLoginAttempt(null, credentials.email, false, authError.message)
        throw new Error('Invalid credentials')
      }

      if (!authData.user) {
        throw new Error('Authentication failed')
      }

      // Get user profile from public.users
      const user = await this.getUser(authData.user.id)
      if (!user) {
        throw new Error('User profile not found')
      }

      // Check if account is active/not blocked
      if (user.is_blocked) {
        const blockedUntil = user.blocked_until ? new Date(user.blocked_until) : null
        if (!blockedUntil || blockedUntil > new Date()) {
          await this.logLoginAttempt(user.id, credentials.email, false, 'Account blocked')
          throw new Error(`Account is blocked: ${user.blocked_reason}`)
        } else {
          // Unblock user if block period expired
          await this.unblockUser(user.id)
          user.is_blocked = false
        }
      }

      // Generate session
      const sessionId = this.generateSessionId()
      const permissions = this.getRolePermissions(user.role)

      // Generate tokens
      const tokens = this.generateTokens({
        userId: user.id,
        email: credentials.email,
        role: user.role,
        permissions,
        sessionId,
        client: credentials.client
      })

      // Store session
      await this.storeSession(user.id, sessionId, tokens.refresh_token, credentials.client)

      // Update last login and cache user
      const userWithEmail = { ...user, email: credentials.email }
      await this.updateLastLogin(user.id)
      await this.cacheUser(userWithEmail)

      // Log successful login
      await this.logLoginAttempt(user.id, credentials.email, true)

      this.logger.info(`User logged in successfully: ${user.id}`)

      return {
        user: { ...this.sanitizeUser(userWithEmail), permissions },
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
      if (!user) {
        throw new Error('User not found')
      }

      const sessionInfo = JSON.parse(sessionData)
      const permissions = this.getRolePermissions(user.role)

      // Generate new tokens
      const tokens = this.generateTokens({
        userId: user.id,
        email: decoded.email,
        role: user.role,
        permissions,
        sessionId: decoded.sessionId,
        client: sessionInfo.client
      })

      // Update session with new refresh token
      await this.storeSession(user.id, decoded.sessionId, tokens.refresh_token, sessionInfo.client)

      const userWithEmail = { ...user, email: decoded.email }

      return {
        user: { ...this.sanitizeUser(userWithEmail), permissions },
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
      // Remove session from Redis
      const sessionKey = `session:${userId}:${sessionId}`
      await this.redis.del(sessionKey)

      // Also sign out from Supabase auth if needed
      // Note: This might affect other sessions, use with caution
      // await this.supabase.auth.signOut()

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

      // Sign out from Supabase auth
      await this.supabase.auth.signOut()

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

      // Get from database using the function that includes email
      const { data, error } = await this.supabase
        .rpc('get_user_with_email', { user_uuid: id })

      if (error) {
        this.logger.error('Error fetching user:', error)
        return null
      }

      if (!data || data.length === 0) {
        return null
      }

      const user = data[0]
      
      // Cache user
      await this.cacheUser(user)

      return user
    } catch (error) {
      this.logger.error('Get user error:', error)
      return null
    }
  }

  async getUserByEmail(email: string): Promise<User | null> {
    try {
      // Use the function that searches by email
      const { data, error } = await this.supabase
        .rpc('find_user_by_email', { user_email: email })

      if (error) {
        this.logger.error('Error fetching user by email:', error)
        return null
      }

      if (!data || data.length === 0) {
        return null
      }

      return data[0]
    } catch (error) {
      this.logger.error('Get user by email error:', error)
      return null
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
        if (error.code === 'PGRST116') {
          return null // No rows returned
        }
        this.logger.error('Error fetching user by username:', error)
        return null
      }

      return data
    } catch (error) {
      this.logger.error('Get user by username error:', error)
      return null
    }
  }

  async updateUser(id: string, userData: Partial<User>): Promise<User> {
    try {
      // Remove fields that shouldn't be updated directly
      const { id: _, email, created_at, permissions, ...updateData } = userData

      const { data, error } = await this.supabase
        .from('users')
        .update(updateData)
        .eq('id', id)
        .select()
        .single()

      if (error) {
        this.logger.error('Error updating user:', error)
        throw new Error('Failed to update user')
      }

      // Clear cache
      await this.redis.del(`user:${id}`)

      // Get updated user with email
      const updatedUser = await this.getUser(id)
      if (!updatedUser) {
        throw new Error('Failed to fetch updated user')
      }

      this.logger.info(`User updated: ${id}`)
      return updatedUser
    } catch (error) {
      this.logger.error('Update user error:', error)
      throw error
    }
  }

  async deleteUser(id: string): Promise<void> {
    try {
      // Delete from public.users (this will cascade due to foreign key)
      const { error: profileError } = await this.supabase
        .from('users')
        .delete()
        .eq('id', id)

      if (profileError) {
        this.logger.error('Error deleting user profile:', profileError)
        throw new Error('Failed to delete user profile')
      }

      // Delete from auth.users
      const { error: authError } = await this.supabase.auth.admin.deleteUser(id)
      
      if (authError) {
        this.logger.error('Error deleting auth user:', authError)
        // Profile is already deleted, log but don't throw
      }

      // Clear cache and sessions
      await this.redis.del(`user:${id}`)
      await this.logoutAll(id)

      this.logger.info(`User deleted: ${id}`)
    } catch (error) {
      this.logger.error('Delete user error:', error)
      throw error
    }
  }

  async blockUser(id: string, reason: string, duration?: number): Promise<void> {
    try {
      const blockedUntil = duration ? new Date(Date.now() + duration * 1000).toISOString() : null

      const { error } = await this.supabase
        .from('users')
        .update({ 
          is_blocked: true, 
          blocked_reason: reason,
          blocked_until: blockedUntil
        })
        .eq('id', id)

      if (error) {
        this.logger.error('Error blocking user:', error)
        throw new Error('Failed to block user')
      }

      // Logout all sessions
      await this.logoutAll(id)

      // Clear cache
      await this.redis.del(`user:${id}`)

      this.logger.info(`User blocked: ${id}`)
    } catch (error) {
      this.logger.error('Block user error:', error)
      throw error
    }
  }

  async unblockUser(id: string): Promise<void> {
    try {
      const { error } = await this.supabase
        .from('users')
        .update({ 
          is_blocked: false, 
          blocked_reason: null,
          blocked_until: null
        })
        .eq('id', id)

      if (error) {
        this.logger.error('Error unblocking user:', error)
        throw new Error('Failed to unblock user')
      }

      // Clear cache
      await this.redis.del(`user:${id}`)

      this.logger.info(`User unblocked: ${id}`)
    } catch (error) {
      this.logger.error('Unblock user error:', error)
      throw error
    }
  }

  // ==================== SEARCH & LISTING METHODS ====================

  async searchUsers(query: string, filters?: any, pagination?: any): Promise<{ users: User[], total: number }> {
    try {
      let queryBuilder = this.supabase
        .from('users')
        .select('*', { count: 'exact' })

      // Add search conditions
      if (query) {
        queryBuilder = queryBuilder.or(`full_name.ilike.%${query}%,username.ilike.%${query}%`)
      }

      // Add filters
      if (filters?.role) {
        queryBuilder = queryBuilder.eq('role', filters.role)
      }
      if (filters?.membership_tier) {
        queryBuilder = queryBuilder.eq('membership_tier', filters.membership_tier)
      }
      if (filters?.email_verified !== undefined) {
        queryBuilder = queryBuilder.eq('email_verified', filters.email_verified)
      }
      if (filters?.is_blocked !== undefined) {
        queryBuilder = queryBuilder.eq('is_blocked', filters.is_blocked)
      }

      // Add pagination
      if (pagination) {
        const offset = (pagination.page - 1) * pagination.limit
        queryBuilder = queryBuilder.range(offset, offset + pagination.limit - 1)
      }

      const { data, error, count } = await queryBuilder

      if (error) {
        this.logger.error('Error searching users:', error)
        throw new Error('Search failed')
      }

      return {
        users: data || [],
        total: count || 0
      }
    } catch (error) {
      this.logger.error('Search users error:', error)
      throw error
    }
  }

  async listUsers(filters?: any, pagination?: any): Promise<{ users: User[], total: number }> {
    return this.searchUsers('', filters, pagination)
  }

  // ==================== VERIFICATION METHODS ====================

  async sendEmailVerification(userId: string): Promise<void> {
    try {
      const user = await this.getUser(userId)
      if (!user || !user.email) {
        throw new Error('User not found or email not available')
      }

      // Generate verification token
      const token = crypto.randomBytes(32).toString('hex')
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000) // 24 hours

      // Store token
      const { error } = await this.supabase
        .from('email_verification_tokens')
        .insert({
          user_id: userId,
          token,
          expires_at: expiresAt.toISOString()
        })

      if (error) {
        this.logger.error('Error storing verification token:', error)
        throw new Error('Failed to generate verification token')
      }

      // Send email (implement your email service here)
      // await this.sendVerificationEmail(user.email, token)

      this.logger.info(`Email verification sent to user: ${userId}`)
    } catch (error) {
      this.logger.error('Send email verification error:', error)
      throw error
    }
  }

  async verifyEmail(token: string): Promise<void> {
    try {
      // Find token
      const { data: tokenData, error: tokenError } = await this.supabase
        .from('email_verification_tokens')
        .select('*')
        .eq('token', token)
        .eq('verified', false)
        .single()

      if (tokenError || !tokenData) {
        throw new Error('Invalid or expired verification token')
      }

      // Check expiry
      if (new Date(tokenData.expires_at) < new Date()) {
        throw new Error('Verification token has expired')
      }

      // Mark as verified
      const { error: updateTokenError } = await this.supabase
        .from('email_verification_tokens')
        .update({ verified: true })
        .eq('id', tokenData.id)

      if (updateTokenError) {
        throw new Error('Failed to update verification token')
      }

      // Update user
      const { error: updateUserError } = await this.supabase
        .from('users')
        .update({ email_verified: true })
        .eq('id', tokenData.user_id)

      if (updateUserError) {
        throw new Error('Failed to update user verification status')
      }

      // Clear cache
      await this.redis.del(`user:${tokenData.user_id}`)

      this.logger.info(`Email verified for user: ${tokenData.user_id}`)
    } catch (error) {
      this.logger.error('Email verification error:', error)
      throw error
    }
  }

  async sendPhoneVerification(userId: string): Promise<void> {
    try {
      const user = await this.getUser(userId)
      if (!user || !user.phone) {
        throw new Error('User not found or phone not available')
      }

      // Generate 6-digit code
      const code = Math.floor(100000 + Math.random() * 900000).toString()
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000) // 10 minutes

      // Store code
      const { error } = await this.supabase
        .from('phone_verification_codes')
        .insert({
          user_id: userId,
          phone: user.phone,
          code,
          expires_at: expiresAt.toISOString()
        })

      if (error) {
        this.logger.error('Error storing verification code:', error)
        throw new Error('Failed to generate verification code')
      }

      // Send SMS (implement your SMS service here)
      // await this.sendVerificationSMS(user.phone, code)

      this.logger.info(`Phone verification sent to user: ${userId}`)
    } catch (error) {
      this.logger.error('Send phone verification error:', error)
      throw error
    }
  }

  async verifyPhone(userId: string, code: string): Promise<void> {
    try {
      // Find code
      const { data: codeData, error: codeError } = await this.supabase
        .from('phone_verification_codes')
        .select('*')
        .eq('user_id', userId)
        .eq('code', code)
        .eq('verified', false)
        .order('created_at', { ascending: false })
        .limit(1)
        .single()

      if (codeError || !codeData) {
        throw new Error('Invalid verification code')
      }

      // Check expiry
      if (new Date(codeData.expires_at) < new Date()) {
        throw new Error('Verification code has expired')
      }

      // Mark as verified
      const { error: updateCodeError } = await this.supabase
        .from('phone_verification_codes')
        .update({ verified: true })
        .eq('id', codeData.id)

      if (updateCodeError) {
        throw new Error('Failed to update verification code')
      }

      // Update user
      const { error: updateUserError } = await this.supabase
        .from('users')
        .update({ phone_verified: true })
        .eq('id', userId)

      if (updateUserError) {
        throw new Error('Failed to update user verification status')
      }

      // Clear cache
      await this.redis.del(`user:${userId}`)

      this.logger.info(`Phone verified for user: ${userId}`)
    } catch (error) {
      this.logger.error('Phone verification error:', error)
      throw error
    }
  }

  // ==================== PASSWORD MANAGEMENT METHODS ====================

  async changePassword(userId: string, oldPassword: string, newPassword: string): Promise<void> {
    try {
      // Get user from auth
      const { data: authUser, error: authError } = await this.supabase.auth.admin.getUserById(userId)
      
      if (authError || !authUser.user) {
        throw new Error('User not found')
      }

      // Verify old password by attempting to sign in
      const { error: verifyError } = await this.supabase.auth.signInWithPassword({
        email: authUser.user.email!,
        password: oldPassword
      })

      if (verifyError) {
        throw new Error('Current password is incorrect')
      }

      // Update password
      const { error: updateError } = await this.supabase.auth.admin.updateUserById(userId, {
        password: newPassword
      })

      if (updateError) {
        throw new Error('Failed to update password')
      }

      // Log password change
      await this.logActivity(userId, 'password_changed', {})

      this.logger.info(`Password changed for user: ${userId}`)
    } catch (error) {
      this.logger.error('Change password error:', error)
      throw error
    }
  }

  async resetPasswordRequest(email: string): Promise<void> {
    try {
      // Check if user exists
      const user = await this.getUserByEmail(email)
      if (!user) {
        // Don't reveal if user exists
        return
      }

      // Generate reset token
      const token = crypto.randomBytes(32).toString('hex')
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000) // 1 hour

      // Store token
      const { error } = await this.supabase
        .from('password_reset_tokens')
        .insert({
          user_id: user.id,
          token,
          expires_at: expiresAt.toISOString()
        })

      if (error) {
        this.logger.error('Error storing reset token:', error)
        throw new Error('Failed to generate reset token')
      }

      // Send reset email (implement your email service here)
      // await this.sendPasswordResetEmail(email, token)

      this.logger.info(`Password reset requested for: ${email}`)
    } catch (error) {
      this.logger.error('Password reset request error:', error)
      throw error
    }
  }

  async resetPassword(token: string, newPassword: string): Promise<void> {
    try {
      // Find token
      const { data: tokenData, error: tokenError } = await this.supabase
        .from('password_reset_tokens')
        .select('*')
        .eq('token', token)
        .eq('used', false)
        .single()

      if (tokenError || !tokenData) {
        throw new Error('Invalid or expired reset token')
      }

      // Check expiry
      if (new Date(tokenData.expires_at) < new Date()) {
        throw new Error('Reset token has expired')
      }

      // Update password
      const { error: updateError } = await this.supabase.auth.admin.updateUserById(tokenData.user_id, {
        password: newPassword
      })

      if (updateError) {
        throw new Error('Failed to update password')
      }

      // Mark token as used
      const { error: markUsedError } = await this.supabase
        .from('password_reset_tokens')
        .update({ used: true })
        .eq('id', tokenData.id)

      if (markUsedError) {
        this.logger.error('Error marking token as used:', markUsedError)
      }

      // Logout all sessions
      await this.logoutAll(tokenData.user_id)

      this.logger.info(`Password reset for user: ${tokenData.user_id}`)
    } catch (error) {
      this.logger.error('Password reset error:', error)
      throw error
    }
  }

  // ==================== TWO-FACTOR AUTHENTICATION METHODS ====================

  async enable2FA(userId: string): Promise<{ secret: string; qr_code: string }> {
    try {
      // Generate secret (implement with speakeasy or similar)
      const secret = crypto.randomBytes(20).toString('hex')
      
      // Generate backup codes
      const backupCodes = Array.from({ length: 10 }, () => crypto.randomBytes(4).toString('hex'))

      // Store secret
      const { error } = await this.supabase
        .from('two_factor_secrets')
        .upsert({
          user_id: userId,
          secret,
          backup_codes: backupCodes,
          enabled: false
        })

      if (error) {
        this.logger.error('Error storing 2FA secret:', error)
        throw new Error('Failed to enable 2FA')
      }

      // Generate QR code URL (implement with qrcode library)
      const qrCode = `data:image/svg+xml;base64,${Buffer.from('<svg>QR Code placeholder</svg>').toString('base64')}`

      return {
        secret,
        qr_code: qrCode
      }
    } catch (error) {
      this.logger.error('Enable 2FA error:', error)
      throw error
    }
  }

  async verify2FA(userId: string, token: string): Promise<void> {
    try {
      // Get 2FA secret
      const { data: secretData, error: secretError } = await this.supabase
        .from('two_factor_secrets')
        .select('*')
        .eq('user_id', userId)
        .single()

      if (secretError || !secretData) {
        throw new Error('2FA not set up for this user')
      }

      // Verify token (implement with speakeasy or similar)
      // For now, just check if it's a 6-digit number
      if (!/^\d{6}$/.test(token)) {
        throw new Error('Invalid 2FA token')
      }

      // Enable 2FA
      const { error: enableError } = await this.supabase
        .from('two_factor_secrets')
        .update({ 
          enabled: true,
          enabled_at: new Date().toISOString()
        })
        .eq('user_id', userId)

      if (enableError) {
        throw new Error('Failed to enable 2FA')
      }

      this.logger.info(`2FA enabled for user: ${userId}`)
    } catch (error) {
      this.logger.error('Verify 2FA error:', error)
      throw error
    }
  }

  async disable2FA(userId: string, token: string): Promise<void> {
    try {
      // Verify current token first
      await this.verify2FA(userId, token)

      // Disable 2FA
      const { error } = await this.supabase
        .from('two_factor_secrets')
        .update({ enabled: false })
        .eq('user_id', userId)

      if (error) {
        throw new Error('Failed to disable 2FA')
      }

      this.logger.info(`2FA disabled for user: ${userId}`)
    } catch (error) {
      this.logger.error('Disable 2FA error:', error)
      throw error
    }
  }

  // ==================== PROFILE MANAGEMENT METHODS ====================

  async updateProfile(userId: string, profileData: Partial<User>): Promise<User> {
    return this.updateUser(userId, profileData)
  }

  async updatePreferences(userId: string, preferences: Partial<any>): Promise<User> {
    try {
      // Get current user
      const user = await this.getUser(userId)
      if (!user) {
        throw new Error('User not found')
      }

      // Merge preferences
      const updatedPreferences = { ...user.preferences, ...preferences }

      return this.updateUser(userId, { preferences: updatedPreferences })
    } catch (error) {
      this.logger.error('Update preferences error:', error)
      throw error
    }
  }

  async updatePlatformAccess(userId: string, access: any): Promise<User> {
    try {
      // Update platform access in separate table
      for (const [platform, accessData] of Object.entries(access)) {
        await this.supabase
          .from('user_platform_access')
          .upsert({
            user_id: userId,
            platform,
            enabled: (accessData as any).enabled,
            access_data: accessData
          })
      }

      // Return updated user
      const user = await this.getUser(userId)
      if (!user) {
        throw new Error('User not found')
      }

      return user
    } catch (error) {
      this.logger.error('Update platform access error:', error)
      throw error
    }
  }

  // ==================== ROLE & PERMISSION MANAGEMENT METHODS ====================

  async assignRole(userId: string, role: string): Promise<void> {
    try {
      const { error } = await this.supabase
        .from('users')
        .update({ role })
        .eq('id', userId)

      if (error) {
        this.logger.error('Error assigning role:', error)
        throw new Error('Failed to assign role')
      }

      // Clear cache
      await this.redis.del(`user:${userId}`)

      this.logger.info(`Role assigned to user ${userId}: ${role}`)
    } catch (error) {
      this.logger.error('Assign role error:', error)
      throw error
    }
  }

  async addPermission(userId: string, permission: string): Promise<void> {
    // Permissions are role-based in this implementation
    throw new Error('Use role-based permissions')
  }

  async removePermission(userId: string, permission: string): Promise<void> {
    // Permissions are role-based in this implementation
    throw new Error('Use role-based permissions')
  }

  async checkPermission(userId: string, permission: string): Promise<boolean> {
    try {
      const user = await this.getUser(userId)
      if (!user) {
        return false
      }

      const permissions = this.getRolePermissions(user.role)
      return permissions.includes(permission)
    } catch (error) {
      this.logger.error('Check permission error:', error)
      return false
    }
  }

  // ==================== ANALYTICS METHODS ====================

  async getUserStats(userId: string): Promise<any> {
    try {
      const user = await this.getUser(userId)
      if (!user) {
        throw new Error('User not found')
      }

      // Get login count from activity log
      const { data: loginCount } = await this.supabase
        .from('user_activity_log')
        .select('id', { count: 'exact' })
        .eq('user_id', userId)
        .eq('activity_type', 'login')

      // Get last login
      const { data: lastLogin } = await this.supabase
        .from('user_activity_log')
        .select('created_at')
        .eq('user_id', userId)
        .eq('activity_type', 'login')
        .order('created_at', { ascending: false })
        .limit(1)

      return {
        user_id: userId,
        login_count: loginCount?.length || 0,
        last_login: lastLogin?.[0]?.created_at || null,
        account_age_days: Math.floor((Date.now() - new Date(user.created_at).getTime()) / (1000 * 60 * 60 * 24)),
        loyalty_points: user.loyalty_points,
        membership_tier: user.membership_tier,
        verification_status: {
          email_verified: user.email_verified,
          phone_verified: user.phone_verified
        }
      }
    } catch (error) {
      this.logger.error('Get user stats error:', error)
      throw error
    }
  }

  async getPlatformStats(): Promise<any> {
    try {
      // Get total users
      const { data: totalUsers, count: userCount } = await this.supabase
        .from('users')
        .select('id', { count: 'exact' })

      // Get users by role
      const { data: roleStats } = await this.supabase
        .from('users')
        .select('role')

      // Get users by membership tier
      const { data: tierStats } = await this.supabase
        .from('users')
        .select('membership_tier')

      // Count by role
      const roleCounts = roleStats?.reduce((acc: any, user: any) => {
        acc[user.role] = (acc[user.role] || 0) + 1
        return acc
      }, {}) || {}

      // Count by tier
      const tierCounts = tierStats?.reduce((acc: any, user: any) => {
        acc[user.membership_tier] = (acc[user.membership_tier] || 0) + 1
        return acc
      }, {}) || {}

      return {
        total_users: userCount || 0,
        users_by_role: roleCounts,
        users_by_tier: tierCounts,
        generated_at: new Date().toISOString()
      }
    } catch (error) {
      this.logger.error('Get platform stats error:', error)
      throw error
    }
  }

  // ==================== SESSION MANAGEMENT METHODS ====================

  async getUserSessions(userId: string): Promise<any[]> {
    try {
      const { data, error } = await this.supabase
        .from('user_sessions')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })

      if (error) {
        this.logger.error('Error fetching user sessions:', error)
        throw new Error('Failed to fetch sessions')
      }

      return data || []
    } catch (error) {
      this.logger.error('Get user sessions error:', error)
      throw error
    }
  }

  async terminateSession(userId: string, sessionId: string): Promise<void> {
    try {
      // Remove from database
      const { error } = await this.supabase
        .from('user_sessions')
        .delete()
        .eq('user_id', userId)
        .eq('session_id', sessionId)

      if (error) {
        this.logger.error('Error terminating session:', error)
        throw new Error('Failed to terminate session')
      }

      // Remove from Redis
      const sessionKey = `session:${userId}:${sessionId}`
      await this.redis.del(sessionKey)

      this.logger.info(`Session terminated: ${sessionId} for user: ${userId}`)
    } catch (error) {
      this.logger.error('Terminate session error:', error)
      throw error
    }
  }

  // ==================== UTILITY METHODS ====================

  private generateSessionId(): string {
    return crypto.randomBytes(32).toString('hex')
  }

  private generateTokens(payload: Omit<JWTPayload, 'iat' | 'exp'>): { access_token: string; refresh_token: string; expires_in: number } {
    const accessToken = jwt.sign(payload, this.jwtSecret, { expiresIn: '15m' })
    const refreshToken = jwt.sign(
      { userId: payload.userId, sessionId: payload.sessionId }, 
      this.jwtRefreshSecret, 
      { expiresIn: '7d' }
    )
    
    return { 
      access_token: accessToken, 
      refresh_token: refreshToken, 
      expires_in: 900 // 15 minutes
    }
  }

  private getRolePermissions(role: string): string[] {
    const permissions: Record<string, string[]> = {
      SUPERADMIN: [
        'user.read', 'user.write', 'user.delete', 'admin.access', 'moderator.access',
        'business.manage', 'content.moderate', 'system.configure', 'analytics.view',
        'payments.process', 'orders.manage', 'products.manage', 'bookings.manage',
        'crypto.trade', 'properties.list', 'services.offer', 'social.post',
        'jobs.post', 'sports.manage', 'media.upload'
      ],
      ADMIN: [
        'user.read', 'user.write', 'admin.access', 'moderator.access',
        'content.moderate', 'analytics.view', 'orders.manage', 'products.manage',
        'bookings.manage', 'properties.list', 'services.offer', 'jobs.post',
        'sports.manage', 'media.upload'
      ],
      MODERATOR: [
        'user.read', 'moderator.access', 'content.moderate', 'social.post', 'media.upload'
      ],
      BUSINESS_OWNER: [
        'user.read', 'user.write', 'business.manage', 'products.manage',
        'orders.manage', 'bookings.manage', 'properties.list', 'services.offer',
        'jobs.post', 'media.upload'
      ],
      PREMIUM_USER: [
        'user.read', 'user.write', 'crypto.trade', 'properties.list',
        'services.offer', 'social.post', 'jobs.post', 'sports.manage', 'media.upload'
      ],
      VERIFIED_USER: [
        'user.read', 'user.write', 'social.post', 'media.upload'
      ],
      USER: [
        'user.read', 'user.write', 'social.post', 'media.upload'
      ],
      GUEST: [
        'user.read'
      ]
    }
    
    return permissions[role] || []
  }

  private async storeSession(userId: string, sessionId: string, refreshToken: string, client: string): Promise<void> {
    const sessionKey = `session:${userId}:${sessionId}`
    const sessionData = {
      userId,
      sessionId,
      refreshToken,
      client,
      createdAt: new Date().toISOString()
    }
    
    // Store in Redis with 7 day expiry
    await this.redis.setex(sessionKey, 7 * 24 * 60 * 60, JSON.stringify(sessionData))
    
    // Also store in database
    await this.supabase
      .from('user_sessions')
      .upsert({
        user_id: userId,
        session_id: sessionId,
        access_token_hash: crypto.createHash('sha256').update(refreshToken).digest('hex'),
        refresh_token_hash: crypto.createHash('sha256').update(refreshToken).digest('hex'),
        client_type: client,
        expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
      })
  }

  private async cacheUser(user: User): Promise<void> {
    await this.redis.setex(`user:${user.id}`, 60 * 60, JSON.stringify(user)) // 1 hour cache
  }

  private sanitizeUser(user: User): Omit<User, 'password_hash'> {
    const { ...sanitized } = user
    return sanitized
  }

  private async updateLastLogin(userId: string): Promise<void> {
    await this.logActivity(userId, 'login', {})
  }

  private async logLoginAttempt(userId: string | null, email: string, success: boolean, failureReason?: string): Promise<void> {
    await this.supabase
      .from('login_attempts')
      .insert({
        user_id: userId,
        email,
        success,
        failure_reason: failureReason,
        ip_address: '0.0.0.0', // Would get from request in real implementation
        created_at: new Date().toISOString()
      })
  }

  private async logActivity(userId: string, activityType: string, activityData: any): Promise<void> {
    await this.supabase
      .from('user_activity_log')
      .insert({
        user_id: userId,
        activity_type: activityType,
        activity_data: activityData,
        created_at: new Date().toISOString()
      })
  }

  private async createExtendedProfile(userId: string): Promise<void> {
    await this.supabase
      .from('user_extended_profiles')
      .insert({
        user_id: userId,
        verification_level: 'basic',
        profile_completion: 20
      })
  }

  private async initializePlatformAccess(userId: string, role: string, membershipTier: string): Promise<void> {
    const platforms = ['ecommerce', 'travel', 'crypto_hub', 'real_estate', 'services', 'social', 'jobs', 'sports_live', 'media']
    
    const accessData = platforms.map(platform => ({
      user_id: userId,
      platform,
      enabled: true,
      access_data: {
        role,
        membership_tier: membershipTier,
        granted_at: new Date().toISOString()
      }
    }))

    await this.supabase
      .from('user_platform_access')
      .insert(accessData)
  }
}