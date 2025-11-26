import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import compression from 'compression'
import morgan from 'morgan'
import { config } from 'dotenv'
import { ProductService } from './services/productService'
import { ProductController } from './controllers/productController'
import { authMiddleware } from './middleware/auth'
import { errorHandler } from './middleware/errorHandler'
import { rateLimiter } from './middleware/rateLimiter'
import { logger } from './utils/logger'

// Load environment variables
config()

class ProductServiceApp {
  private app: express.Application
  private productService!: ProductService
  private productController!: ProductController
  private port: number

  constructor() {
    this.app = express()
    this.port = parseInt(process.env.PORT || '3002')
    
    this.initializeServices()
    this.initializeMiddleware()
    this.initializeRoutes()
    this.initializeErrorHandling()
  }

  private initializeServices(): void {
    // Initialize Product Service
    this.productService = new ProductService({
      supabaseUrl: process.env.SUPABASE_URL!,
      supabaseKey: process.env.SUPABASE_ANON_KEY!,
      redisUrl: process.env.REDIS_URL,
      elasticsearchUrl: process.env.ELASTICSEARCH_URL,
      enableCache: process.env.ENABLE_CACHE === 'true',
      enableSearch: process.env.ENABLE_SEARCH === 'true',
      cacheTimeout: parseInt(process.env.CACHE_TIMEOUT || '300')
    })

    // Initialize Controller
    this.productController = new ProductController(this.productService)
  }

  private initializeMiddleware(): void {
    // Security middleware
    this.app.use(helmet())
    this.app.use(cors({
      origin: process.env.CORS_ORIGIN?.split(',') || ['http://localhost:3000', 'http://localhost:19006'],
      credentials: true
    }))

    // Compression and logging
    this.app.use(compression())
    this.app.use(morgan('combined', { stream: { write: message => logger.info(message.trim()) } }))

    // Body parsing
    this.app.use(express.json({ limit: '10mb' }))
    this.app.use(express.urlencoded({ extended: true, limit: '10mb' }))

    // Rate limiting
    this.app.use('/api/', rateLimiter)
  }

  private initializeRoutes(): void {
    // Health check
    this.app.get('/health', async (req, res) => {
      try {
        const health = await this.productService.healthCheck()
        res.status(health.status === 'healthy' ? 200 : 503).json(health)
      } catch (error) {
        res.status(503).json({ status: 'unhealthy', error: (error as Error).message })
      }
    })

    // API routes
    this.app.use('/api/products', this.productController.getRouter())

    // Root endpoint
    this.app.get('/', (req, res) => {
      res.json({
        service: 'Mukulah Product Service',
        version: '1.0.0',
        status: 'running',
        endpoints: {
          health: '/health',
          products: '/api/products',
          docs: '/api/docs'
        }
      })
    })

    // 404 handler
    this.app.use('*', (req, res) => {
      res.status(404).json({
        error: 'Endpoint not found',
        path: req.originalUrl,
        method: req.method
      })
    })
  }

  private initializeErrorHandling(): void {
    this.app.use(errorHandler)
  }

  public async start(): Promise<void> {
    try {
      // Test database connection
      const health = await this.productService.healthCheck()
      if (health.status === 'unhealthy') {
        throw new Error('Service dependencies are not healthy')
      }

      this.app.listen(this.port, () => {
        logger.info(`🚀 Product Service running on port ${this.port}`)
        logger.info(`📊 Health check: ${health.status}`)
        logger.info(`🔧 Services: ${Object.entries(health.services).map(([k, v]) => `${k}:${v}`).join(', ')}`)
      })
    } catch (error) {
      logger.error('Failed to start Product Service:', error)
      process.exit(1)
    }
  }

  public async stop(): Promise<void> {
    logger.info('Shutting down Product Service...')
    await this.productService.cleanup()
    process.exit(0)
  }
}

// Handle graceful shutdown
const app = new ProductServiceApp()

process.on('SIGTERM', () => app.stop())
process.on('SIGINT', () => app.stop())

// Start the service
app.start().catch(error => {
  logger.error('Failed to start service:', error)
  process.exit(1)
})

export { ProductServiceApp }