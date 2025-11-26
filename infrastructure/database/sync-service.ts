// Database Synchronization Service - Fixed Version
// Keeps data synchronized between Supabase, MongoDB, and SQL Server
// Version: 1.0

import { createClient, SupabaseClient } from '@supabase/supabase-js'
import { MongoClient, Db } from 'mongodb'
import * as sql from 'mssql'
import Redis from 'ioredis'

export interface DatabaseSyncConfig {
  supabase: {
    url: string
    serviceRoleKey: string
  }
  mongodb: {
    url: string
    database: string
  }
  sqlserver: {
    server: string
    database: string
    user: string
    password: string
  }
  redis: {
    url: string
  }
  syncRules: SyncRule[]
}

export interface SyncRule {
  id: string
  source: 'supabase' | 'mongodb' | 'sqlserver'
  target: ('supabase' | 'mongodb' | 'sqlserver')[]
  table: string
  collection?: string
  mapping: FieldMapping[]
  conditions?: SyncCondition[]
  transformations?: DataTransformation[]
  realtime: boolean
  batchSize?: number
}

export interface FieldMapping {
  source: string
  target: string
  type?: 'string' | 'number' | 'boolean' | 'date' | 'json'
  transform?: (value: any) => any
}

export interface SyncCondition {
  field: string
  operator: 'eq' | 'ne' | 'gt' | 'lt' | 'in' | 'not_in'
  value: any
}

export interface DataTransformation {
  type: 'map' | 'filter' | 'aggregate' | 'enrich'
  function: (data: any) => any
}

export interface SyncEvent {
  id: string
  type: 'INSERT' | 'UPDATE' | 'DELETE'
  source: string
  table: string
  data: any
  timestamp: Date
  processed: boolean
}

/**
 * Service for synchronizing data between Supabase, MongoDB, SQL Server, and Redis.
 * 
 * Handles real-time and batch synchronization based on configurable rules, field mappings,
 * and transformation logic. Supports event queuing, processing, and retry mechanisms.
 * 
 * @remarks
 * - Initializes connections to Supabase, MongoDB, SQL Server, and Redis.
 * - Listens for real-time changes in Supabase and MongoDB.
 * - Queues sync events in Redis and processes them according to sync rules.
 * - Applies field mappings, transformations, and sync conditions.
 * - Supports batch sync and provides service statistics.
 * 
 * @example
 * ```typescript
 * const config: DatabaseSyncConfig = { ... }
 * const syncService = new DatabaseSyncService(config)
 * await syncService.initialize()
 * await syncService.start()
 * ```
 */
/**
 * The `DatabaseSyncService` class provides a unified service for synchronizing data across multiple databases,
 * including Supabase (PostgreSQL), MongoDB, SQL Server, and Redis. It supports both real-time and batch synchronization
 * based on configurable sync rules, enabling seamless data propagation and transformation between heterogeneous data sources.
 *
 * ### Features
 * - **Multi-Database Sync:** Synchronizes data between Supabase, MongoDB, and SQL Server according to defined rules.
 * - **Real-Time Listeners:** Sets up real-time listeners for Supabase and MongoDB to react instantly to data changes.
 * - **Batch Processing:** Periodically processes queued sync events for reliable batch synchronization.
 * - **Transformation & Mapping:** Supports field mapping and data transformation during sync operations.
 * - **Condition-Based Sync:** Applies sync conditions to filter which data changes are propagated.
 * - **Error Handling & Retry:** Queues failed sync events for retry and logs errors for observability.
 * - **Statistics & Monitoring:** Provides runtime statistics on sync queues and service status.
 *
 * ### Usage
 * 1. Instantiate with a `DatabaseSyncConfig` containing connection details and sync rules.
 * 2. Call `initialize()` to set up database connections and listeners.
 * 3. Use `start()` and `stop()` to control the sync service lifecycle.
 * 4. Optionally, call `getStats()` to retrieve service metrics.
 *
 * ### Example
 * ```typescript
 * const syncService = new DatabaseSyncService(config)
 * await syncService.initialize()
 * await syncService.start()
 * // ... later
 * await syncService.stop()
 * ```
 *
 * ### Thread Safety
 * - The service is designed to be single-instance and should not be started concurrently.
 *
 * @remarks
 * - Sync rules define source, target, field mappings, transformations, and conditions for each sync operation.
 * - Redis is used for event queuing, status flags, and retry management.
 * - Real-time listeners are set up only for rules with `realtime` enabled.
 *
 * @see DatabaseSyncConfig
 * @see SyncRule
 * @see SyncEvent
 * @see FieldMapping
 * @see SyncCondition
 */
export class DatabaseSyncService {
  private supabase: SupabaseClient
  private mongodb: MongoClient | null = null
  private mongoDb: Db | null = null
  private sqlPool: sql.ConnectionPool | null = null
  private redis: Redis | null = null
  private config: DatabaseSyncConfig
  private syncRules: Map<string, SyncRule>
  private isRunning = false

  constructor(config: DatabaseSyncConfig) {
    this.config = config
    this.syncRules = new Map(config.syncRules.map(rule => [rule.id, rule]))
    
    // Initialize Supabase client
    this.supabase = createClient(
      this.config.supabase.url,
      this.config.supabase.serviceRoleKey
    )
  }

  async initialize(): Promise<void> {
    try {
      // Initialize MongoDB
      this.mongodb = new MongoClient(this.config.mongodb.url)
      await this.mongodb.connect()
      this.mongoDb = this.mongodb.db(this.config.mongodb.database)

      // Initialize SQL Server
      this.sqlPool = new sql.ConnectionPool(this.config.sqlserver)
      await this.sqlPool.connect()

      // Initialize Redis
      this.redis = new Redis(this.config.redis.url)

      // Setup real-time listeners
      await this.setupRealtimeListeners()

      // Setup batch sync scheduler
      this.setupBatchSync()

      console.log('✅ Database sync service initialized')
    } catch (error) {
      console.error('❌ Failed to initialize database sync service:', error)
      throw error
    }
  }

  async start(): Promise<void> {
    if (this.isRunning) return

    this.isRunning = true
    console.log('🚀 Database sync service started')

    // Process any pending sync events
    await this.processPendingSyncEvents()
  }

  async stop(): Promise<void> {
    this.isRunning = false
    
    if (this.mongodb) {
      await this.mongodb.close()
    }
    if (this.sqlPool) {
      await this.sqlPool.close()
    }
    if (this.redis) {
      await this.redis.quit()
    }
    
    console.log('⏹️ Database sync service stopped')
  }

  private async setupRealtimeListeners(): Promise<void> {
    // Supabase real-time listeners
    for (const rule of Array.from(this.syncRules.values())) {
      if (rule.source === 'supabase' && rule.realtime) {
        this.supabase
          .channel(`sync_${rule.table}`)
          .on('postgres_changes', 
            { 
              event: '*', 
              schema: 'public', 
              table: rule.table 
            },
            (payload: any) => this.handleSupabaseChange(rule, payload)
          )
          .subscribe()
      }
    }

    // MongoDB change streams
    if (this.mongoDb) {
      for (const rule of Array.from(this.syncRules.values())) {
        if (rule.source === 'mongodb' && rule.realtime) {
          const collection = this.mongoDb.collection(rule.collection || rule.table)
          const changeStream = collection.watch([], { fullDocument: 'updateLookup' })
          
          changeStream.on('change', (change: any) => {
            this.handleMongoChange(rule, change)
          })
        }
      }
    }
  }

  private async handleSupabaseChange(rule: SyncRule, payload: any): Promise<void> {
    const syncEvent: SyncEvent = {
      id: `supabase_${rule.table}_${payload.new?.id || payload.old?.id}_${Date.now()}`,
      type: payload.eventType.toUpperCase() as 'INSERT' | 'UPDATE' | 'DELETE',
      source: 'supabase',
      table: rule.table,
      data: payload.new || payload.old,
      timestamp: new Date(),
      processed: false,
    }

    await this.queueSyncEvent(syncEvent, rule)
  }

  private handleMongoChange(rule: SyncRule, change: any): void {
    let eventType: 'INSERT' | 'UPDATE' | 'DELETE'
    let data: any

    switch (change.operationType) {
      case 'insert':
        eventType = 'INSERT'
        data = change.fullDocument
        break
      case 'update':
      case 'replace':
        eventType = 'UPDATE'
        data = change.fullDocument
        break
      case 'delete':
        eventType = 'DELETE'
        data = { _id: change.documentKey._id }
        break
      default:
        return // Ignore other operations
    }

    const syncEvent: SyncEvent = {
      id: `mongodb_${rule.collection}_${change.documentKey._id}_${Date.now()}`,
      type: eventType,
      source: 'mongodb',
      table: rule.collection || rule.table,
      data,
      timestamp: new Date(),
      processed: false,
    }

    this.queueSyncEvent(syncEvent, rule).catch(error => {
      console.error('Error queuing MongoDB change:', error)
    })
  }

  private async queueSyncEvent(event: SyncEvent, rule: SyncRule): Promise<void> {
    if (!this.redis) return

    // Store event in Redis for processing
    await this.redis.lpush('sync_events', JSON.stringify({ event, ruleId: rule.id }))
    
    // Process immediately if service is running
    if (this.isRunning) {
      await this.processSyncEvent(event, rule)
    }
  }

  private async processSyncEvent(event: SyncEvent, rule: SyncRule): Promise<void> {
    try {
      // Check conditions
      if (!this.meetsSyncConditions(event.data, rule.conditions)) {
        return
      }

      // Apply transformations
      let transformedData = event.data
      if (rule.transformations) {
        for (const transformation of rule.transformations) {
          transformedData = transformation.function(transformedData)
        }
      }

      // Sync to target databases
      for (const target of rule.target) {
        if (target === event.source) continue // Skip self

        await this.syncToTarget(event, transformedData, rule, target)
      }

      // Mark as processed
      event.processed = true
      if (this.redis) {
        await this.redis.set(`processed_${event.id}`, '1', 'EX', 86400) // Keep for 24 hours
      }

      console.log(`✅ Processed sync event: ${event.id}`)
    } catch (error) {
      console.error(`❌ Failed to process sync event ${event.id}:`, error)
      
      // Queue for retry
      if (this.redis) {
        const errorMessage = error instanceof Error ? error.message : String(error)
        await this.redis.lpush('failed_sync_events', JSON.stringify({ event, rule, error: errorMessage }))
      }
    }
  }

  private async syncToTarget(
    event: SyncEvent,
    data: any,
    rule: SyncRule,
    target: 'supabase' | 'mongodb' | 'sqlserver'
  ): Promise<void> {
    // Map fields according to rule
    const mappedData = this.mapFields(data, rule.mapping)

    switch (target) {
      case 'supabase':
        await this.syncToSupabase(event, mappedData, rule)
        break
      case 'mongodb':
        await this.syncToMongoDB(event, mappedData, rule)
        break
      case 'sqlserver':
        await this.syncToSQLServer(event, mappedData, rule)
        break
    }
  }

  private async syncToSupabase(event: SyncEvent, data: any, rule: SyncRule): Promise<void> {
    switch (event.type) {
      case 'INSERT':
        await this.supabase.from(rule.table).insert(data)
        break
      case 'UPDATE':
        await this.supabase.from(rule.table).update(data).eq('id', data.id)
        break
      case 'DELETE':
        await this.supabase.from(rule.table).delete().eq('id', data.id)
        break
    }
  }

  private async syncToMongoDB(event: SyncEvent, data: any, rule: SyncRule): Promise<void> {
    if (!this.mongoDb) return

    const collection = this.mongoDb.collection(rule.collection || rule.table)

    switch (event.type) {
      case 'INSERT':
        await collection.insertOne(data)
        break
      case 'UPDATE':
        await collection.updateOne({ _id: data._id }, { $set: data }, { upsert: true })
        break
      case 'DELETE':
        await collection.deleteOne({ _id: data._id })
        break
    }
  }

  private async syncToSQLServer(event: SyncEvent, data: any, rule: SyncRule): Promise<void> {
    if (!this.sqlPool) return

    const request = this.sqlPool.request()

    switch (event.type) {
      case 'INSERT':
        const insertColumns = Object.keys(data).join(', ')
        const insertValues = Object.keys(data).map(key => `@${key}`).join(', ')
        
        Object.entries(data).forEach(([key, value]) => {
          request.input(key, value)
        })
        
        await request.query(`INSERT INTO ${rule.table} (${insertColumns}) VALUES (${insertValues})`)
        break
        
      case 'UPDATE':
        const updateSet = Object.keys(data)
          .filter(key => key !== 'id')
          .map(key => `${key} = @${key}`)
          .join(', ')
        
        Object.entries(data).forEach(([key, value]) => {
          request.input(key, value)
        })
        
        await request.query(`UPDATE ${rule.table} SET ${updateSet} WHERE id = @id`)
        break
        
      case 'DELETE':
        request.input('id', data.id)
        await request.query(`DELETE FROM ${rule.table} WHERE id = @id`)
        break
    }
  }

  private mapFields(data: any, mappings: FieldMapping[]): any {
    const mapped: any = {}
    
    for (const mapping of mappings) {
      let value = data[mapping.source]
      
      // Apply transformation if provided
      if (mapping.transform) {
        value = mapping.transform(value)
      }
      
      // Type conversion
      if (mapping.type && value !== null && value !== undefined) {
        switch (mapping.type) {
          case 'string':
            value = String(value)
            break
          case 'number':
            value = Number(value)
            break
          case 'boolean':
            value = Boolean(value)
            break
          case 'date':
            value = new Date(value)
            break
          case 'json':
            value = typeof value === 'string' ? JSON.parse(value) : value
            break
        }
      }
      
      mapped[mapping.target] = value
    }
    
    return mapped
  }

  private meetsSyncConditions(data: any, conditions?: SyncCondition[]): boolean {
    if (!conditions || conditions.length === 0) return true
    
    return conditions.every(condition => {
      const value = data[condition.field]
      
      switch (condition.operator) {
        case 'eq':
          return value === condition.value
        case 'ne':
          return value !== condition.value
        case 'gt':
          return value > condition.value
        case 'lt':
          return value < condition.value
        case 'in':
          return Array.isArray(condition.value) && condition.value.includes(value)
        case 'not_in':
          return Array.isArray(condition.value) && !condition.value.includes(value)
        default:
          return true
      }
    })
  }

  private setupBatchSync(): void {
    // Process batch sync every 5 minutes
    const interval = setInterval(async () => {
      if (this.isRunning) {
        await this.processPendingSyncEvents()
      }
    }, 5 * 60 * 1000)

    // Clear interval on stop
    process.on('SIGTERM', () => clearInterval(interval))
    process.on('SIGINT', () => clearInterval(interval))
  }

  private async processPendingSyncEvents(): Promise<void> {
    if (!this.redis) return

    try {
      // Process events from Redis queue
      while (this.isRunning) {
        const eventData = await this.redis.brpop('sync_events', 1)
        if (!eventData) break

        const { event, ruleId } = JSON.parse(eventData[1])
        const rule = this.syncRules.get(ruleId)
        
        if (rule) {
          await this.processSyncEvent(event, rule)
        }
      }
    } catch (error) {
      console.error('Error processing pending sync events:', error)
    }
  }

  async getStats(): Promise<any> {
    if (!this.redis) return null

    const queueLength = await this.redis.llen('sync_events')
    const failedQueueLength = await this.redis.llen('failed_sync_events')
    
    return {
      queueLength,
      failedQueueLength,
      syncRules: this.syncRules.size,
      isRunning: this.isRunning,
    }
  }
}

// Default sync configuration
export const defaultSyncConfig: DatabaseSyncConfig = {
  supabase: {
    url: process.env.SUPABASE_URL || '',
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  },
  mongodb: {
    url: process.env.MONGODB_URL || 'mongodb://localhost:27017',
    database: 'mukulah_store',
  },
  sqlserver: {
    server: process.env.SQLSERVER_HOST || 'localhost',
    database: 'mukulah_analytics',
    user: process.env.SQLSERVER_USER || 'sa',
    password: process.env.SQLSERVER_PASSWORD || '',
  },
  redis: {
    url: process.env.REDIS_URL || 'redis://localhost:6379',
  },
  syncRules: [
    // Sync products from Supabase to MongoDB for search
    {
      id: 'products_supabase_to_mongodb',
      source: 'supabase',
      target: ['mongodb'],
      table: 'products',
      collection: 'products',
      mapping: [
        { source: 'id', target: '_id' },
        { source: 'name', target: 'name' },
        { source: 'description', target: 'description' },
        { source: 'price', target: 'price', type: 'number' },
        { source: 'category_id', target: 'category_id' },
        { source: 'images', target: 'images', type: 'json' },
        { source: 'tags', target: 'tags', type: 'json' },
        { source: 'created_at', target: 'created_at', type: 'date' },
        { source: 'updated_at', target: 'updated_at', type: 'date' },
      ],
      conditions: [
        { field: 'is_active', operator: 'eq', value: true }
      ],
      realtime: true,
    },
    // Sync orders to SQL Server for analytics
    {
      id: 'orders_supabase_to_sqlserver',
      source: 'supabase',
      target: ['sqlserver'],
      table: 'orders',
      mapping: [
        { source: 'id', target: 'id' },
        { source: 'user_id', target: 'user_id' },
        { source: 'total_amount', target: 'total_amount', type: 'number' },
        { source: 'status', target: 'status' },
        { source: 'created_at', target: 'created_at', type: 'date' },
      ],
      realtime: true,
    },
  ],
}

// Example usage and main function
async function main() {
  const syncService = new DatabaseSyncService(defaultSyncConfig)
  
  try {
    await syncService.initialize()
    await syncService.start()
    
    console.log('Database sync service is running...')
    
    // Keep the process alive
    process.on('SIGTERM', async () => {
      console.log('Received SIGTERM, shutting down gracefully...')
      await syncService.stop()
      process.exit(0)
    })
    
    process.on('SIGINT', async () => {
      console.log('Received SIGINT, shutting down gracefully...')
      await syncService.stop()
      process.exit(0)
    })
    
  } catch (error) {
    console.error('Failed to start sync service:', error)
    process.exit(1)
  }
}

// Run if this file is executed directly
if (require.main === module) {
  main()
}
