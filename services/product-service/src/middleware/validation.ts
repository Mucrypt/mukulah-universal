import { Request, Response, NextFunction } from 'express'
import Joi from 'joi'

// Validation schemas
const schemas = {
  createProduct: Joi.object({
    name: Joi.string().min(1).max(255).required(),
    description: Joi.string().max(5000).optional(),
    short_description: Joi.string().max(500).optional(),
    price: Joi.number().min(0).required(),
    original_price: Joi.number().min(0).optional(),
    cost_price: Joi.number().min(0).optional(),
    category_id: Joi.string().uuid().optional(),
    brand: Joi.string().max(100).optional(),
    sku: Joi.string().max(100).optional(),
    barcode: Joi.string().max(100).optional(),
    weight: Joi.number().min(0).optional(),
    dimensions: Joi.object().optional(),
    images: Joi.array().items(Joi.object()).optional(),
    image_url: Joi.string().uri().optional(),
    stock_quantity: Joi.number().integer().min(0).default(0),
    min_stock_level: Joi.number().integer().min(0).default(5),
    is_digital: Joi.boolean().default(false),
    is_featured: Joi.boolean().default(false),
    tags: Joi.array().items(Joi.string()).optional(),
    meta_title: Joi.string().max(255).optional(),
    meta_description: Joi.string().max(500).optional(),
    seller_id: Joi.string().uuid().optional()
  }),

  updateProduct: Joi.object({
    name: Joi.string().min(1).max(255).optional(),
    description: Joi.string().max(5000).optional(),
    short_description: Joi.string().max(500).optional(),
    price: Joi.number().min(0).optional(),
    original_price: Joi.number().min(0).optional(),
    cost_price: Joi.number().min(0).optional(),
    category_id: Joi.string().uuid().optional(),
    brand: Joi.string().max(100).optional(),
    sku: Joi.string().max(100).optional(),
    barcode: Joi.string().max(100).optional(),
    weight: Joi.number().min(0).optional(),
    dimensions: Joi.object().optional(),
    images: Joi.array().items(Joi.object()).optional(),
    image_url: Joi.string().uri().optional(),
    stock_quantity: Joi.number().integer().min(0).optional(),
    min_stock_level: Joi.number().integer().min(0).optional(),
    is_digital: Joi.boolean().optional(),
    is_featured: Joi.boolean().optional(),
    is_active: Joi.boolean().optional(),
    tags: Joi.array().items(Joi.string()).optional(),
    meta_title: Joi.string().max(255).optional(),
    meta_description: Joi.string().max(500).optional(),
    seller_id: Joi.string().uuid().optional()
  }),

  stockUpdate: Joi.object({
    quantity_change: Joi.number().integer().required(),
    reason: Joi.string().valid('sale', 'return', 'adjustment', 'restock').required(),
    notes: Joi.string().max(500).optional()
  }),

  bulkOperation: Joi.object({
    action: Joi.string().valid('activate', 'deactivate', 'delete', 'update_category', 'update_price').required(),
    product_ids: Joi.array().items(Joi.string().uuid()).min(1).max(100).required(),
    data: Joi.object().when('action', {
      is: 'update_category',
      then: Joi.object({
        category_id: Joi.string().uuid().required()
      }).required()
    }).when('action', {
      is: 'update_price',
      then: Joi.object({
        price: Joi.number().min(0).required(),
        original_price: Joi.number().min(0).optional()
      }).required()
    }).optional()
  })
}

export const validateRequest = (schemaName: keyof typeof schemas) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    const schema = schemas[schemaName]
    
    if (!schema) {
      res.status(500).json({
        success: false,
        error: {
          code: 'VALIDATION_SCHEMA_NOT_FOUND',
          message: `Validation schema '${schemaName}' not found`
        },
        timestamp: new Date().toISOString()
      })
      return
    }

    const { error, value } = schema.validate(req.body, {
      abortEarly: false,
      stripUnknown: true,
      convert: true
    })

    if (error) {
      const validationErrors = error.details.map(detail => ({
        field: detail.path.join('.'),
        message: detail.message,
        value: detail.context?.value
      }))

      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request validation failed',
          details: validationErrors
        },
        timestamp: new Date().toISOString()
      })
      return
    }

    // Replace request body with validated and sanitized data
    req.body = value
    next()
  }
}

// Query parameter validation
export const validateQuery = (schema: Joi.ObjectSchema) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    const { error, value } = schema.validate(req.query, {
      abortEarly: false,
      stripUnknown: true,
      convert: true
    })

    if (error) {
      const validationErrors = error.details.map(detail => ({
        field: detail.path.join('.'),
        message: detail.message,
        value: detail.context?.value
      }))

      res.status(400).json({
        success: false,
        error: {
          code: 'QUERY_VALIDATION_ERROR',
          message: 'Query parameter validation failed',
          details: validationErrors
        },
        timestamp: new Date().toISOString()
      })
      return
    }

    req.query = value
    next()
  }
}

// Common query schemas
export const searchQuerySchema = Joi.object({
  q: Joi.string().max(100).optional(),
  category_id: Joi.string().uuid().optional(),
  brand: Joi.string().max(100).optional(),
  min_price: Joi.number().min(0).optional(),
  max_price: Joi.number().min(0).optional(),
  in_stock: Joi.boolean().optional(),
  is_featured: Joi.boolean().optional(),
  is_on_sale: Joi.boolean().optional(),
  tags: Joi.string().optional(), // Will be split into array
  sort_by: Joi.string().valid('price', 'rating', 'created_at', 'name', 'popularity').default('created_at'),
  sort_order: Joi.string().valid('asc', 'desc').default('desc'),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20)
})

export const paginationSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(200).default(50),
  sort_by: Joi.string().optional(),
  sort_order: Joi.string().valid('asc', 'desc').default('desc')
})