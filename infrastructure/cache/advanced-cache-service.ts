/**
 * Advanced Cache Service with Redis Clustering
 * Mukulah Universal Platform - Production Ready
 * Version: 2.0
 */

import * as Redis from 'ioredis'
import { LRUCache } from 'lru-cache'
import { EventEmitter } from 'events'

export interface CacheConfig {
  redis: {
    cluster: string[]
    password?: string
    maxRetriesPerRequest: number
    retryDelayOnFailover: number
    enableReadyCheck: boolean
    lazyConnect: boolean
    scaleReads: 'master' | 'slave' | 'all'
    maxRedirections: number
  }
  local: {
    maxSize: number
    ttl: number
    updateAgeOnGet: boolean
    allowStale: boolean
  }
  compression: {
    enabled: boolean
    threshold: number
    algorithm: 'gzip' | 'deflate'
  }
  serialization: {
    type: 'json' | 'msgpack'
  }
  performance: {
    pipelineSize: number
    enableMetrics: boolean
    enableCircuitBreaker: boolean
  }
  defaultTTL: number
}

export interface CacheEntry<T = any> {
  data: T
  timestamp: number
  ttl: number
  tags?: string[]
  version?: string
  compressed?: boolean
}

export interface CacheMetrics {
  hits: number
  misses: number
  sets: number
  deletes: number
  errors: number
  avgResponseTime: number
  memoryUsage: {
    local: number
    redis: number
  }
}

export class AdvancedCacheService extends EventEmitter {
  private redis!: Redis.Cluster
  private localCache!: LRUCache<string, CacheEntry>
  private config: CacheConfig
  private metrics: CacheMetrics
  private circuitBreaker: {
    failures: number
    lastFailure: number
    threshold: number
    timeout: number
    state: 'closed' | 'open' | 'half-open'
  }

  constructor(config: CacheConfig) {
    super()
    this.config = config
    this.metrics = this.initializeMetrics()
    this.circuitBreaker = {
      failures: 0,
      lastFailure: 0,
      threshold: 5,
      timeout: 30000,
      state: 'closed'
    }

    this.initializeRedisCluster()
    this.initializeLocalCache()
    this.setupEventHandlers()
    this.startMetricsCollection()
  }

  private initializeMetrics(): CacheMetrics {
    return {
      hits: 0,
      misses: 0,
      sets: 0,
      deletes: 0,
      errors: 0,
      avgResponseTime: 0,
      memoryUsage: { local: 0, redis: 0 }
    }
  }

  private initializeRedisCluster(): void {
    this.redis = new Redis.Cluster(this.config.redis.cluster, {
      redisOptions: {
        password: this.config.redis.password,
        maxRetriesPerRequest: this.config.redis.maxRetriesPerRequest,
        enableReadyCheck: this.config.redis.enableReadyCheck,
        lazyConnect: this.config.redis.lazyConnect,
      },
      enableOfflineQueue: true,
      maxRedirections: this.config.redis.maxRedirections,
      scaleReads: this.config.redis.scaleReads,
      slotsRefreshTimeout: 10000,
      slotsRefreshInterval: 5000,
      retryDelayOnFailover: 100,
      // NAT mapping for Docker host access
      natMap: {
        '172.25.0.2:6379': { host: '127.0.0.1', port: 7001 },
        '172.25.0.3:6379': { host: '127.0.0.1', port: 7002 },
        '172.25.0.4:6379': { host: '127.0.0.1', port: 7003 },
        '172.25.0.5:6379': { host: '127.0.0.1', port: 7004 },
        '172.25.0.6:6379': { host: '127.0.0.1', port: 7005 },
        '172.25.0.7:6379': { host: '127.0.0.1', port: 7006 }
      }
    } as any)
  }

  private initializeLocalCache(): void {
    this.localCache = new LRUCache({
      max: this.config.local.maxSize,
      ttl: this.config.local.ttl,
      updateAgeOnGet: this.config.local.updateAgeOnGet,
      allowStale: this.config.local.allowStale,
      dispose: (value: CacheEntry, key: string) => {
        this.emit('localCacheEviction', { key, value })
      }
    })
  }

  private setupEventHandlers(): void {
    // Redis cluster events
    this.redis.on('connect', () => {
      console.log('✅ Connected to Redis cluster')
      this.emit('redisConnect')
      this.circuitBreaker.state = 'closed'
      this.circuitBreaker.failures = 0
    })

    this.redis.on('error', (error: Error) => {
      console.error('❌ Redis cluster error:', error)
      this.metrics.errors++
      this.handleCircuitBreaker(error)
      this.emit('redisError', error)
    })

    this.redis.on('ready', () => {
      console.log('🚀 Redis cluster ready')
      this.emit('redisReady')
    })

    this.redis.on('reconnecting', () => {
      console.log('🔄 Redis cluster reconnecting...')
      this.emit('redisReconnecting')
    })

    // Wait for cluster to be ready before subscribing
    this.redis.on('ready', () => {
      this.redis.subscribe('cache:invalidate', 'cache:update', 'cache:delete')
      this.redis.on('message', (channel: string, message: string) => {
        this.handleCacheMessage(channel, message)
      })
    })
  }

  private handleCircuitBreaker(error: Error): void {
    if (!this.config.performance.enableCircuitBreaker) return

    this.circuitBreaker.failures++
    this.circuitBreaker.lastFailure = Date.now()

    if (this.circuitBreaker.failures >= this.circuitBreaker.threshold) {
      this.circuitBreaker.state = 'open'
      console.warn(`🔴 Circuit breaker opened after ${this.circuitBreaker.failures} failures`)
      
      setTimeout(() => {
        this.circuitBreaker.state = 'half-open'
        console.log('🟡 Circuit breaker half-open, testing connection...')
      }, this.circuitBreaker.timeout)
    }
  }

  private isCircuitBreakerOpen(): boolean {
    return this.circuitBreaker.state === 'open'
  }

  private handleCacheMessage(channel: string, message: string): void {
    try {
      const data = JSON.parse(message)
      
      switch (channel) {
        case 'cache:invalidate':
          this.handleInvalidationMessage(data)
          break
        case 'cache:update':
          this.handleUpdateMessage(data)
          break
        case 'cache:delete':
          this.handleDeleteMessage(data)
          break
      }
    } catch (error) {
      console.error('Error processing cache message:', error)
    }
  }

  private handleInvalidationMessage(data: any): void {
    const { patterns, keys, tags } = data
    
    if (patterns) {
      patterns.forEach((pattern: string) => this.clearLocalCacheByPattern(pattern))
    }
    
    if (keys) {
      keys.forEach((key: string) => this.localCache.delete(key))
    }
    
    if (tags) {
      tags.forEach((tag: string) => this.clearLocalCacheByTag(tag))
    }

    this.emit('cacheInvalidated', data)
  }

  private handleUpdateMessage(data: any): void {
    const { key, entry } = data
    if (key && entry) {
      this.localCache.set(key, entry)
      this.emit('cacheUpdated', { key, entry })
    }
  }

  private handleDeleteMessage(data: any): void {
    const { key } = data
    if (key) {
      this.localCache.delete(key)
      this.emit('cacheDeleted', { key })
    }
  }

  private clearLocalCacheByPattern(pattern: string): void {
    const regex = new RegExp(pattern.replace(/\*/g, '.*'))
    const keysToDelete: string[] = []
    
    for (const key of this.localCache.keys()) {
      if (regex.test(key)) {
        keysToDelete.push(key)
      }
    }
    
    keysToDelete.forEach((key: string) => this.localCache.delete(key))
  }

  private clearLocalCacheByTag(tag: string): void {
    const keysToDelete: string[] = []
    
    for (const [key, entry] of this.localCache.entries()) {
      if (entry.tags?.includes(tag)) {
        keysToDelete.push(key)
      }
    }
    
    keysToDelete.forEach((key: string) => this.localCache.delete(key))
  }

  private compress(data: string): Buffer {
    if (!this.config.compression.enabled || data.length < this.config.compression.threshold) {
      return Buffer.from(data)
    }

    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const zlib = require('zlib')
    
    switch (this.config.compression.algorithm) {
      case 'gzip':
        return zlib.gzipSync(data)
      case 'deflate':
        return zlib.deflateSync(data)
      default:
        return Buffer.from(data)
    }
  }

  private decompress(buffer: Buffer, compressed: boolean): string {
    if (!compressed) {
      return buffer.toString()
    }

    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const zlib = require('zlib')
    
    switch (this.config.compression.algorithm) {
      case 'gzip':
        return zlib.gunzipSync(buffer).toString()
      case 'deflate':
        return zlib.inflateSync(buffer).toString()
      default:
        return buffer.toString()
    }
  }

  private serialize(data: any): string {
    switch (this.config.serialization.type) {
      case 'json':
        return JSON.stringify(data)
      case 'msgpack':
        try {
          // eslint-disable-next-line @typescript-eslint/no-var-requires
          const msgpack = require('msgpack5')()
          return msgpack.encode(data).toString('base64')
        } catch {
          return JSON.stringify(data)
        }
      default:
        return JSON.stringify(data)
    }
  }

  private deserialize(data: string): any {
    switch (this.config.serialization.type) {
      case 'json':
        return JSON.parse(data)
      case 'msgpack':
        try {
          // eslint-disable-next-line @typescript-eslint/no-var-requires
          const msgpack = require('msgpack5')()
          return msgpack.decode(Buffer.from(data, 'base64'))
        } catch {
          return JSON.parse(data)
        }
      default:
        return JSON.parse(data)
    }
  }

  async get<T = any>(key: string): Promise<T | null> {
    const startTime = Date.now()
    
    try {
      // L1: Check local cache first
      const localEntry = this.localCache.get(key)
      if (localEntry && this.isValidEntry(localEntry)) {
        this.metrics.hits++
        this.updateResponseTime(startTime)
        return localEntry.data as T
      }

      // Circuit breaker check
      if (this.isCircuitBreakerOpen()) {
        this.metrics.misses++
        return null
      }

      // L2: Check Redis cluster
      const redisData = await this.redis.get(key)
      if (redisData) {
        const decompressed = this.decompress(Buffer.from(redisData, 'base64'), redisData.startsWith('H4sI'))
        const entry: CacheEntry<T> = this.deserialize(decompressed)
        
        if (this.isValidEntry(entry)) {
          // Store in local cache for faster access
          this.localCache.set(key, entry)
          this.metrics.hits++
          this.updateResponseTime(startTime)
          return entry.data
        } else {
          // Expired in Redis, clean up
          await this.redis.del(key)
        }
      }

      this.metrics.misses++
      this.updateResponseTime(startTime)
      return null
    } catch (error) {
      console.error(`Cache get error for key ${key}:`, error)
      this.metrics.errors++
      this.handleCircuitBreaker(error as Error)
      return null
    }
  }

  async mget<T = any>(keys: string[]): Promise<(T | null)[]> {
    const startTime = Date.now()
    const results: (T | null)[] = new Array(keys.length).fill(null)
    const missingKeys: { index: number; key: string }[] = []

    try {
      // Check local cache first
      keys.forEach((key, index) => {
        const localEntry = this.localCache.get(key)
        if (localEntry && this.isValidEntry(localEntry)) {
          results[index] = localEntry.data as T
          this.metrics.hits++
        } else {
          missingKeys.push({ index, key })
        }
      })

      // Get missing keys from Redis
      if (missingKeys.length > 0 && !this.isCircuitBreakerOpen()) {
        const missingKeyNames = missingKeys.map(mk => mk.key)
        const redisResults = await this.redis.mget(...missingKeyNames)

        redisResults.forEach((redisData: string | null, i: number) => {
          const { index, key } = missingKeys[i]
          
          if (redisData) {
            try {
              const decompressed = this.decompress(Buffer.from(redisData, 'base64'), redisData.startsWith('H4sI'))
              const entry: CacheEntry<T> = this.deserialize(decompressed)
              
              if (this.isValidEntry(entry)) {
                results[index] = entry.data
                this.localCache.set(key, entry)
                this.metrics.hits++
              }
            } catch (error) {
              console.error(`Error processing mget result for key ${key}:`, error)
            }
          } else {
            this.metrics.misses++
          }
        })
      } else {
        this.metrics.misses += missingKeys.length
      }

      this.updateResponseTime(startTime)
      return results
    } catch (error) {
      console.error('Cache mget error:', error)
      this.metrics.errors++
      this.handleCircuitBreaker(error as Error)
      return results
    }
  }

  async set<T = any>(
    key: string,
    data: T,
    ttl: number = this.config.defaultTTL,
    tags?: string[],
    version?: string
  ): Promise<void> {
    const startTime = Date.now()
    
    try {
      const entry: CacheEntry<T> = {
        data,
        timestamp: Date.now(),
        ttl,
        tags,
        version,
        compressed: false
      }

      // Store in local cache
      this.localCache.set(key, entry)

      // Store in Redis cluster if circuit breaker allows
      if (!this.isCircuitBreakerOpen()) {
        const serialized = this.serialize(entry)
        const compressed = this.compress(serialized)
        entry.compressed = compressed.length < serialized.length
        
        await this.redis.setex(key, ttl, compressed.toString('base64'))

        // Maintain tag indexes
        if (tags && tags.length > 0) {
          await this.addToTagIndex(key, tags, ttl)
        }

        // Publish update event
        await this.redis.publish('cache:update', JSON.stringify({ key, entry }))
      }

      this.metrics.sets++
      this.updateResponseTime(startTime)
    } catch (error) {
      console.error(`Cache set error for key ${key}:`, error)
      this.metrics.errors++
      this.handleCircuitBreaker(error as Error)
    }
  }

  async mset<T = any>(entries: Array<{ key: string; data: T; ttl?: number; tags?: string[] }>): Promise<void> {
    const startTime = Date.now()
    
    try {
      // Process entries individually to avoid cross-slot pipeline issues
      const promises = entries.map(({ key, data, ttl = this.config.defaultTTL, tags }) => {
        return this.set(key, data, ttl, tags)
      })

      await Promise.all(promises)
      this.updateResponseTime(startTime)
    } catch (error) {
      console.error('Cache mset error:', error)
      this.metrics.errors++
      this.handleCircuitBreaker(error as Error)
    }
  }

  async delete(key: string): Promise<void> {
    const startTime = Date.now()
    
    try {
      // Remove from local cache
      this.localCache.delete(key)

      // Remove from Redis
      if (!this.isCircuitBreakerOpen()) {
        await this.redis.del(key)
        await this.removeFromTagIndexes(key)
        await this.redis.publish('cache:delete', JSON.stringify({ key }))
      }

      this.metrics.deletes++
      this.updateResponseTime(startTime)
    } catch (error) {
      console.error(`Cache delete error for key ${key}:`, error)
      this.metrics.errors++
      this.handleCircuitBreaker(error as Error)
    }
  }

  async invalidateByTag(tag: string): Promise<void> {
    try {
      const tagKey = `tag:${tag}`
      
      if (!this.isCircuitBreakerOpen()) {
        const keys = await this.redis.smembers(tagKey)

        if (keys.length > 0) {
          const pipeline = this.redis.pipeline()
          keys.forEach((key: string) => pipeline.del(key))
          pipeline.del(tagKey)
          await pipeline.exec()

          // Clear from local cache
          keys.forEach((key: string) => this.localCache.delete(key))

          // Publish invalidation event
          await this.redis.publish('cache:invalidate', JSON.stringify({
            type: 'tag',
            tag,
            keys
          }))
        }
      }
    } catch (error) {
      console.error(`Cache invalidate by tag error for tag ${tag}:`, error)
      this.metrics.errors++
    }
  }

  async invalidateByPattern(pattern: string): Promise<void> {
    try {
      if (!this.isCircuitBreakerOpen()) {
        const keys: string[] = []
        let cursor = '0'

        do {
          const result = await this.redis.scan(cursor, 'MATCH', pattern, 'COUNT', 1000)
          cursor = result[0]
          keys.push(...result[1])
        } while (cursor !== '0')

        if (keys.length > 0) {
          const pipeline = this.redis.pipeline()
          keys.forEach((key: string) => pipeline.del(key))
          await pipeline.exec()

          // Clear from local cache
          keys.forEach((key: string) => this.localCache.delete(key))

          // Publish invalidation event
          await this.redis.publish('cache:invalidate', JSON.stringify({
            type: 'pattern',
            pattern,
            keys
          }))
        }
      }
    } catch (error) {
      console.error(`Cache invalidate by pattern error for pattern ${pattern}:`, error)
      this.metrics.errors++
    }
  }

  private isValidEntry(entry: CacheEntry): boolean {
    return Date.now() - entry.timestamp < entry.ttl * 1000
  }

  private async addToTagIndex(key: string, tags: string[], ttl: number): Promise<void> {
    // Process tags individually to avoid cross-slot issues
    const promises = tags.map(async tag => {
      await this.redis.sadd(`tag:${tag}`, key)
      await this.redis.expire(`tag:${tag}`, Math.max(ttl, 86400))
    })
    
    await Promise.all(promises)
  }

  private async removeFromTagIndexes(key: string): Promise<void> {
    try {
      const tagKeys = await this.redis.keys('tag:*')
      if (tagKeys.length > 0) {
        const pipeline = this.redis.pipeline()
        tagKeys.forEach((tagKey: string) => pipeline.srem(tagKey, key))
        await pipeline.exec()
      }
    } catch (error) {
      console.error('Error removing from tag indexes:', error)
    }
  }

  private updateResponseTime(startTime: number): void {
    const responseTime = Date.now() - startTime
    this.metrics.avgResponseTime = (this.metrics.avgResponseTime + responseTime) / 2
  }

  private startMetricsCollection(): void {
    if (!this.config.performance.enableMetrics) return

    setInterval(() => {
      this.collectMetrics()
    }, 30000) // Collect metrics every 30 seconds
  }

  private async collectMetrics(): Promise<void> {
    try {
      // Update local cache memory usage
      this.metrics.memoryUsage.local = this.localCache.calculatedSize || 0

      // Update Redis memory usage
      if (!this.isCircuitBreakerOpen()) {
        const info = await this.redis.info('memory')
        const usedMemory = this.parseRedisInfo(info).used_memory || 0
        this.metrics.memoryUsage.redis = usedMemory
      }

      this.emit('metricsUpdated', this.metrics)
    } catch (error) {
      console.error('Error collecting metrics:', error)
    }
  }

  private parseRedisInfo(info: string): any {
    const lines = info.split('\r\n')
    const result: any = {}
    
    for (const line of lines) {
      if (line.includes(':')) {
        const [key, value] = line.split(':')
        result[key] = isNaN(Number(value)) ? value : Number(value)
      }
    }
    
    return result
  }

  async getStats(): Promise<any> {
    try {
      let clusterInfo = 'unavailable'
      if (!this.isCircuitBreakerOpen()) {
        try {
          clusterInfo = await this.redis.call('CLUSTER', 'INFO') as string
        } catch {
          clusterInfo = 'error'
        }
      }
      
      return {
        metrics: this.metrics,
        cluster: {
          status: this.redis.status,
          nodes: this.redis.nodes().length,
          info: clusterInfo
        },
        local: {
          size: this.localCache.size,
          max: this.localCache.max,
          calculatedSize: this.localCache.calculatedSize
        },
        circuitBreaker: {
          state: this.circuitBreaker.state,
          failures: this.circuitBreaker.failures,
          lastFailure: new Date(this.circuitBreaker.lastFailure).toISOString()
        }
      }
    } catch (error) {
      console.error('Cache stats error:', error)
      return { error: error instanceof Error ? error.message : 'Unknown error' }
    }
  }

  async healthCheck(): Promise<{ status: string; details: any }> {
    try {
      const startTime = Date.now()
      
      let redisHealth = 'unhealthy'
      try {
        if (!this.isCircuitBreakerOpen()) {
          await this.redis.ping()
          redisHealth = 'healthy'
        } else {
          redisHealth = 'circuit_breaker_open'
        }
      } catch (error) {
        redisHealth = 'unhealthy'
      }

      const responseTime = Date.now() - startTime

      return {
        status: redisHealth === 'healthy' ? 'healthy' : 'degraded',
        details: {
          redis: redisHealth,
          local: 'healthy',
          responseTime,
          metrics: this.metrics,
          circuitBreaker: this.circuitBreaker.state
        }
      }
    } catch (error) {
      return {
        status: 'unhealthy',
        details: { error: error instanceof Error ? error.message : 'Unknown error' }
      }
    }
  }

  async close(): Promise<void> {
    await this.redis.quit()
    this.localCache.clear()
    // Clear all event listeners
    this.removeAllListeners()
  }
}

// Configuration factory
export function createCacheConfig(overrides: Partial<CacheConfig> = {}): CacheConfig {
  const defaultConfig: CacheConfig = {
    redis: {
      cluster: [
        'localhost:7001',
        'localhost:7002',
        'localhost:7003'
      ],
      password: process.env.REDIS_PASSWORD || 'mukulah_redis_cluster_2025',
      maxRetriesPerRequest: 3,
      retryDelayOnFailover: 100,
      enableReadyCheck: true,
      lazyConnect: true,
      scaleReads: 'slave',
      maxRedirections: 16
    },
    local: {
      maxSize: 10000,
      ttl: 300000, // 5 minutes
      updateAgeOnGet: true,
      allowStale: false
    },
    compression: {
      enabled: true,
      threshold: 1024, // 1KB
      algorithm: 'gzip'
    },
    serialization: {
      type: 'json'
    },
    performance: {
      pipelineSize: 100,
      enableMetrics: true,
      enableCircuitBreaker: true
    },
    defaultTTL: 3600 // 1 hour
  }

  return { ...defaultConfig, ...overrides }
}

// Service factory
export function createCacheService(config?: Partial<CacheConfig>): AdvancedCacheService {
  return new AdvancedCacheService(createCacheConfig(config))
}