/**
 * Cache Service HTTP API
 * Production-ready REST API for cache operations
 */

import express from 'express'
import helmet from 'helmet'
import cors from 'cors'
import compression from 'compression'
import { AdvancedCacheService, createCacheService } from './advanced-cache-service'
import winston from 'winston'
import { register, collectDefaultMetrics, Counter, Histogram, Gauge } from 'prom-client'

// Prometheus metrics
collectDefaultMetrics()
const httpRequestsTotal = new Counter({
  name: 'cache_http_requests_total',
  help: 'Total number of HTTP requests',
  labelNames: ['method', 'route', 'status_code']
})

const httpRequestDuration = new Histogram({
  name: 'cache_http_request_duration_seconds',
  help: 'Duration of HTTP requests in seconds',
  labelNames: ['method', 'route']
})

const cacheOperationsTotal = new Counter({
  name: 'cache_operations_total',
  help: 'Total number of cache operations',
  labelNames: ['operation', 'result']
})

const cacheHitRatio = new Gauge({
  name: 'cache_hit_ratio',
  help: 'Cache hit ratio (0-1)'
})

// Logger setup
const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  defaultMeta: { service: 'cache-service' },
  transports: [
    new winston.transports.File({ filename: 'error.log', level: 'error' }),
    new winston.transports.File({ filename: 'combined.log' }),
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.simple()
      )
    })
  ]
})

class CacheAPI {
  private app: express.Application
  private cacheService: AdvancedCacheService
  private server: any

  constructor() {
    this.app = express()
    this.cacheService = createCacheService()
    this.setupMiddleware()
    this.setupRoutes()
    this.setupMetrics()
    this.setupErrorHandling()
  }

  private setupMiddleware(): void {
    // Security middleware
    this.app.use(helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          scriptSrc: ["'self'"],
          imgSrc: ["'self'", "data:", "https:"]
        }
      }
    }))

    // CORS
    this.app.use(cors({
      origin: process.env.ALLOWED_ORIGINS?.split(',') || ['http://localhost:3000'],
      credentials: true
    }))

    // Compression
    this.app.use(compression())

    // Body parsing
    this.app.use(express.json({ limit: '10mb' }))
    this.app.use(express.urlencoded({ extended: true, limit: '10mb' }))

    // Request logging
    this.app.use((req, res, next) => {
      const start = Date.now()
      
      res.on('finish', () => {
        const duration = Date.now() - start
        logger.info({
          method: req.method,
          url: req.url,
          status: res.statusCode,
          duration,
          ip: req.ip,
          userAgent: req.get('User-Agent')
        })

        // Update metrics
        httpRequestsTotal.inc({
          method: req.method,
          route: req.route?.path || req.path,
          status_code: res.statusCode.toString()
        })

        httpRequestDuration
          .labels(req.method, req.route?.path || req.path)
          .observe(duration / 1000)
      })

      next()
    })
  }

  private setupRoutes(): void {
    // Health check
    this.app.get('/health', async (req, res) => {
      try {
        const health = await this.cacheService.healthCheck()
        res.status(health.status === 'healthy' ? 200 : 503).json(health)
      } catch (error) {
        logger.error('Health check failed:', error)
        const errorMessage = typeof error === 'object' && error !== null && 'message' in error ? (error as { message?: string }).message : String(error)
        res.status(503).json({ status: 'unhealthy', error: errorMessage })
      }
    })

    // Metrics endpoint
    this.app.get('/metrics', async (req, res) => {
      try {
        res.set('Content-Type', register.contentType)
        res.end(await register.metrics())
      } catch (error) {
        logger.error('Metrics endpoint error:', error)
        res.status(500).json({ error: 'Failed to generate metrics' })
      }
    })

    // Cache stats
    this.app.get('/stats', async (req, res) => {
      try {
        const stats = await this.cacheService.getStats()
        res.json(stats)
      } catch (error) {
        logger.error('Stats endpoint error:', error)
        res.status(500).json({ error: 'Failed to get stats' })
      }
    })

    // Get single value
    this.app.get('/cache/:key', async (req, res) => {
      const startTime = Date.now()
      try {
        const { key } = req.params
        const value = await this.cacheService.get(key)
        
        if (value !== null) {
          cacheOperationsTotal.inc({ operation: 'get', result: 'hit' })
          res.json({ key, value, cached: true })
        } else {
          cacheOperationsTotal.inc({ operation: 'get', result: 'miss' })
          res.status(404).json({ key, cached: false, message: 'Key not found' })
        }
      } catch (error) {
        cacheOperationsTotal.inc({ operation: 'get', result: 'error' })
        logger.error(`Get operation failed for key ${req.params.key}:`, error)
        res.status(500).json({ error: 'Cache get operation failed' })
      }
    })

    // Get multiple values
    this.app.post('/cache/mget', async (req, res) => {
      try {
        const { keys } = req.body
        
        if (!Array.isArray(keys)) {
          return res.status(400).json({ error: 'Keys must be an array' })
        }

        const values = await this.cacheService.mget(keys)
        const results = keys.map((key, index) => ({
          key,
          value: values[index],
          cached: values[index] !== null
        }))

        cacheOperationsTotal.inc({ operation: 'mget', result: 'success' })
        res.json(results)
      } catch (error) {
        cacheOperationsTotal.inc({ operation: 'mget', result: 'error' })
        logger.error('Mget operation failed:', error)
        res.status(500).json({ error: 'Cache mget operation failed' })
      }
    })

    // Set single value
    this.app.put('/cache/:key', async (req, res) => {
      try {
        const { key } = req.params
        const { value, ttl, tags, version } = req.body

        await this.cacheService.set(key, value, ttl, tags, version)
        
        cacheOperationsTotal.inc({ operation: 'set', result: 'success' })
        res.json({ key, cached: true, message: 'Value cached successfully' })
      } catch (error) {
        cacheOperationsTotal.inc({ operation: 'set', result: 'error' })
        logger.error(`Set operation failed for key ${req.params.key}:`, error)
        res.status(500).json({ error: 'Cache set operation failed' })
      }
    })

    // Set multiple values
    this.app.post('/cache/mset', async (req, res) => {
      try {
        const { entries } = req.body
        
        if (!Array.isArray(entries)) {
          return res.status(400).json({ error: 'Entries must be an array' })
        }

        await this.cacheService.mset(entries)
        
        cacheOperationsTotal.inc({ operation: 'mset', result: 'success' })
        res.json({ 
          cached: true, 
          count: entries.length,
          message: 'Values cached successfully' 
        })
      } catch (error) {
        cacheOperationsTotal.inc({ operation: 'mset', result: 'error' })
        logger.error('Mset operation failed:', error)
        res.status(500).json({ error: 'Cache mset operation failed' })
      }
    })

    // Delete single value
    this.app.delete('/cache/:key', async (req, res) => {
      try {
        const { key } = req.params
        await this.cacheService.delete(key)
        
        cacheOperationsTotal.inc({ operation: 'delete', result: 'success' })
        res.json({ key, deleted: true, message: 'Key deleted successfully' })
      } catch (error) {
        cacheOperationsTotal.inc({ operation: 'delete', result: 'error' })
        logger.error(`Delete operation failed for key ${req.params.key}:`, error)
        res.status(500).json({ error: 'Cache delete operation failed' })
      }
    })

    // Invalidate by tag
    this.app.delete('/cache/tags/:tag', async (req, res) => {
      try {
        const { tag } = req.params
        await this.cacheService.invalidateByTag(tag)
        
        cacheOperationsTotal.inc({ operation: 'invalidate_tag', result: 'success' })
        res.json({ tag, invalidated: true, message: 'Tag invalidated successfully' })
      } catch (error) {
        cacheOperationsTotal.inc({ operation: 'invalidate_tag', result: 'error' })
        logger.error(`Tag invalidation failed for tag ${req.params.tag}:`, error)
        res.status(500).json({ error: 'Tag invalidation failed' })
      }
    })

    // Invalidate by pattern
    this.app.delete('/cache/patterns/:pattern', async (req, res) => {
      try {
        const { pattern } = req.params
        await this.cacheService.invalidateByPattern(pattern)
        
        cacheOperationsTotal.inc({ operation: 'invalidate_pattern', result: 'success' })
        res.json({ pattern, invalidated: true, message: 'Pattern invalidated successfully' })
      } catch (error) {
        cacheOperationsTotal.inc({ operation: 'invalidate_pattern', result: 'error' })
        logger.error(`Pattern invalidation failed for pattern ${req.params.pattern}:`, error)
        res.status(500).json({ error: 'Pattern invalidation failed' })
      }
    })

    // 404 handler
    this.app.use('*', (req, res) => {
      res.status(404).json({ error: 'Endpoint not found' })
    })
  }

  private setupMetrics(): void {
    // Update cache hit ratio every 30 seconds
    setInterval(async () => {
      try {
        const stats = await this.cacheService.getStats()
        const total = stats.metrics.hits + stats.metrics.misses
        const ratio = total > 0 ? stats.metrics.hits / total : 0
        cacheHitRatio.set(ratio)
      } catch (error) {
        logger.error('Failed to update cache metrics:', error)
      }
    }, 30000)
  }

  private setupErrorHandling(): void {
    // Global error handler
    this.app.use((err: Error, req: express.Request, res: express.Response, next: express.NextFunction) => {
      logger.error('Unhandled error:', {
        error: err.message,
        stack: err.stack,
        url: req.url,
        method: req.method
      })

      res.status(500).json({
        error: 'Internal server error',
        message: process.env.NODE_ENV === 'development' ? err.message : 'Something went wrong'
      })
    })

    // Graceful shutdown
    const gracefulShutdown = (signal: string) => {
      logger.info(`Received ${signal}. Starting graceful shutdown...`)
      
      if (this.server) {
        this.server.close(async () => {
          logger.info('HTTP server closed')
          
          try {
            await this.cacheService.close()
            logger.info('Cache service closed')
            process.exit(0)
          } catch (error) {
            logger.error('Error during cache service shutdown:', error)
            process.exit(1)
          }
        })
      }
    }

    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'))
    process.on('SIGINT', () => gracefulShutdown('SIGINT'))

    process.on('uncaughtException', (error) => {
      logger.error('Uncaught Exception:', error)
      process.exit(1)
    })

    process.on('unhandledRejection', (reason, promise) => {
      logger.error('Unhandled Rejection at:', promise, 'reason:', reason)
      process.exit(1)
    })
  }

  public start(port: number = parseInt(process.env.PORT || '3002')): void {
    this.server = this.app.listen(port, '0.0.0.0', () => {
      logger.info(`🚀 Cache Service API started on port ${port}`)
      logger.info(`📊 Health check: http://localhost:${port}/health`)
      logger.info(`📈 Metrics: http://localhost:${port}/metrics`)
      logger.info(`📊 Stats: http://localhost:${port}/stats`)
    })

    this.server.on('error', (error: any) => {
      if (error.syscall !== 'listen') {
        throw error
      }

      switch (error.code) {
        case 'EACCES':
          logger.error(`Port ${port} requires elevated privileges`)
          process.exit(1)
          break
        case 'EADDRINUSE':
          logger.error(`Port ${port} is already in use`)
          process.exit(1)
          break
        default:
          throw error
      }
    })
  }
}

// Start the API if this file is run directly
if (require.main === module) {
  const api = new CacheAPI()
  api.start()
}

export { CacheAPI }