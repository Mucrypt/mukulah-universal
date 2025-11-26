/**
 * Mukulah Universal Platform - User Service
 * 
 * Comprehensive authentication and user management microservice
 * Supporting E-commerce, Travel, Crypto Hub, Real Estate, Services,
 * Social Network, Jobs, Sports Live, and Media modules
 * 
 * Version: 1.0.0
 * Author: Mukulah Development Team
 */

import express from 'express'
import helmet from 'helmet'
import cors from 'cors'
import compression from 'compression'
import morgan from 'morgan'
import { createClient } from '@supabase/supabase-js'
import Redis from 'ioredis'
import { register, collectDefaultMetrics, Counter, Histogram, Gauge } from 'prom-client'
import winston from 'winston'
import { RateLimiterRedis } from 'rate-limiter-flexible'
import jwt from 'jsonwebtoken'
import bcrypt from 'bcryptjs'
import Joi from 'joi'
import nodemailer from 'nodemailer'
import crypto from 'crypto'
import dotenv from 'dotenv'

dotenv.config()

// ==================== INTERFACES ====================

interface User {
  id: string // UUID from auth.users
  email?: string // Retrieved from auth.users via RLS
  full_name?: string
  username?: string
  avatar_url?: string
  phone?: string
  address?: any // JSONB field for location data
  role: UserRole
  permissions?: Permission[] // Computed from role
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
  // Extended fields for compatibility with universal platform
  platform_access?: PlatformAccess
  verification?: {
    email_verified: boolean
    phone_verified: boolean
    identity_verified?: boolean
    verification_level?: 'basic' | 'intermediate' | 'advanced'
  }
  security?: {
    two_factor_enabled?: boolean
    login_attempts?: number
    last_login_at?: string
    password_changed_at?: string
  }
  profile_completion?: number
  social_links?: {
    facebook?: string
    twitter?: string
    linkedin?: string
    instagram?: string
    youtube?: string
  }
  metadata?: Record<string, any>
  is_active?: boolean
  is_blocked?: boolean
  blocked_reason?: string
  blocked_until?: string
  last_activity_at?: string
}

type UserRole = 
  | 'SUPERADMIN'
  | 'ADMIN'
  | 'USER'
  // Extended roles for universal platform compatibility
  | 'MODERATOR'
  | 'BUSINESS_OWNER'
  | 'PREMIUM_USER'
  | 'VERIFIED_USER'
  | 'GUEST'

type Permission = 
  | 'user.read'
  | 'user.write'
  | 'user.delete'
  | 'admin.access'
  | 'moderator.access'
  | 'business.manage'
  | 'content.moderate'
  | 'system.configure'
  | 'analytics.view'
  | 'payments.process'
  | 'orders.manage'
  | 'products.manage'
  | 'bookings.manage'
  | 'crypto.trade'
  | 'properties.list'
  | 'services.offer'
  | 'social.post'
  | 'jobs.post'
  | 'sports.manage'
  | 'media.upload'

interface UserPreferences {
  language?: string
  currency?: string
  dark_mode?: boolean
  notifications?: boolean
  // Extended preferences for universal platform
  timezone?: string
  email_notifications?: boolean
  push_notifications?: boolean
  sms_notifications?: boolean
  marketing_notifications?: boolean
  privacy?: {
    profile_visibility?: 'public' | 'friends' | 'private'
    show_online_status?: boolean
    allow_friend_requests?: boolean
    show_activity?: boolean
  }
  theme?: 'light' | 'dark' | 'auto'
  communication_preferences?: {
    preferred_contact_method?: 'email' | 'phone' | 'app'
    available_hours?: { start: string; end: string }
  }
  [key: string]: any // Allow additional custom preferences
}

interface PlatformAccess {
  ecommerce: { enabled: boolean; seller_approved?: boolean }
  travel: { enabled: boolean; agent_verified?: boolean }
  crypto_hub: { enabled: boolean; trading_level?: 'basic' | 'advanced' | 'professional' }
  real_estate: { enabled: boolean; agent_license?: string }
  services: { enabled: boolean; provider_verified?: boolean }
  social: { enabled: boolean; content_creator?: boolean }
  jobs: { enabled: boolean; recruiter_verified?: boolean }
  sports_live: { enabled: boolean; commentator_approved?: boolean }
  media: { enabled: boolean; storage_quota?: number }
}

interface SecurityQuestion {
  question: string
  answer_hash: string
}

interface LoginAttempt {
  ip: string
  user_agent: string
  success: boolean
  timestamp: string
  location?: string
}

interface JWTPayload {
  userId: string
  email: string
  role: UserRole
  permissions: Permission[]
  sessionId: string
  client: 'mobile' | 'web' | 'admin'
  iat: number
  exp: number
}

interface CreateUserRequest {
  email: string
  password: string
  full_name: string
  username?: string
  phone?: string
  role?: UserRole
  platform_access?: Partial<PlatformAccess>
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

interface UserService {
  // Authentication
  register(userData: CreateUserRequest, clientType: string): Promise<AuthResponse>
  login(credentials: LoginRequest): Promise<AuthResponse>
  refreshToken(refreshToken: string): Promise<AuthResponse>
  logout(userId: string, sessionId: string): Promise<void>
  logoutAll(userId: string): Promise<void>
  
  // User Management
  getUser(id: string): Promise<User | null>
  getUserByEmail(email: string): Promise<User | null>
  getUserByUsername(username: string): Promise<User | null>
  updateUser(id: string, userData: Partial<User>): Promise<User>
  deleteUser(id: string): Promise<void>
  blockUser(id: string, reason: string, duration?: number): Promise<void>
  unblockUser(id: string): Promise<void>
  
  // User Search & Listing
  searchUsers(query: string, filters?: any, pagination?: any): Promise<{ users: User[], total: number }>
  listUsers(filters?: any, pagination?: any): Promise<{ users: User[], total: number }>
  
  // Verification
  sendEmailVerification(userId: string): Promise<void>
  verifyEmail(token: string): Promise<void>
  sendPhoneVerification(userId: string): Promise<void>
  verifyPhone(userId: string, code: string): Promise<void>
  
  // Password Management
  changePassword(userId: string, oldPassword: string, newPassword: string): Promise<void>
  resetPasswordRequest(email: string): Promise<void>
  resetPassword(token: string, newPassword: string): Promise<void>
  
  // Two-Factor Authentication
  enable2FA(userId: string): Promise<{ secret: string; qr_code: string }>
  verify2FA(userId: string, token: string): Promise<void>
  disable2FA(userId: string, token: string): Promise<void>
  
  // Profile Management
  updateProfile(userId: string, profileData: Partial<User>): Promise<User>
  updatePreferences(userId: string, preferences: Partial<UserPreferences>): Promise<User>
  updatePlatformAccess(userId: string, access: Partial<PlatformAccess>): Promise<User>
  
  // Role & Permission Management
  assignRole(userId: string, role: UserRole): Promise<void>
  addPermission(userId: string, permission: Permission): Promise<void>
  removePermission(userId: string, permission: Permission): Promise<void>
  checkPermission(userId: string, permission: Permission): Promise<boolean>
  
  // Analytics
  getUserStats(userId: string): Promise<any>
  getPlatformStats(): Promise<any>
  
  // Session Management
  getUserSessions(userId: string): Promise<any[]>
  terminateSession(userId: string, sessionId: string): Promise<void>
}

// ==================== VALIDATION SCHEMAS ====================

const registerSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().min(8).pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/).required(),
  full_name: Joi.string().min(2).max(100).required(),
  username: Joi.string().alphanum().min(3).max(30).optional(),
  phone: Joi.string().pattern(/^\+[1-9]\d{1,14}$/).optional(),
  role: Joi.string().valid('USER', 'BUSINESS_OWNER', 'PREMIUM_USER').default('USER'),
  membership_tier: Joi.string().valid('basic', 'premium', 'vip').default('basic'),
  preferences: Joi.object().optional(),
  address: Joi.object().optional()
})

const loginSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().required(),
  client: Joi.string().valid('mobile', 'web', 'admin').required(),
  remember_me: Joi.boolean().default(false)
})

const updateUserSchema = Joi.object({
  full_name: Joi.string().min(2).max(100).optional(),
  username: Joi.string().alphanum().min(3).max(30).optional(),
  phone: Joi.string().pattern(/^\+[1-9]\d{1,14}$/).optional(),
  avatar_url: Joi.string().uri().optional(),
  address: Joi.object().optional(),
  preferences: Joi.object().optional(),
  membership_tier: Joi.string().valid('basic', 'premium', 'vip').optional(),
  // Extended fields
  social_links: Joi.object().optional(),
  metadata: Joi.object().optional()
})

// ==================== CONFIGURATION ====================

const JWT_SECRET = process.env.JWT_SECRET || 'your-super-secret-jwt-key'
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'your-super-secret-refresh-key'
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '15m'
const JWT_REFRESH_EXPIRES_IN = process.env.JWT_REFRESH_EXPIRES_IN || '7d'

// Logger setup
const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  transports: [
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.simple()
      )
    }),
    new winston.transports.File({ filename: 'logs/error.log', level: 'error' }),
    new winston.transports.File({ filename: 'logs/combined.log' })
  ]
})

// Create logs directory if it doesn't exist
import fs from 'fs'
if (!fs.existsSync('logs')) {
  fs.mkdirSync('logs')
}

// Metrics setup
collectDefaultMetrics()

const httpRequestsTotal = new Counter({
  name: 'http_requests_total',
  help: 'Total number of HTTP requests',
  labelNames: ['method', 'route', 'status_code']
})

const httpRequestDuration = new Histogram({
  name: 'http_request_duration_seconds',
  help: 'Duration of HTTP requests in seconds',
  labelNames: ['method', 'route', 'status_code'],
  buckets: [0.1, 0.3, 0.5, 0.7, 1, 3, 5, 7, 10]
})

const activeConnections = new Gauge({
  name: 'active_connections',
  help: 'Number of active connections'
})

const authOperationsTotal = new Counter({
  name: 'auth_operations_total',
  help: 'Total number of authentication operations',
  labelNames: ['operation', 'status']
})

const activeUsersGauge = new Gauge({
  name: 'active_users_total',
  help: 'Total number of active users'
})

// Database and cache setup
const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379')

// Email setup
const emailTransporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: parseInt(process.env.SMTP_PORT || '587'),
  secure: process.env.SMTP_SECURE === 'true',
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS
  }
})

// Rate limiting setup
const rateLimiter = new RateLimiterRedis({
  storeClient: redis,
  keyPrefix: 'user_service_rl',
  points: 100, // Number of requests
  duration: 60, // Per 60 seconds
})

const loginRateLimiter = new RateLimiterRedis({
  storeClient: redis,
  keyPrefix: 'login_rl',
  points: 5, // Number of login attempts
  duration: 300, // Per 5 minutes
})

const passwordResetRateLimiter = new RateLimiterRedis({
  storeClient: redis,
  keyPrefix: 'password_reset_rl',
  points: 3, // Number of password reset attempts
  duration: 3600, // Per hour
})

// Express app setup
const app = express()
const PORT = process.env.PORT || 3001

// Middleware
app.use(helmet())
app.use(cors({
  origin: process.env.ALLOWED_ORIGINS?.split(',') || ['http://localhost:3000'],
  credentials: true
}))
app.use(compression())
app.use(express.json({ limit: '10mb' }))
app.use(express.urlencoded({ extended: true }))

// Logging middleware
app.use(morgan('combined', {
  stream: { write: (message) => logger.info(message.trim()) }
}))

// Metrics middleware
app.use((req, res, next) => {
  const start = Date.now()
  activeConnections.inc()
  
  res.on('finish', () => {
    const duration = (Date.now() - start) / 1000
    const route = req.route?.path || req.path
    
    httpRequestsTotal
      .labels(req.method, route, res.statusCode.toString())
      .inc()
    
    httpRequestDuration
      .labels(req.method, route, res.statusCode.toString())
      .observe(duration)
    
    activeConnections.dec()
  })
  
  next()
})

// Rate limiting middleware
app.use(async (req, res, next) => {
  try {
    await rateLimiter.consume(req.ip || 'unknown')
    next()
  } catch (rejRes: any) {
    res.status(429).json({
      error: 'Too Many Requests',
      message: 'Rate limit exceeded',
      retryAfter: Math.round(rejRes.msBeforeNext / 1000) || 1
    })
  }
})

// ==================== UTILITY FUNCTIONS ====================

const hashPassword = async (password: string): Promise<string> => {
  return bcrypt.hash(password, 12)
}

const comparePassword = async (password: string, hash: string): Promise<boolean> => {
  return bcrypt.compare(password, hash)
}

const generateTokens = (payload: Omit<JWTPayload, 'iat' | 'exp'>): { accessToken: string; refreshToken: string; expiresIn: number } => {
  const accessToken = jwt.sign(payload as any, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN } as jwt.SignOptions)
  const refreshToken = jwt.sign({ userId: payload.userId, sessionId: payload.sessionId }, JWT_REFRESH_SECRET, { expiresIn: JWT_REFRESH_EXPIRES_IN } as jwt.SignOptions)
  
  // Convert expires in to seconds
  const expiresIn = JWT_EXPIRES_IN === '15m' ? 900 : 
                   JWT_EXPIRES_IN === '1h' ? 3600 : 
                   JWT_EXPIRES_IN === '1d' ? 86400 : 900
  
  return { accessToken, refreshToken, expiresIn }
}

const generateSessionId = (): string => {
  return crypto.randomBytes(32).toString('hex')
}

const getRolePermissions = (role: UserRole): Permission[] => {
  const permissions: Record<UserRole, Permission[]> = {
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

const getDefaultPlatformAccess = (role: UserRole, membershipTier: 'basic' | 'premium' | 'vip' = 'basic'): PlatformAccess => {
  const isPremium = ['PREMIUM_USER', 'BUSINESS_OWNER', 'ADMIN', 'SUPERADMIN'].includes(role) || membershipTier !== 'basic'
  const isBusiness = ['BUSINESS_OWNER', 'ADMIN', 'SUPERADMIN'].includes(role)
  const isVip = membershipTier === 'vip' || ['ADMIN', 'SUPERADMIN'].includes(role)
  
  return {
    ecommerce: { enabled: true, seller_approved: isBusiness },
    travel: { enabled: true, agent_verified: isBusiness },
    crypto_hub: { enabled: isPremium, trading_level: isVip ? 'professional' : isPremium ? 'advanced' : 'basic' },
    real_estate: { enabled: true, agent_license: isBusiness ? 'pending' : undefined },
    services: { enabled: true, provider_verified: isBusiness },
    social: { enabled: true, content_creator: isPremium },
    jobs: { enabled: true, recruiter_verified: isBusiness },
    sports_live: { enabled: true, commentator_approved: false },
    media: { enabled: true, storage_quota: isVip ? 50000 : isPremium ? 10000 : 1000 }
  }
}

const getDefaultPreferences = (): UserPreferences => ({
  currency: 'USD',
  language: 'en',
  dark_mode: false,
  notifications: true,
  // Extended preferences
  timezone: 'UTC',
  email_notifications: true,
  push_notifications: true,
  sms_notifications: false,
  marketing_notifications: false,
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
})

// ==================== IMPORT USER SERVICE ====================

import { UserServiceImpl } from './services/userService_supabase'

// Initialize User Service
const userService = new UserServiceImpl(
  supabase,
  redis,
  logger,
  JWT_SECRET,
  JWT_REFRESH_SECRET
)

// Initialize middleware
import { AuthMiddleware } from './middleware/auth'
import { ValidationMiddleware, schemas } from './middleware/validation'

const authMiddleware = new AuthMiddleware(JWT_SECRET, logger)
const validationMiddleware = new ValidationMiddleware(logger)

// ==================== ROUTES ====================

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    service: 'user-service',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    environment: process.env.NODE_ENV || 'development'
  })
})

// Metrics endpoint
app.get('/metrics', (req, res) => {
  res.set('Content-Type', register.contentType)
  res.end(register.metrics())
})

// ==================== AUTHENTICATION ROUTES ====================

// Register new user
app.post('/api/v1/auth/register', 
  validationMiddleware.validate(schemas.register),
  async (req, res) => {
    try {
      const result = await userService.register(req.body, req.body.client || 'web')
      
      authOperationsTotal.labels('register', 'success').inc()
      
      return res.status(201).json({
        success: true,
        message: 'User registered successfully',
        data: result
      })
    } catch (error: any) {
      authOperationsTotal.labels('register', 'failure').inc()
      logger.error('Registration error:', error)
      
      return res.status(400).json({
        success: false,
        error: 'Registration failed',
        message: error.message
      })
    }
  }
)

// Login
app.post('/api/v1/auth/login',
  async (req, res, next) => {
    try {
      await loginRateLimiter.consume(req.ip || 'unknown')
      next()
    } catch (rejRes: any) {
      res.status(429).json({
        error: 'Too Many Login Attempts',
        message: 'Login rate limit exceeded',
        retryAfter: Math.round(rejRes.msBeforeNext / 1000) || 1
      })
    }
  },
  validationMiddleware.validate(schemas.login),
  async (req, res) => {
    try {
      const result = await userService.login(req.body)
      
      authOperationsTotal.labels('login', 'success').inc()
      
      return res.json({
        success: true,
        message: 'Login successful',
        data: result
      })
    } catch (error: any) {
      authOperationsTotal.labels('login', 'failure').inc()
      logger.error('Login error:', error)
      
      return res.status(401).json({
        success: false,
        error: 'Login failed',
        message: error.message
      })
    }
  }
)

// Refresh token
app.post('/api/v1/auth/refresh',
  validationMiddleware.validate(schemas.refreshToken),
  async (req, res) => {
    try {
      const result = await userService.refreshToken(req.body.refresh_token)
      
      res.json({
        success: true,
        message: 'Token refreshed successfully',
        data: result
      })
    } catch (error: any) {
      logger.error('Token refresh error:', error)
      
      res.status(401).json({
        success: false,
        error: 'Token refresh failed',
        message: error.message
      })
    }
  }
)

// Logout
app.post('/api/v1/auth/logout',
  authMiddleware.authenticate,
  async (req, res) => {
    try {
      await userService.logout(req.user!.userId, req.user!.sessionId)
      
      res.json({
        success: true,
        message: 'Logged out successfully'
      })
    } catch (error: any) {
      logger.error('Logout error:', error)
      
      res.status(500).json({
        success: false,
        error: 'Logout failed',
        message: error.message
      })
    }
  }
)

// Logout from all devices
app.post('/api/v1/auth/logout-all',
  authMiddleware.authenticate,
  async (req, res) => {
    try {
      await userService.logoutAll(req.user!.userId)
      
      res.json({
        success: true,
        message: 'Logged out from all devices successfully'
      })
    } catch (error: any) {
      logger.error('Logout all error:', error)
      
      res.status(500).json({
        success: false,
        error: 'Logout failed',
        message: error.message
      })
    }
  }
)

// ==================== USER MANAGEMENT ROUTES ====================

// Get current user profile
app.get('/api/v1/users/me',
  authMiddleware.authenticate,
  async (req, res) => {
    try {
      const user = await userService.getUser(req.user!.userId)
      if (!user) {
        return res.status(404).json({
          success: false,
          error: 'User not found'
        })
      }

      return res.json({
        success: true,
        data: user
      })
    } catch (error: any) {
      logger.error('Get current user error:', error)
      return res.status(500).json({
        success: false,
        error: 'Internal server error',
        message: error.message
      })
    }
  }
)

// Get user by ID
app.get('/api/v1/users/:id',
  authMiddleware.authenticate,
  authMiddleware.requireOwnershipOrAdmin(),
  async (req, res) => {
    try {
      const user = await userService.getUser(req.params.id)
      if (!user) {
        return res.status(404).json({
          success: false,
          error: 'User not found'
        })
      }

      return res.json({
        success: true,
        data: user
      })
    } catch (error: any) {
      logger.error('Get user error:', error)
      return res.status(500).json({
        success: false,
        error: 'Internal server error',
        message: error.message
      })
    }
  }
)

// List users (admin only)
app.get('/api/v1/users',
  authMiddleware.authenticate,
  authMiddleware.authorize('user.read'),
  validationMiddleware.validate(schemas.listUsers, 'query'),
  async (req, res) => {
    try {
      const filters = {
        role: req.query.role as string,
        is_active: req.query.is_active !== undefined ? req.query.is_active === 'true' : undefined,
        is_blocked: req.query.is_blocked !== undefined ? req.query.is_blocked === 'true' : undefined,
        verification_level: req.query.verification_level as string,
        search: req.query.search as string
      }

      const pagination = {
        page: parseInt(req.query.page as string) || 1,
        limit: parseInt(req.query.limit as string) || 10
      }

      const result = await userService.listUsers(filters, pagination)
      
      res.json({
        success: true,
        data: result,
        pagination: {
          page: pagination.page,
          limit: pagination.limit,
          total: result.total,
          totalPages: Math.ceil(result.total / pagination.limit)
        }
      })
    } catch (error: any) {
      logger.error('List users error:', error)
      res.status(500).json({
        success: false,
        error: 'Internal server error',
        message: error.message
      })
    }
  }
)

// Search users
app.get('/api/v1/users/search/:query',
  authMiddleware.authenticate,
  authMiddleware.authorize('user.read'),
  async (req, res) => {
    try {
      const query = req.params.query
      const filters = {
        role: req.query.role as string,
        is_active: req.query.is_active !== undefined ? req.query.is_active === 'true' : undefined,
        is_blocked: req.query.is_blocked !== undefined ? req.query.is_blocked === 'true' : undefined
      }

      const pagination = {
        page: parseInt(req.query.page as string) || 1,
        limit: parseInt(req.query.limit as string) || 10
      }

      const result = await userService.searchUsers(query, filters, pagination)
      
      res.json({
        success: true,
        data: result,
        pagination: {
          page: pagination.page,
          limit: pagination.limit,
          total: result.total,
          totalPages: Math.ceil(result.total / pagination.limit)
        }
      })
    } catch (error: any) {
      logger.error('Search users error:', error)
      res.status(500).json({
        success: false,
        error: 'Internal server error',
        message: error.message
      })
    }
  }
)

// Update user profile
app.put('/api/v1/users/:id',
  authMiddleware.authenticate,
  authMiddleware.requireOwnershipOrAdmin(),
  validationMiddleware.validate(schemas.updateUser),
  async (req, res) => {
    try {
      const user = await userService.updateUser(req.params.id, req.body)
      
      res.json({
        success: true,
        message: 'User updated successfully',
        data: user
      })
    } catch (error: any) {
      logger.error('Update user error:', error)
      res.status(500).json({
        success: false,
        error: 'Update failed',
        message: error.message
      })
    }
  }
)

// Delete user (admin only)
app.delete('/api/v1/users/:id',
  authMiddleware.authenticate,
  authMiddleware.authorize('user.delete'),
  async (req, res) => {
    try {
      await userService.deleteUser(req.params.id)
      
      res.json({
        success: true,
        message: 'User deleted successfully'
      })
    } catch (error: any) {
      logger.error('Delete user error:', error)
      res.status(500).json({
        success: false,
        error: 'Delete failed',
        message: error.message
      })
    }
  }
)

// Block user (admin only)
app.post('/api/v1/users/:id/block',
  authMiddleware.authenticate,
  authMiddleware.authorize('user.write'),
  validationMiddleware.validate(schemas.blockUser),
  async (req, res) => {
    try {
      await userService.blockUser(req.params.id, req.body.reason, req.body.duration)
      
      res.json({
        success: true,
        message: 'User blocked successfully'
      })
    } catch (error: any) {
      logger.error('Block user error:', error)
      res.status(500).json({
        success: false,
        error: 'Block failed',
        message: error.message
      })
    }
  }
)

// Unblock user (admin only)
app.post('/api/v1/users/:id/unblock',
  authMiddleware.authenticate,
  authMiddleware.authorize('user.write'),
  async (req, res) => {
    try {
      await userService.unblockUser(req.params.id)
      
      res.json({
        success: true,
        message: 'User unblocked successfully'
      })
    } catch (error: any) {
      logger.error('Unblock user error:', error)
      res.status(500).json({
        success: false,
        error: 'Unblock failed',
        message: error.message
      })
    }
  }
)

// ==================== PASSWORD MANAGEMENT ROUTES ====================

// Change password
app.post('/api/v1/users/:id/change-password',
  authMiddleware.authenticate,
  authMiddleware.requireOwnershipOrAdmin(),
  validationMiddleware.validate(schemas.changePassword),
  async (req, res) => {
    try {
      await userService.changePassword(req.params.id, req.body.old_password, req.body.new_password)
      
      res.json({
        success: true,
        message: 'Password changed successfully'
      })
    } catch (error: any) {
      logger.error('Change password error:', error)
      res.status(400).json({
        success: false,
        error: 'Password change failed',
        message: error.message
      })
    }
  }
)

// Request password reset
app.post('/api/v1/auth/password-reset-request',
  async (req, res, next) => {
    try {
      await passwordResetRateLimiter.consume(req.ip || 'unknown')
      next()
    } catch (rejRes: any) {
      res.status(429).json({
        error: 'Too Many Password Reset Requests',
        message: 'Password reset rate limit exceeded',
        retryAfter: Math.round(rejRes.msBeforeNext / 1000) || 1
      })
    }
  },
  validationMiddleware.validate(schemas.resetPasswordRequest),
  async (req, res) => {
    try {
      await userService.resetPasswordRequest(req.body.email)
      
      res.json({
        success: true,
        message: 'Password reset instructions sent to your email'
      })
    } catch (error: any) {
      logger.error('Password reset request error:', error)
      // Don't reveal if email exists
      res.json({
        success: true,
        message: 'Password reset instructions sent to your email'
      })
    }
  }
)

// Reset password
app.post('/api/v1/auth/password-reset',
  validationMiddleware.validate(schemas.resetPassword),
  async (req, res) => {
    try {
      await userService.resetPassword(req.body.token, req.body.new_password)
      
      res.json({
        success: true,
        message: 'Password reset successfully'
      })
    } catch (error: any) {
      logger.error('Password reset error:', error)
      res.status(400).json({
        success: false,
        error: 'Password reset failed',
        message: error.message
      })
    }
  }
)

// ==================== VERIFICATION ROUTES ====================

// Send email verification
app.post('/api/v1/users/:id/verify-email',
  authMiddleware.authenticate,
  authMiddleware.requireOwnershipOrAdmin(),
  async (req, res) => {
    try {
      await userService.sendEmailVerification(req.params.id)
      
      res.json({
        success: true,
        message: 'Email verification sent successfully'
      })
    } catch (error: any) {
      logger.error('Send email verification error:', error)
      res.status(500).json({
        success: false,
        error: 'Failed to send email verification',
        message: error.message
      })
    }
  }
)

// Verify email
app.post('/api/v1/auth/verify-email/:token',
  async (req, res) => {
    try {
      await userService.verifyEmail(req.params.token)
      
      res.json({
        success: true,
        message: 'Email verified successfully'
      })
    } catch (error: any) {
      logger.error('Email verification error:', error)
      res.status(400).json({
        success: false,
        error: 'Email verification failed',
        message: error.message
      })
    }
  }
)

// Send phone verification
app.post('/api/v1/users/:id/verify-phone',
  authMiddleware.authenticate,
  authMiddleware.requireOwnershipOrAdmin(),
  async (req, res) => {
    try {
      await userService.sendPhoneVerification(req.params.id)
      
      res.json({
        success: true,
        message: 'Phone verification code sent successfully'
      })
    } catch (error: any) {
      logger.error('Send phone verification error:', error)
      res.status(500).json({
        success: false,
        error: 'Failed to send phone verification',
        message: error.message
      })
    }
  }
)

// Verify phone
app.post('/api/v1/users/:id/verify-phone-code',
  authMiddleware.authenticate,
  authMiddleware.requireOwnershipOrAdmin(),
  validationMiddleware.validate(schemas.verifyPhone),
  async (req, res) => {
    try {
      await userService.verifyPhone(req.params.id, req.body.code)
      
      res.json({
        success: true,
        message: 'Phone verified successfully'
      })
    } catch (error: any) {
      logger.error('Phone verification error:', error)
      res.status(400).json({
        success: false,
        error: 'Phone verification failed',
        message: error.message
      })
    }
  }
)

// ==================== TWO-FACTOR AUTHENTICATION ROUTES ====================

// Enable 2FA
app.post('/api/v1/users/:id/2fa/enable',
  authMiddleware.authenticate,
  authMiddleware.requireOwnershipOrAdmin(),
  async (req, res) => {
    try {
      const result = await userService.enable2FA(req.params.id)
      
      res.json({
        success: true,
        message: '2FA setup initiated',
        data: result
      })
    } catch (error: any) {
      logger.error('Enable 2FA error:', error)
      res.status(500).json({
        success: false,
        error: 'Failed to enable 2FA',
        message: error.message
      })
    }
  }
)

// Verify 2FA setup
app.post('/api/v1/users/:id/2fa/verify',
  authMiddleware.authenticate,
  authMiddleware.requireOwnershipOrAdmin(),
  validationMiddleware.validate(schemas.verify2FA),
  async (req, res) => {
    try {
      await userService.verify2FA(req.params.id, req.body.token)
      
      res.json({
        success: true,
        message: '2FA enabled successfully'
      })
    } catch (error: any) {
      logger.error('Verify 2FA error:', error)
      res.status(400).json({
        success: false,
        error: '2FA verification failed',
        message: error.message
      })
    }
  }
)

// Disable 2FA
app.post('/api/v1/users/:id/2fa/disable',
  authMiddleware.authenticate,
  authMiddleware.requireOwnershipOrAdmin(),
  validationMiddleware.validate(schemas.verify2FA),
  async (req, res) => {
    try {
      await userService.disable2FA(req.params.id, req.body.token)
      
      res.json({
        success: true,
        message: '2FA disabled successfully'
      })
    } catch (error: any) {
      logger.error('Disable 2FA error:', error)
      res.status(400).json({
        success: false,
        error: 'Failed to disable 2FA',
        message: error.message
      })
    }
  }
)

// ==================== PREFERENCES AND PROFILE ROUTES ====================

// Update user preferences
app.put('/api/v1/users/:id/preferences',
  authMiddleware.authenticate,
  authMiddleware.requireOwnershipOrAdmin(),
  validationMiddleware.validate(schemas.updatePreferences),
  async (req, res) => {
    try {
      const user = await userService.updatePreferences(req.params.id, req.body)
      
      res.json({
        success: true,
        message: 'Preferences updated successfully',
        data: user.preferences
      })
    } catch (error: any) {
      logger.error('Update preferences error:', error)
      res.status(500).json({
        success: false,
        error: 'Failed to update preferences',
        message: error.message
      })
    }
  }
)

// Update platform access
app.put('/api/v1/users/:id/platform-access',
  authMiddleware.authenticate,
  authMiddleware.authorize('business.manage'),
  async (req, res) => {
    try {
      const user = await userService.updatePlatformAccess(req.params.id, req.body)
      
      res.json({
        success: true,
        message: 'Platform access updated successfully',
        data: user.platform_access
      })
    } catch (error: any) {
      logger.error('Update platform access error:', error)
      res.status(500).json({
        success: false,
        error: 'Failed to update platform access',
        message: error.message
      })
    }
  }
)

// ==================== ROLE AND PERMISSION MANAGEMENT ROUTES ====================

// Assign role (admin only)
app.post('/api/v1/users/:id/assign-role',
  authMiddleware.authenticate,
  authMiddleware.authorize('admin.access'),
  validationMiddleware.validate(schemas.assignRole),
  async (req, res) => {
    try {
      await userService.assignRole(req.params.id, req.body.role)
      
      res.json({
        success: true,
        message: 'Role assigned successfully'
      })
    } catch (error: any) {
      logger.error('Assign role error:', error)
      res.status(500).json({
        success: false,
        error: 'Failed to assign role',
        message: error.message
      })
    }
  }
)

// Add permission (admin only)
app.post('/api/v1/users/:id/add-permission',
  authMiddleware.authenticate,
  authMiddleware.authorize('admin.access'),
  validationMiddleware.validate(schemas.addPermission),
  async (req, res) => {
    try {
      await userService.addPermission(req.params.id, req.body.permission)
      
      res.json({
        success: true,
        message: 'Permission added successfully'
      })
    } catch (error: any) {
      logger.error('Add permission error:', error)
      res.status(500).json({
        success: false,
        error: 'Failed to add permission',
        message: error.message
      })
    }
  }
)

// Remove permission (admin only)
app.post('/api/v1/users/:id/remove-permission',
  authMiddleware.authenticate,
  authMiddleware.authorize('admin.access'),
  validationMiddleware.validate(schemas.addPermission),
  async (req, res) => {
    try {
      await userService.removePermission(req.params.id, req.body.permission)
      
      res.json({
        success: true,
        message: 'Permission removed successfully'
      })
    } catch (error: any) {
      logger.error('Remove permission error:', error)
      res.status(500).json({
        success: false,
        error: 'Failed to remove permission',
        message: error.message
      })
    }
  }
)

// Check permission
app.get('/api/v1/users/:id/check-permission/:permission',
  authMiddleware.authenticate,
  authMiddleware.requireOwnershipOrAdmin(),
  async (req, res) => {
    try {
      const hasPermission = await userService.checkPermission(req.params.id, req.params.permission as any)
      
      res.json({
        success: true,
        data: {
          userId: req.params.id,
          permission: req.params.permission,
          hasPermission
        }
      })
    } catch (error: any) {
      logger.error('Check permission error:', error)
      res.status(500).json({
        success: false,
        error: 'Failed to check permission',
        message: error.message
      })
    }
  }
)

// ==================== SESSION MANAGEMENT ROUTES ====================

// Get user sessions
app.get('/api/v1/users/:id/sessions',
  authMiddleware.authenticate,
  authMiddleware.requireOwnershipOrAdmin(),
  async (req, res) => {
    try {
      const sessions = await userService.getUserSessions(req.params.id)
      
      res.json({
        success: true,
        data: sessions
      })
    } catch (error: any) {
      logger.error('Get sessions error:', error)
      res.status(500).json({
        success: false,
        error: 'Failed to get sessions',
        message: error.message
      })
    }
  }
)

// Terminate specific session
app.delete('/api/v1/users/:id/sessions/:sessionId',
  authMiddleware.authenticate,
  authMiddleware.requireOwnershipOrAdmin(),
  async (req, res) => {
    try {
      await userService.terminateSession(req.params.id, req.params.sessionId)
      
      res.json({
        success: true,
        message: 'Session terminated successfully'
      })
    } catch (error: any) {
      logger.error('Terminate session error:', error)
      res.status(500).json({
        success: false,
        error: 'Failed to terminate session',
        message: error.message
      })
    }
  }
)

// ==================== ANALYTICS ROUTES ====================

// Get user stats (admin or self)
app.get('/api/v1/users/:id/stats',
  authMiddleware.authenticate,
  authMiddleware.requireOwnershipOrAdmin(),
  async (req, res) => {
    try {
      const stats = await userService.getUserStats(req.params.id)
      
      res.json({
        success: true,
        data: stats
      })
    } catch (error: any) {
      logger.error('Get user stats error:', error)
      res.status(500).json({
        success: false,
        error: 'Failed to get user stats',
        message: error.message
      })
    }
  }
)

// Get platform stats (admin only)
app.get('/api/v1/stats/platform',
  authMiddleware.authenticate,
  authMiddleware.authorize('analytics.view'),
  async (req, res) => {
    try {
      const stats = await userService.getPlatformStats()
      
      res.json({
        success: true,
        data: stats
      })
    } catch (error: any) {
      logger.error('Get platform stats error:', error)
      res.status(500).json({
        success: false,
        error: 'Failed to get platform stats',
        message: error.message
      })
    }
  }
)

// Error handling middleware
app.use((error: Error, req: express.Request, res: express.Response, next: express.NextFunction) => {
  logger.error('Unhandled error:', error)
  res.status(500).json({
    error: 'Internal server error',
    message: process.env.NODE_ENV === 'development' ? error.message : 'Something went wrong'
  })
})

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({
    error: 'Not found',
    message: `Route ${req.method} ${req.originalUrl} not found`
  })
})

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM received, shutting down gracefully')
  process.exit(0)
})

process.on('SIGINT', () => {
  logger.info('SIGINT received, shutting down gracefully')
  process.exit(0)
})

// Start server
app.listen(PORT, () => {
  logger.info(`User service started on port ${PORT}`)
  logger.info(`Environment: ${process.env.NODE_ENV || 'development'}`)
})