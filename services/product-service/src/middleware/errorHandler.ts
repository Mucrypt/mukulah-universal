import { Request, Response, NextFunction } from 'express'
import { logger } from '../utils/logger'

export const errorHandler = (
  error: any,
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  // Log the error
  logger.error('Unhandled error:', {
    error: error.message,
    stack: error.stack,
    url: req.url,
    method: req.method,
    body: req.body,
    user: req.user?.id
  })

  // Don't send error details in production
  const isDevelopment = process.env.NODE_ENV === 'development'

  // Default error response
  let statusCode = 500
  let errorResponse = {
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: isDevelopment ? error.message : 'An unexpected error occurred'
    },
    timestamp: new Date().toISOString()
  }

  // Handle specific error types
  if (error.name === 'ValidationError') {
    statusCode = 400
    errorResponse.error = {
      code: 'VALIDATION_ERROR',
      message: error.message
    }
  } else if (error.name === 'UnauthorizedError') {
    statusCode = 401
    errorResponse.error = {
      code: 'UNAUTHORIZED',
      message: 'Authentication required'
    }
  } else if (error.name === 'ForbiddenError') {
    statusCode = 403
    errorResponse.error = {
      code: 'FORBIDDEN',
      message: 'Access denied'
    }
  } else if (error.name === 'NotFoundError') {
    statusCode = 404
    errorResponse.error = {
      code: 'NOT_FOUND',
      message: 'Resource not found'
    }
  } else if (error.name === 'ConflictError') {
    statusCode = 409
    errorResponse.error = {
      code: 'CONFLICT',
      message: error.message
    }
  }

  // Include error details in development
  if (isDevelopment && error.stack) {
    errorResponse.error = {
      ...errorResponse.error,
      stack: error.stack,
      details: error.details
    } as any
  }

  res.status(statusCode).json(errorResponse)
}