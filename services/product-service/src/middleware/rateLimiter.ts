import { Request, Response, NextFunction } from 'express'
import { RateLimiterRedis } from 'rate-limiter-flexible'
import { Redis } from 'ioredis'

const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379')

// Different rate limits for different endpoints
const rateLimiters = {
  // General API - 100 requests per minute
  general: new RateLimiterRedis({
    storeClient: redis,
    keyPrefix: 'rl_general',
    points: 100, // Number of requests
    duration: 60, // Per 60 seconds
    blockDuration: 60, // Block for 60 seconds if limit exceeded
  }),

  // Search endpoint - 50 requests per minute (more expensive)
  search: new RateLimiterRedis({
    storeClient: redis,
    keyPrefix: 'rl_search',
    points: 50,
    duration: 60,
    blockDuration: 60,
  }),

  // Create/Update operations - 20 requests per minute
  modify: new RateLimiterRedis({
    storeClient: redis,
    keyPrefix: 'rl_modify',
    points: 20,
    duration: 60,
    blockDuration: 120, // Block for 2 minutes
  }),

  // Bulk operations - 5 requests per minute
  bulk: new RateLimiterRedis({
    storeClient: redis,
    keyPrefix: 'rl_bulk',
    points: 5,
    duration: 60,
    blockDuration: 300, // Block for 5 minutes
  })
}

// Get client identifier (IP or user ID if authenticated)
const getClientId = (req: Request): string => {
  return req.user?.id || req.ip || 'anonymous'
}

// Main rate limiter middleware
export const rateLimiter = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const clientId = getClientId(req)
    let limiter = rateLimiters.general

    // Choose appropriate rate limiter based on endpoint
    if (req.path.includes('/search')) {
      limiter = rateLimiters.search
    } else if (req.path.includes('/bulk')) {
      limiter = rateLimiters.bulk
    } else if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      limiter = rateLimiters.modify
    }

    await limiter.consume(clientId)
    next()
  } catch (rateLimiterRes) {
    // Rate limit exceeded
    const secs = Math.round((rateLimiterRes as any).msBeforeNext / 1000) || 1
    
    res.set('Retry-After', String(secs))
    res.status(429).json({
      success: false,
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: `Too many requests. Try again in ${secs} seconds.`
      },
      timestamp: new Date().toISOString(),
      retryAfter: secs
    })
  }
}

// Specific rate limiter for search endpoints
export const searchRateLimiter = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const clientId = getClientId(req)
    await rateLimiters.search.consume(clientId)
    next()
  } catch (rateLimiterRes) {
    const secs = Math.round((rateLimiterRes as any).msBeforeNext / 1000) || 1
    
    res.set('Retry-After', String(secs))
    res.status(429).json({
      success: false,
      error: {
        code: 'SEARCH_RATE_LIMIT_EXCEEDED',
        message: `Too many search requests. Try again in ${secs} seconds.`
      },
      timestamp: new Date().toISOString(),
      retryAfter: secs
    })
  }
}

// Specific rate limiter for bulk operations
export const bulkRateLimiter = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const clientId = getClientId(req)
    await rateLimiters.bulk.consume(clientId)
    next()
  } catch (rateLimiterRes) {
    const secs = Math.round((rateLimiterRes as any).msBeforeNext / 1000) || 1
    
    res.set('Retry-After', String(secs))
    res.status(429).json({
      success: false,
      error: {
        code: 'BULK_RATE_LIMIT_EXCEEDED',
        message: `Too many bulk operations. Try again in ${secs} seconds.`
      },
      timestamp: new Date().toISOString(),
      retryAfter: secs
    })
  }
}