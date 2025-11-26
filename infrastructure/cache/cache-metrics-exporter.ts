// Cache Metrics Exporter for Advanced Cache Service
// Prometheus metrics endpoint for the cache service
// Version: 1.0

import express from 'express'
import * as promClient from 'prom-client'
import { AdvancedCacheService, createCacheConfig } from './advanced-cache-service'

// Initialize Prometheus metrics
const register = new promClient.Registry()

// Cache operation metrics
const cacheHitsTotal = new promClient.Counter({
  name: 'cache_hits_total',
  help: 'Total number of cache hits',
  labelNames: ['service', 'cache_layer']
})

const cacheMissesTotal = new promClient.Counter({
  name: 'cache_misses_total', 
  help: 'Total number of cache misses',
  labelNames: ['service', 'cache_layer']
})

const cacheSetsTotal = new promClient.Counter({
  name: 'cache_sets_total',
  help: 'Total number of cache set operations',
  labelNames: ['service', 'cache_layer']
})

const cacheDeletesTotal = new promClient.Counter({
  name: 'cache_deletes_total',
  help: 'Total number of cache delete operations',
  labelNames: ['service', 'cache_layer']
})

const cacheErrorsTotal = new promClient.Counter({
  name: 'cache_errors_total',
  help: 'Total number of cache errors',
  labelNames: ['service', 'error_type']
})

// Performance metrics
const cacheResponseTime = new promClient.Histogram({
  name: 'cache_response_time_seconds',
  help: 'Cache operation response time in seconds',
  labelNames: ['service', 'operation', 'cache_layer'],
  buckets: [0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0]
})

const cacheMemoryUsage = new promClient.Gauge({
  name: 'cache_memory_usage_bytes',
  help: 'Memory usage by cache layer',
  labelNames: ['service', 'cache_layer']
})

const cacheSize = new promClient.Gauge({
  name: 'cache_size_items',
  help: 'Number of items in cache',
  labelNames: ['service', 'cache_layer']
})

// Circuit breaker metrics
const circuitBreakerState = new promClient.Gauge({
  name: 'cache_circuit_breaker_state',
  help: 'Circuit breaker state (0=closed, 1=half-open, 2=open)',
  labelNames: ['service']
})

const circuitBreakerFailures = new promClient.Gauge({
  name: 'cache_circuit_breaker_failures',
  help: 'Number of circuit breaker failures',
  labelNames: ['service']
})

// Redis cluster metrics
const redisClusterNodes = new promClient.Gauge({
  name: 'redis_cluster_nodes_total',
  help: 'Total number of Redis cluster nodes',
  labelNames: ['service']
})

const redisClusterSlotsOk = new promClient.Gauge({
  name: 'redis_cluster_slots_ok',
  help: 'Number of OK Redis cluster slots',
  labelNames: ['service']
})

const redisClusterSlotsAssigned = new promClient.Gauge({
  name: 'redis_cluster_slots_assigned',
  help: 'Number of assigned Redis cluster slots',
  labelNames: ['service']
})

// Cache hit rate
const cacheHitRate = new promClient.Gauge({
  name: 'cache_hit_rate_ratio',
  help: 'Cache hit rate as a ratio (0-1)',
  labelNames: ['service', 'cache_layer']
})

// Register all metrics
register.registerMetric(cacheHitsTotal)
register.registerMetric(cacheMissesTotal)
register.registerMetric(cacheSetsTotal)
register.registerMetric(cacheDeletesTotal)
register.registerMetric(cacheErrorsTotal)
register.registerMetric(cacheResponseTime)
register.registerMetric(cacheMemoryUsage)
register.registerMetric(cacheSize)
register.registerMetric(circuitBreakerState)
register.registerMetric(circuitBreakerFailures)
register.registerMetric(redisClusterNodes)
register.registerMetric(redisClusterSlotsOk)
register.registerMetric(redisClusterSlotsAssigned)
register.registerMetric(cacheHitRate)

// Add default Node.js metrics
promClient.collectDefaultMetrics({ register })

export class CacheMetricsExporter {
  private cache: AdvancedCacheService
  private app: express.Application
  private server: any
  private metricsInterval: NodeJS.Timeout | null = null

  constructor(cacheService: AdvancedCacheService, port: number = 9122) {
    this.cache = cacheService
    this.app = express()
    this.setupRoutes()
    this.startMetricsCollection()
    
    this.server = this.app.listen(port, () => {
      console.log(`🔍 Cache metrics server running on port ${port}`)
      console.log(`📊 Metrics available at http://localhost:${port}/metrics`)
    })
  }

  private setupRoutes(): void {
    // Prometheus metrics endpoint
    this.app.get('/metrics', async (req, res) => {
      try {
        res.set('Content-Type', register.contentType)
        res.end(await register.metrics())
      } catch (error) {
        res.status(500).end(error)
      }
    })

    // Health check endpoint
    this.app.get('/health', async (req, res) => {
      try {
        const health = await this.cache.healthCheck()
        res.json({
          status: health.status,
          timestamp: new Date().toISOString(),
          details: health.details
        })
      } catch (error) {
        res.status(500).json({
          status: 'error',
          error: error instanceof Error ? error.message : 'Unknown error',
          timestamp: new Date().toISOString()
        })
      }
    })

    // Detailed cache statistics endpoint
    this.app.get('/stats', async (req, res) => {
      try {
        const stats = await this.cache.getStats()
        res.json({
          ...stats,
          timestamp: new Date().toISOString()
        })
      } catch (error) {
        res.status(500).json({
          error: error instanceof Error ? error.message : 'Unknown error',
          timestamp: new Date().toISOString()
        })
      }
    })

    // Cache operations summary
    this.app.get('/summary', async (req, res) => {
      try {
        const stats = await this.cache.getStats()
        const totalOps = stats.metrics.hits + stats.metrics.misses + stats.metrics.sets + stats.metrics.deletes
        const hitRate = totalOps > 0 ? (stats.metrics.hits / (stats.metrics.hits + stats.metrics.misses)) : 0

        res.json({
          totalOperations: totalOps,
          hitRate: Math.round(hitRate * 100),
          avgResponseTime: Math.round(stats.metrics.avgResponseTime),
          clusterNodes: stats.cluster.nodes,
          localCacheSize: stats.local.size,
          circuitBreakerState: stats.circuitBreaker.state,
          timestamp: new Date().toISOString()
        })
      } catch (error) {
        res.status(500).json({
          error: error instanceof Error ? error.message : 'Unknown error',
          timestamp: new Date().toISOString()
        })
      }
    })
  }

  private startMetricsCollection(): void {
    // Update metrics every 15 seconds
    this.metricsInterval = setInterval(async () => {
      try {
        await this.updateMetrics()
      } catch (error) {
        console.error('Error updating metrics:', error)
      }
    }, 15000)

    // Listen to cache events for real-time metrics
    this.cache.on('metricsUpdated', (metrics) => {
      this.updatePrometheusMetrics(metrics)
    })
  }

  private async updateMetrics(): Promise<void> {
    try {
      const stats = await this.cache.getStats()
      this.updatePrometheusMetrics(stats.metrics, stats)
    } catch (error) {
      console.error('Failed to update metrics:', error)
    }
  }

  private updatePrometheusMetrics(metrics: any, fullStats?: any): void {
    const serviceName = 'advanced-cache-service'

    // Update counters (they should only increase)
    cacheHitsTotal.labels(serviceName, 'combined').inc(0)
    cacheMissesTotal.labels(serviceName, 'combined').inc(0)
    cacheSetsTotal.labels(serviceName, 'combined').inc(0)
    cacheDeletesTotal.labels(serviceName, 'combined').inc(0)
    cacheErrorsTotal.labels(serviceName, 'general').inc(0)

    // Set current values for gauges
    if (metrics.memoryUsage) {
      cacheMemoryUsage.labels(serviceName, 'local').set(metrics.memoryUsage.local || 0)
      cacheMemoryUsage.labels(serviceName, 'redis').set(metrics.memoryUsage.redis || 0)
    }

    // Cache hit rate
    const totalOps = metrics.hits + metrics.misses
    if (totalOps > 0) {
      const hitRate = metrics.hits / totalOps
      cacheHitRate.labels(serviceName, 'combined').set(hitRate)
    }

    // Full stats available
    if (fullStats) {
      // Local cache size
      if (fullStats.local) {
        cacheSize.labels(serviceName, 'local').set(fullStats.local.size || 0)
      }

      // Circuit breaker state
      if (fullStats.circuitBreaker) {
        const stateValue = fullStats.circuitBreaker.state === 'closed' ? 0 :
                          fullStats.circuitBreaker.state === 'half-open' ? 1 : 2
        circuitBreakerState.labels(serviceName).set(stateValue)
        circuitBreakerFailures.labels(serviceName).set(fullStats.circuitBreaker.failures || 0)
      }

      // Redis cluster metrics
      if (fullStats.cluster) {
        redisClusterNodes.labels(serviceName).set(fullStats.cluster.nodes || 0)
        
        // Parse cluster info if available
        if (fullStats.cluster.info && typeof fullStats.cluster.info === 'string') {
          const slotsOkMatch = fullStats.cluster.info.match(/cluster_slots_ok:(\d+)/)
          const slotsAssignedMatch = fullStats.cluster.info.match(/cluster_slots_assigned:(\d+)/)
          
          if (slotsOkMatch) {
            redisClusterSlotsOk.labels(serviceName).set(parseInt(slotsOkMatch[1]))
          }
          if (slotsAssignedMatch) {
            redisClusterSlotsAssigned.labels(serviceName).set(parseInt(slotsAssignedMatch[1]))
          }
        }
      }
    }
  }

  // Method to record cache operation timing
  public recordCacheOperation(operation: string, layer: string, duration: number): void {
    cacheResponseTime.labels('advanced-cache-service', operation, layer).observe(duration / 1000)
  }

  // Method to increment operation counters
  public incrementCounter(metric: string, labels: any = {}): void {
    const serviceName = 'advanced-cache-service'
    
    switch (metric) {
      case 'hits':
        cacheHitsTotal.labels(serviceName, labels.layer || 'combined').inc()
        break
      case 'misses':
        cacheMissesTotal.labels(serviceName, labels.layer || 'combined').inc()
        break
      case 'sets':
        cacheSetsTotal.labels(serviceName, labels.layer || 'combined').inc()
        break
      case 'deletes':
        cacheDeletesTotal.labels(serviceName, labels.layer || 'combined').inc()
        break
      case 'errors':
        cacheErrorsTotal.labels(serviceName, labels.type || 'general').inc()
        break
    }
  }

  public async close(): Promise<void> {
    if (this.metricsInterval) {
      clearInterval(this.metricsInterval)
    }
    
    if (this.server) {
      return new Promise((resolve) => {
        this.server.close(resolve)
      })
    }
  }
}

// Factory function to create and start metrics exporter
export function createMetricsExporter(cacheService: AdvancedCacheService, port?: number): CacheMetricsExporter {
  return new CacheMetricsExporter(cacheService, port)
}

// Standalone metrics server
if (require.main === module) {
  const cache = new AdvancedCacheService(createCacheConfig())
  const metricsExporter = createMetricsExporter(cache, 9122)
  
  // Graceful shutdown
  process.on('SIGTERM', async () => {
    console.log('🔽 Shutting down metrics exporter...')
    await metricsExporter.close()
    await cache.close()
    process.exit(0)
  })
}