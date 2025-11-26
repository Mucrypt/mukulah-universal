/**
 * Environment Configuration for User Service
 * Validates and provides typed environment variables
 */

import dotenv from 'dotenv'

dotenv.config()

interface Config {
  // Server
  PORT: number
  NODE_ENV: string
  LOG_LEVEL: string

  // Database
  SUPABASE_URL: string
  SUPABASE_SERVICE_ROLE_KEY: string
  SUPABASE_ANON_KEY: string

  // Redis
  REDIS_URL: string

  // JWT
  JWT_SECRET: string
  JWT_REFRESH_SECRET: string
  JWT_EXPIRES_IN: string
  JWT_REFRESH_EXPIRES_IN: string

  // Email
  SMTP_HOST: string | undefined
  SMTP_PORT: number | undefined
  SMTP_SECURE: boolean | undefined
  SMTP_USER: string | undefined
  SMTP_PASS: string | undefined
  FROM_EMAIL: string | undefined

  // Security
  ALLOWED_ORIGINS: string[]
  BCRYPT_ROUNDS: number
  MAX_LOGIN_ATTEMPTS: number
  LOCKOUT_DURATION: number

  // Rate Limiting
  RATE_LIMIT_WINDOW: number
  RATE_LIMIT_MAX_REQUESTS: number
  LOGIN_RATE_LIMIT_WINDOW: number
  LOGIN_RATE_LIMIT_MAX_ATTEMPTS: number

  // Features
  ENABLE_EMAIL_VERIFICATION: boolean
  ENABLE_PHONE_VERIFICATION: boolean
  ENABLE_2FA: boolean
}

const requiredEnvVars = [
  'SUPABASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY',
  'JWT_SECRET',
  'JWT_REFRESH_SECRET'
]

// Validate required environment variables
const missingVars = requiredEnvVars.filter(varName => !process.env[varName])
if (missingVars.length > 0) {
  throw new Error(`Missing required environment variables: ${missingVars.join(', ')}`)
}

export const config: Config = {
  // Server
  PORT: parseInt(process.env.PORT || '3001'),
  NODE_ENV: process.env.NODE_ENV || 'development',
  LOG_LEVEL: process.env.LOG_LEVEL || 'info',

  // Database
  SUPABASE_URL: process.env.SUPABASE_URL!,
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY!,
  SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY || '',

  // Redis
  REDIS_URL: process.env.REDIS_URL || 'redis://localhost:6379',

  // JWT
  JWT_SECRET: process.env.JWT_SECRET!,
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET!,
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '15m',
  JWT_REFRESH_EXPIRES_IN: process.env.JWT_REFRESH_EXPIRES_IN || '7d',

  // Email
  SMTP_HOST: process.env.SMTP_HOST,
  SMTP_PORT: parseInt(process.env.SMTP_PORT || '587'),
  SMTP_SECURE: process.env.SMTP_SECURE === 'true',
  SMTP_USER: process.env.SMTP_USER,
  SMTP_PASS: process.env.SMTP_PASS,
  FROM_EMAIL: process.env.FROM_EMAIL || 'noreply@mukulah.com',

  // Security
  ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS?.split(',') || ['http://localhost:3000'],
  BCRYPT_ROUNDS: parseInt(process.env.BCRYPT_ROUNDS || '12'),
  MAX_LOGIN_ATTEMPTS: parseInt(process.env.MAX_LOGIN_ATTEMPTS || '5'),
  LOCKOUT_DURATION: parseInt(process.env.LOCKOUT_DURATION || '3600'), // 1 hour

  // Rate Limiting
  RATE_LIMIT_WINDOW: parseInt(process.env.RATE_LIMIT_WINDOW || '60'), // 1 minute
  RATE_LIMIT_MAX_REQUESTS: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '100'),
  LOGIN_RATE_LIMIT_WINDOW: parseInt(process.env.LOGIN_RATE_LIMIT_WINDOW || '300'), // 5 minutes
  LOGIN_RATE_LIMIT_MAX_ATTEMPTS: parseInt(process.env.LOGIN_RATE_LIMIT_MAX_ATTEMPTS || '5'),

  // Features
  ENABLE_EMAIL_VERIFICATION: process.env.ENABLE_EMAIL_VERIFICATION !== 'false',
  ENABLE_PHONE_VERIFICATION: process.env.ENABLE_PHONE_VERIFICATION === 'true',
  ENABLE_2FA: process.env.ENABLE_2FA !== 'false'
}

export default config