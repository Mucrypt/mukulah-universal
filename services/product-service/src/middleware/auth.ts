import { Request, Response, NextFunction } from 'express'
import jwt from 'jsonwebtoken'
import { createClient } from '@supabase/supabase-js'

// Extend Express Request type to include user
declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string
        email: string
        roles: string[]
        full_name?: string
      }
    }
  }
}

interface JWTPayload {
  sub: string
  email: string
  role?: string
  user_metadata?: any
  app_metadata?: any
}

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_ANON_KEY!
)

export const authMiddleware = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'No valid authorization token provided'
        },
        timestamp: new Date().toISOString()
      })
      return
    }

    const token = authHeader.substring(7) // Remove 'Bearer ' prefix

    // Verify JWT token with Supabase
    const { data: { user }, error } = await supabase.auth.getUser(token)

    if (error || !user) {
      res.status(401).json({
        success: false,
        error: {
          code: 'INVALID_TOKEN',
          message: 'Invalid or expired token'
        },
        timestamp: new Date().toISOString()
      })
      return
    }

    // Get user profile and roles from database
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('id, full_name, role')
      .eq('id', user.id)
      .single()

    if (profileError) {
      console.warn('Could not fetch user profile:', profileError)
    }

    // Set user information on request
    req.user = {
      id: user.id,
      email: user.email!,
      roles: profile?.role ? [profile.role] : ['user'],
      full_name: profile?.full_name || user.user_metadata?.full_name
    }

    next()
  } catch (error) {
    console.error('Auth middleware error:', error)
    
    res.status(401).json({
      success: false,
      error: {
        code: 'AUTH_ERROR',
        message: 'Authentication failed'
      },
      timestamp: new Date().toISOString()
    })
  }
}

// Optional middleware for admin-only routes
export const requireAdmin = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  if (!req.user?.roles?.includes('admin')) {
    res.status(403).json({
      success: false,
      error: {
        code: 'FORBIDDEN',
        message: 'Admin access required'
      },
      timestamp: new Date().toISOString()
    })
    return
  }
  
  next()
}

// Optional middleware for specific roles
export const requireRole = (role: string) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user?.roles?.includes(role)) {
      res.status(403).json({
        success: false,
        error: {
          code: 'FORBIDDEN',
          message: `Role '${role}' required`
        },
        timestamp: new Date().toISOString()
      })
      return
    }
    
    next()
  }
}