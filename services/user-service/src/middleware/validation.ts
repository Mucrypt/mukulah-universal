/**
 * Validation Middleware for User Service
 * Handles request validation using Joi schemas
 */

import { Request, Response, NextFunction } from 'express'
import Joi from 'joi'
import winston from 'winston'

export class ValidationMiddleware {
  private logger: winston.Logger

  constructor(logger: winston.Logger) {
    this.logger = logger
  }

  // Generic validation middleware
  validate = (schema: Joi.ObjectSchema, property: 'body' | 'query' | 'params' = 'body') => {
    return (req: Request, res: Response, next: NextFunction): void => {
      const { error, value } = schema.validate(req[property], {
        abortEarly: false,
        allowUnknown: false,
        stripUnknown: true
      })

      if (error) {
        const errorDetails = error.details.map(detail => ({
          field: detail.path.join('.'),
          message: detail.message
        }))

        this.logger.warn('Validation error:', errorDetails)

        res.status(400).json({
          error: 'Validation Error',
          message: 'Request validation failed',
          details: errorDetails
        })
        return
      }

      // Replace the original property with validated/sanitized value
      req[property] = value
      next()
    }
  }
}

// ==================== VALIDATION SCHEMAS ====================

export const schemas = {
  register: Joi.object({
    email: Joi.string().email().required().messages({
      'string.email': 'Please provide a valid email address',
      'any.required': 'Email is required'
    }),
    password: Joi.string()
      .min(8)
      .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/)
      .required()
      .messages({
        'string.min': 'Password must be at least 8 characters long',
        'string.pattern.base': 'Password must contain at least one lowercase letter, one uppercase letter, one number, and one special character',
        'any.required': 'Password is required'
      }),
    full_name: Joi.string().min(2).max(100).required().messages({
      'string.min': 'Full name must be at least 2 characters long',
      'string.max': 'Full name cannot exceed 100 characters',
      'any.required': 'Full name is required'
    }),
    username: Joi.string().alphanum().min(3).max(30).optional().messages({
      'string.alphanum': 'Username can only contain letters and numbers',
      'string.min': 'Username must be at least 3 characters long',
      'string.max': 'Username cannot exceed 30 characters'
    }),
    phone: Joi.string().pattern(/^\\+[1-9]\\d{1,14}$/).optional().messages({
      'string.pattern.base': 'Phone number must be in international format (e.g., +1234567890)'
    }),
    role: Joi.string().valid('USER', 'ADMIN', 'SUPERADMIN').default('USER'),
    membership_tier: Joi.string().valid('basic', 'premium', 'vip').default('basic'),
    preferences: Joi.object().optional(),
    address: Joi.object().optional()
  }),

  login: Joi.object({
    email: Joi.string().email().required().messages({
      'string.email': 'Please provide a valid email address',
      'any.required': 'Email is required'
    }),
    password: Joi.string().required().messages({
      'any.required': 'Password is required'
    }),
    client: Joi.string().valid('mobile', 'web', 'admin').required().messages({
      'any.only': 'Client must be mobile, web, or admin',
      'any.required': 'Client type is required'
    }),
    remember_me: Joi.boolean().default(false)
  }),

  updateUser: Joi.object({
    full_name: Joi.string().min(2).max(100).optional(),
    username: Joi.string().alphanum().min(3).max(30).optional(),
    phone: Joi.string().pattern(/^\\+[1-9]\\d{1,14}$/).optional(),
    avatar_url: Joi.string().uri().optional(),
    address: Joi.object().optional(),
    preferences: Joi.object({
      currency: Joi.string().optional(),
      language: Joi.string().optional(),
      dark_mode: Joi.boolean().optional(),
      notifications: Joi.boolean().optional()
    }).optional(),
    membership_tier: Joi.string().valid('basic', 'premium', 'vip').optional(),
    // Extended fields for compatibility
    social_links: Joi.object({
      facebook: Joi.string().uri().optional(),
      twitter: Joi.string().uri().optional(),
      linkedin: Joi.string().uri().optional(),
      instagram: Joi.string().uri().optional(),
      youtube: Joi.string().uri().optional()
    }).optional(),
    metadata: Joi.object().optional()
  }),

  changePassword: Joi.object({
    old_password: Joi.string().required().messages({
      'any.required': 'Current password is required'
    }),
    new_password: Joi.string()
      .min(8)
      .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[@$!%*?&])[A-Za-z\\d@$!%*?&]/)
      .required()
      .messages({
        'string.min': 'New password must be at least 8 characters long',
        'string.pattern.base': 'New password must contain at least one lowercase letter, one uppercase letter, one number, and one special character',
        'any.required': 'New password is required'
      })
  }),

  resetPasswordRequest: Joi.object({
    email: Joi.string().email().required().messages({
      'string.email': 'Please provide a valid email address',
      'any.required': 'Email is required'
    })
  }),

  resetPassword: Joi.object({
    token: Joi.string().required().messages({
      'any.required': 'Reset token is required'
    }),
    new_password: Joi.string()
      .min(8)
      .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[@$!%*?&])[A-Za-z\\d@$!%*?&]/)
      .required()
      .messages({
        'string.min': 'New password must be at least 8 characters long',
        'string.pattern.base': 'New password must contain at least one lowercase letter, one uppercase letter, one number, and one special character',
        'any.required': 'New password is required'
      })
  }),

  updatePreferences: Joi.object({
    language: Joi.string().length(2).optional(),
    timezone: Joi.string().optional(),
    currency: Joi.string().length(3).optional(),
    notifications: Joi.object({
      email: Joi.boolean().optional(),
      push: Joi.boolean().optional(),
      sms: Joi.boolean().optional(),
      marketing: Joi.boolean().optional()
    }).optional(),
    privacy: Joi.object({
      profile_visibility: Joi.string().valid('public', 'friends', 'private').optional(),
      show_online_status: Joi.boolean().optional(),
      allow_friend_requests: Joi.boolean().optional(),
      show_activity: Joi.boolean().optional()
    }).optional(),
    theme: Joi.string().valid('light', 'dark', 'auto').optional(),
    communication_preferences: Joi.object({
      preferred_contact_method: Joi.string().valid('email', 'phone', 'app').optional(),
      available_hours: Joi.object({
        start: Joi.string().pattern(/^\\d{2}:\\d{2}$/).optional(),
        end: Joi.string().pattern(/^\\d{2}:\\d{2}$/).optional()
      }).optional()
    }).optional()
  }),

  listUsers: Joi.object({
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(10),
    role: Joi.string().valid('super_admin', 'admin', 'moderator', 'business_owner', 'premium_user', 'verified_user', 'user', 'guest').optional(),
    is_active: Joi.boolean().optional(),
    is_blocked: Joi.boolean().optional(),
    verification_level: Joi.string().valid('basic', 'intermediate', 'advanced').optional(),
    search: Joi.string().min(2).optional()
  }),

  blockUser: Joi.object({
    reason: Joi.string().min(5).max(500).required().messages({
      'string.min': 'Block reason must be at least 5 characters long',
      'string.max': 'Block reason cannot exceed 500 characters',
      'any.required': 'Block reason is required'
    }),
    duration: Joi.number().integer().min(60).max(86400 * 30).optional().messages({
      'number.min': 'Duration must be at least 60 seconds',
      'number.max': 'Duration cannot exceed 30 days'
    })
  }),

  assignRole: Joi.object({
    role: Joi.string().valid('super_admin', 'admin', 'moderator', 'business_owner', 'premium_user', 'verified_user', 'user', 'guest').required().messages({
      'any.only': 'Invalid role specified',
      'any.required': 'Role is required'
    })
  }),

  addPermission: Joi.object({
    permission: Joi.string().valid(
      'user.read', 'user.write', 'user.delete', 'admin.access', 'moderator.access',
      'business.manage', 'content.moderate', 'system.configure', 'analytics.view',
      'payments.process', 'orders.manage', 'products.manage', 'bookings.manage',
      'crypto.trade', 'properties.list', 'services.offer', 'social.post',
      'jobs.post', 'sports.manage', 'media.upload'
    ).required().messages({
      'any.only': 'Invalid permission specified',
      'any.required': 'Permission is required'
    })
  }),

  verify2FA: Joi.object({
    token: Joi.string().length(6).pattern(/^\\d{6}$/).required().messages({
      'string.length': '2FA token must be 6 digits',
      'string.pattern.base': '2FA token must contain only numbers',
      'any.required': '2FA token is required'
    })
  }),

  verifyPhone: Joi.object({
    code: Joi.string().length(6).pattern(/^\\d{6}$/).required().messages({
      'string.length': 'Verification code must be 6 digits',
      'string.pattern.base': 'Verification code must contain only numbers',
      'any.required': 'Verification code is required'
    })
  }),

  refreshToken: Joi.object({
    refresh_token: Joi.string().required().messages({
      'any.required': 'Refresh token is required'
    })
  })
}