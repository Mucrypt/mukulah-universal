import { Request, Response, Router } from 'express'
import { ProductService } from '../services/productService'
import { 
  CreateProductRequest, 
  UpdateProductRequest, 
  ProductSearchRequest,
  BulkProductOperation,
  StockUpdateRequest,
  ProductServiceResponse
} from '../types/product'
import { validateRequest } from '../middleware/validation'
import { authMiddleware } from '../middleware/auth'
import { logger } from '../utils/logger'

export class ProductController {
  private router: Router
  private productService: ProductService

  constructor(productService: ProductService) {
    this.productService = productService
    this.router = Router()
    this.initializeRoutes()
  }

  private initializeRoutes(): void {
    // Public routes (no auth required)
    this.router.get('/search', this.searchProducts.bind(this))
    this.router.get('/:id', this.getProduct.bind(this))
    this.router.get('/:id/recommendations', this.getRecommendations.bind(this))

    // Protected routes (auth required)
    this.router.use(authMiddleware)
    
    this.router.post('/', validateRequest('createProduct'), this.createProduct.bind(this))
    this.router.put('/:id', validateRequest('updateProduct'), this.updateProduct.bind(this))
    this.router.delete('/:id', this.deleteProduct.bind(this))
    
    // Stock management
    this.router.post('/:id/stock', validateRequest('stockUpdate'), this.updateStock.bind(this))
    
    // Bulk operations
    this.router.post('/bulk', validateRequest('bulkOperation'), this.bulkOperation.bind(this))
    
    // Admin routes (require admin role)
    this.router.get('/', this.getAllProducts.bind(this))
    this.router.post('/import', this.importProducts.bind(this))
    this.router.post('/export', this.exportProducts.bind(this))
  }

  // Public endpoints
  async searchProducts(req: Request, res: Response): Promise<void> {
    try {
      const searchRequest: ProductSearchRequest = {
        query: req.query.q as string,
        category_id: req.query.category_id as string,
        brand: req.query.brand as string,
        min_price: req.query.min_price ? parseFloat(req.query.min_price as string) : undefined,
        max_price: req.query.max_price ? parseFloat(req.query.max_price as string) : undefined,
        in_stock: req.query.in_stock === 'true',
        is_featured: req.query.is_featured === 'true',
        is_on_sale: req.query.is_on_sale === 'true',
        tags: req.query.tags ? (req.query.tags as string).split(',') : undefined,
        sort_by: (req.query.sort_by as any) || 'created_at',
        sort_order: (req.query.sort_order as any) || 'desc',
        page: req.query.page ? parseInt(req.query.page as string) : 1,
        limit: Math.min(req.query.limit ? parseInt(req.query.limit as string) : 20, 100)
      }

      const result = await this.productService.searchProducts(searchRequest)
      
      this.sendResponse(res, 200, result)
    } catch (error) {
      this.handleError(res, error, 'SEARCH_PRODUCTS_FAILED')
    }
  }

  async getProduct(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params
      const includeInactive = req.query.include_inactive === 'true'
      
      const product = await this.productService.getProduct(id, includeInactive)
      
      if (!product) {
        this.sendResponse(res, 404, null, 'Product not found')
        return
      }

      this.sendResponse(res, 200, product)
    } catch (error) {
      this.handleError(res, error, 'GET_PRODUCT_FAILED')
    }
  }

  async getRecommendations(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params
      const type = (req.query.type as any) || 'similar'
      const limit = Math.min(parseInt(req.query.limit as string) || 10, 50)

      const recommendations = await this.productService.getRecommendations(id, type, limit)
      
      this.sendResponse(res, 200, recommendations)
    } catch (error) {
      this.handleError(res, error, 'GET_RECOMMENDATIONS_FAILED')
    }
  }

  // Protected endpoints
  async createProduct(req: Request, res: Response): Promise<void> {
    try {
      const productData: CreateProductRequest = req.body
      const userId = req.user?.id

      const product = await this.productService.createProduct(productData, userId)
      
      logger.info(`Product created: ${product.id} by user: ${userId}`)
      this.sendResponse(res, 201, product, 'Product created successfully')
    } catch (error) {
      this.handleError(res, error, 'CREATE_PRODUCT_FAILED')
    }
  }

  async updateProduct(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params
      const updates: UpdateProductRequest = { ...req.body, id }
      const userId = req.user?.id

      const product = await this.productService.updateProduct(id, updates, userId)
      
      logger.info(`Product updated: ${id} by user: ${userId}`)
      this.sendResponse(res, 200, product, 'Product updated successfully')
    } catch (error) {
      this.handleError(res, error, 'UPDATE_PRODUCT_FAILED')
    }
  }

  async deleteProduct(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params
      const userId = req.user?.id
      const hardDelete = req.query.hard === 'true'

      const success = await this.productService.deleteProduct(id, userId, !hardDelete)
      
      if (success) {
        logger.info(`Product deleted: ${id} by user: ${userId}`)
        this.sendResponse(res, 200, { deleted: true }, 'Product deleted successfully')
      } else {
        this.sendResponse(res, 400, null, 'Failed to delete product')
      }
    } catch (error) {
      this.handleError(res, error, 'DELETE_PRODUCT_FAILED')
    }
  }

  async updateStock(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params
      const stockUpdate: StockUpdateRequest = {
        product_id: id,
        ...req.body
      }
      const userId = req.user?.id

      const product = await this.productService.updateStock(stockUpdate, userId)
      
      logger.info(`Stock updated for product: ${id} by user: ${userId}`)
      this.sendResponse(res, 200, product, 'Stock updated successfully')
    } catch (error) {
      this.handleError(res, error, 'UPDATE_STOCK_FAILED')
    }
  }

  async bulkOperation(req: Request, res: Response): Promise<void> {
    try {
      const operation: BulkProductOperation = req.body
      const userId = req.user?.id

      const result = await this.productService.bulkOperation(operation, userId)
      
      logger.info(`Bulk operation completed: ${operation.action} on ${operation.product_ids.length} products by user: ${userId}`)
      this.sendResponse(res, 200, result, 'Bulk operation completed')
    } catch (error) {
      this.handleError(res, error, 'BULK_OPERATION_FAILED')
    }
  }

  // Admin endpoints
  async getAllProducts(req: Request, res: Response): Promise<void> {
    try {
      // Check if user has admin role
      if (!req.user?.roles?.includes('admin')) {
        this.sendResponse(res, 403, null, 'Admin access required')
        return
      }

      const searchRequest: ProductSearchRequest = {
        page: req.query.page ? parseInt(req.query.page as string) : 1,
        limit: Math.min(req.query.limit ? parseInt(req.query.limit as string) : 50, 200),
        sort_by: (req.query.sort_by as any) || 'created_at',
        sort_order: (req.query.sort_order as any) || 'desc'
      }

      const result = await this.productService.searchProducts(searchRequest)
      
      this.sendResponse(res, 200, result)
    } catch (error) {
      this.handleError(res, error, 'GET_ALL_PRODUCTS_FAILED')
    }
  }

  async importProducts(req: Request, res: Response): Promise<void> {
    try {
      // Check if user has admin role
      if (!req.user?.roles?.includes('admin')) {
        this.sendResponse(res, 403, null, 'Admin access required')
        return
      }

      // Implementation would depend on file upload handling
      this.sendResponse(res, 501, null, 'Import functionality not yet implemented')
    } catch (error) {
      this.handleError(res, error, 'IMPORT_PRODUCTS_FAILED')
    }
  }

  async exportProducts(req: Request, res: Response): Promise<void> {
    try {
      // Check if user has admin role
      if (!req.user?.roles?.includes('admin')) {
        this.sendResponse(res, 403, null, 'Admin access required')
        return
      }

      // Implementation would depend on export format
      this.sendResponse(res, 501, null, 'Export functionality not yet implemented')
    } catch (error) {
      this.handleError(res, error, 'EXPORT_PRODUCTS_FAILED')
    }
  }

  // Helper methods
  private sendResponse<T>(
    res: Response, 
    statusCode: number, 
    data: T | null, 
    message?: string
  ): void {
    const response: ProductServiceResponse<T> = {
      success: statusCode < 400,
      timestamp: new Date().toISOString()
    }

    if (data !== null) {
      response.data = data
    }

    if (message) {
      response.message = message
    }

    res.status(statusCode).json(response)
  }

  private handleError(res: Response, error: any, code: string): void {
    logger.error(`Product Controller Error [${code}]:`, error)

    const statusCode = this.getErrorStatusCode(error)
    
    this.sendResponse(res, statusCode, null, error.message || 'An unexpected error occurred')
  }

  private getErrorStatusCode(error: any): number {
    if (error.message?.includes('not found')) return 404
    if (error.message?.includes('validation')) return 400
    if (error.message?.includes('unauthorized')) return 401
    if (error.message?.includes('forbidden')) return 403
    if (error.message?.includes('conflict')) return 409
    
    return 500
  }

  public getRouter(): Router {
    return this.router
  }
}