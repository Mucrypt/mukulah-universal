/**
 * Type definitions for User Service
 * Universal Platform User Management Types
 */

export type UserRole = 
  | 'super_admin'
  | 'admin'
  | 'moderator'
  | 'business_owner'
  | 'premium_user'
  | 'verified_user'
  | 'user'
  | 'guest'

export type Permission = 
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

export interface UserPreferences {
  language: string
  timezone: string
  currency: string
  notifications: {
    email: boolean
    push: boolean
    sms: boolean
    marketing: boolean
  }
  privacy: {
    profile_visibility: 'public' | 'friends' | 'private'
    show_online_status: boolean
    allow_friend_requests: boolean
    show_activity: boolean
  }
  theme: 'light' | 'dark' | 'auto'
  communication_preferences: {
    preferred_contact_method: 'email' | 'phone' | 'app'
    available_hours: { start: string; end: string }
  }
}

export interface PlatformAccess {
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

export interface SecurityQuestion {
  question: string
  answer_hash: string
}

export interface User {
  id: string
  email: string
  password_hash?: string
  full_name?: string
  username?: string
  avatar_url?: string
  phone?: string
  date_of_birth?: string
  gender?: 'male' | 'female' | 'other'
  location?: {
    country?: string
    city?: string
    address?: string
    postal_code?: string
    coordinates?: { lat: number; lng: number }
  }
  role: UserRole
  permissions: Permission[]
  preferences: UserPreferences
  platform_access: PlatformAccess
  verification: {
    email_verified: boolean
    phone_verified: boolean
    identity_verified: boolean
    verification_level: 'basic' | 'intermediate' | 'advanced'
  }
  security: {
    two_factor_enabled: boolean
    login_attempts: number
    last_login_at?: string
    password_changed_at: string
    security_questions?: SecurityQuestion[]
  }
  profile_completion: number
  subscription: {
    plan: 'free' | 'premium' | 'business' | 'enterprise'
    expires_at?: string
    features: string[]
  }
  social_links?: {
    facebook?: string
    twitter?: string
    linkedin?: string
    instagram?: string
    youtube?: string
  }
  metadata: Record<string, any>
  is_active: boolean
  is_blocked: boolean
  blocked_reason?: string | undefined
  blocked_until?: string | undefined
  created_at: string
  updated_at: string
  last_activity_at?: string
}

export interface LoginAttempt {
  ip: string
  user_agent: string
  success: boolean
  timestamp: string
  location?: string
}

export interface JWTPayload {
  userId: string
  email: string
  role: UserRole
  permissions: Permission[]
  sessionId: string
  client: 'mobile' | 'web' | 'admin'
  iat: number
  exp: number
}

export interface CreateUserRequest {
  email: string
  password: string
  full_name: string
  username?: string
  phone?: string
  role?: UserRole
  platform_access?: Partial<PlatformAccess>
}

export interface LoginRequest {
  email: string
  password: string
  client: 'mobile' | 'web' | 'admin'
  remember_me?: boolean
}

export interface AuthResponse {
  user: Omit<User, 'password_hash'>
  tokens: {
    access_token: string
    refresh_token: string
    expires_in: number
  }
  session_id: string
}

export interface UserService {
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