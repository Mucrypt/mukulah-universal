/**
 * Authentication Middleware for User Service
 * Handles JWT verification and authorization
 */

import { Request, Response, NextFunction } from 'express'
import jwt from 'jsonwebtoken'
import { JWTPayload, Permission } from '../types/user'
import winston from 'winston'

// Extend Express Request interface
declare global {
  namespace Express {
    interface Request {
      user?: JWTPayload
    }
  }
}

export class AuthMiddleware {
  private jwtSecret: string
  private logger: winston.Logger

  constructor(jwtSecret: string, logger: winston.Logger) {
    this.jwtSecret = jwtSecret
    this.logger = logger
  }

  // Verify JWT token
  authenticate = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const authHeader = req.headers.authorization
      
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        res.status(401).json({ 
          error: 'Unauthorized', 
          message: 'Missing or invalid authorization header' 
        })
        return
      }

      const token = authHeader.substring(7) // Remove 'Bearer ' prefix

      const decoded = jwt.verify(token, this.jwtSecret) as JWTPayload
      req.user = decoded
      
      next()
    } catch (error) {
      this.logger.warn('Authentication failed:', error)
      res.status(401).json({ 
        error: 'Unauthorized', 
        message: 'Invalid or expired token' 
      })
    }
  }

  // Check if user has required permission
  authorize = (requiredPermission: Permission) => {
    return (req: Request, res: Response, next: NextFunction): void => {
      if (!req.user) {
        res.status(401).json({ 
          error: 'Unauthorized', 
          message: 'Authentication required' 
        })
        return
      }

      if (!req.user.permissions.includes(requiredPermission)) {
        res.status(403).json({ 
          error: 'Forbidden', 
          message: `Required permission: ${requiredPermission}` 
        })
        return
      }

      next()
    }
  }

  // Check if user has any of the required roles
  requireRole = (allowedRoles: string[]) => {
    return (req: Request, res: Response, next: NextFunction): void => {
      if (!req.user) {
        res.status(401).json({ 
          error: 'Unauthorized', 
          message: 'Authentication required' 
        })
        return
      }

      if (!allowedRoles.includes(req.user.role)) {
        res.status(403).json({ 
          error: 'Forbidden', 
          message: `Required role: ${allowedRoles.join(' or ')}` 
        })
        return
      }

      next()
    }
  }

  // Optional authentication - doesn't fail if no token
  optionalAuth = (req: Request, res: Response, next: NextFunction) => {
    try {
      const authHeader = req.headers.authorization
      
      if (authHeader && authHeader.startsWith('Bearer ')) {
        const token = authHeader.substring(7)
        const decoded = jwt.verify(token, this.jwtSecret) as JWTPayload
        req.user = decoded
      }
      
      next()
    } catch (error) {
      // Continue without authentication
      next()
    }
  }

  // Ensure user can only access their own resources or is admin
  requireOwnershipOrAdmin = (userIdParam: string = 'id') => {
    return (req: Request, res: Response, next: NextFunction): void => {
      if (!req.user) {
        res.status(401).json({ 
          error: 'Unauthorized', 
          message: 'Authentication required' 
        })
        return
      }

      const targetUserId = req.params[userIdParam]
      const isOwner = req.user.userId === targetUserId
      const isAdmin = ['admin', 'super_admin'].includes(req.user.role)

      if (!isOwner && !isAdmin) {
        res.status(403).json({ 
          error: 'Forbidden', 
          message: 'Can only access your own resources' 
        })
        return
      }

      next()
    }
  }
}