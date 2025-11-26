import { createClient, SupabaseClient } from '@supabase/supabase-js'
import { Redis } from 'ioredis'
import { Client as ElasticsearchClient } from '@elastic/elasticsearch'
import { 
  Product, 
  CreateProductRequest, 
  UpdateProductRequest, 
  ProductSearchRequest, 
  ProductSearchResponse,
  StockUpdateRequest,
  BulkProductOperation,
  ProductRecommendation,
  InventoryAlert,
  ProductServiceError,
  ProductEvent
} from '../types/product'

export class ProductService {
  private supabase: SupabaseClient
  private redis: Redis
  private elasticsearch?: ElasticsearchClient
  private enableCache: boolean
  private enableSearch: boolean
  private cacheTimeout: number

  constructor(config: {
    supabaseUrl: string
    supabaseKey: string
    redisUrl?: string
    elasticsearchUrl?: string
    enableCache?: boolean
    enableSearch?: boolean
    cacheTimeout?: number
  }) {
    this.supabase = createClient(config.supabaseUrl, config.supabaseKey)
    this.redis = new Redis(config.redisUrl || 'redis://localhost:6379')
    this.enableCache = config.enableCache ?? true
    this.enableSearch = config.enableSearch ?? false
    this.cacheTimeout = config.cacheTimeout ?? 300 // 5 minutes

    if (config.elasticsearchUrl && config.enableSearch) {
      this.elasticsearch = new ElasticsearchClient({
        node: config.elasticsearchUrl
      })
    }
  }

  // CRUD Operations - Compatible with existing Supabase schema
  async createProduct(productData: CreateProductRequest, userId?: string): Promise<Product> {
    try {
      // Generate slug if not provided
      const slug = productData.name
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, '')
        .replace(/\s+/g, '-')
        .substring(0, 50)

      const newProduct = {
        ...productData,
        slug,
        created_by: userId,
        modified_by: userId,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        modified_at: new Date().toISOString(),
        is_active: true,
        is_deleted: false,
        in_stock: (productData.stock_quantity || 0) > 0,
        rating: 0,
        review_count: 0,
        min_stock_level: productData.min_stock_level || 5,
        is_digital: productData.is_digital || false,
        is_featured: productData.is_featured || false
      }

      const { data, error } = await this.supabase
        .from('products')
        .insert(newProduct)
        .select('*')
        .single()

      if (error) {
        throw new Error(`Failed to create product: ${error.message}`)
      }

      // Cache the new product
      if (this.enableCache) {
        await this.cacheProduct(data)
      }

      // Index in Elasticsearch
      if (this.elasticsearch) {
        await this.indexProduct(data)
      }

      // Emit event
      await this.emitProductEvent('product_created', data.id, data, userId)

      return data
    } catch (error) {
      throw this.handleError(error, 'CREATE_PRODUCT_FAILED')
    }
  }

  async getProduct(id: string, includeInactive = false): Promise<Product | null> {
    try {
      // Try cache first
      if (this.enableCache) {
        const cached = await this.getCachedProduct(id)
        if (cached) return cached
      }

      let query = this.supabase
        .from('products')
        .select(`
          *,
          categories:category_id(id, name, slug),
          product_variants(*),
          product_reviews(id, rating, comment, created_at, profiles:user_id(full_name))
        `)
        .eq('id', id)

      if (!includeInactive) {
        query = query.eq('is_active', true).eq('is_deleted', false)
      }

      const { data, error } = await query.single()

      if (error) {
        if (error.code === 'PGRST116') return null
        throw new Error(`Failed to get product: ${error.message}`)
      }

      // Cache the product
      if (this.enableCache && data) {
        await this.cacheProduct(data)
      }

      return data
    } catch (error) {
      throw this.handleError(error, 'GET_PRODUCT_FAILED')
    }
  }

  async updateProduct(id: string, updates: UpdateProductRequest, userId?: string): Promise<Product> {
    try {
      const updateData = {
        ...updates,
        modified_by: userId,
        updated_at: new Date().toISOString(),
        modified_at: new Date().toISOString()
      }

      // Update stock status if quantity changed
      if (updates.stock_quantity !== undefined) {
        (updateData as any).in_stock = updates.stock_quantity > 0
      }

      const { data, error } = await this.supabase
        .from('products')
        .update(updateData)
        .eq('id', id)
        .eq('is_deleted', false)
        .select('*')
        .single()

      if (error) {
        throw new Error(`Failed to update product: ${error.message}`)
      }

      // Update cache
      if (this.enableCache) {
        await this.cacheProduct(data)
      }

      // Update search index
      if (this.elasticsearch) {
        await this.indexProduct(data)
      }

      // Emit event
      await this.emitProductEvent('product_updated', data.id, data, userId)

      return data
    } catch (error) {
      throw this.handleError(error, 'UPDATE_PRODUCT_FAILED')
    }
  }

  async deleteProduct(id: string, userId?: string, softDelete = true): Promise<boolean> {
    try {
      if (softDelete) {
        const { error } = await this.supabase
          .from('products')
          .update({
            is_deleted: true,
            is_active: false,
            modified_by: userId,
            updated_at: new Date().toISOString(),
            modified_at: new Date().toISOString()
          })
          .eq('id', id)

        if (error) {
          throw new Error(`Failed to soft delete product: ${error.message}`)
        }
      } else {
        const { error } = await this.supabase
          .from('products')
          .delete()
          .eq('id', id)

        if (error) {
          throw new Error(`Failed to delete product: ${error.message}`)
        }
      }

      // Remove from cache
      if (this.enableCache) {
        await this.redis.del(`product:${id}`)
      }

      // Remove from search index
      if (this.elasticsearch) {
        await this.elasticsearch.delete({
          index: 'products',
          id: id
        }).catch(() => {}) // Ignore if not found
      }

      // Emit event
      await this.emitProductEvent('product_deleted', id, { id }, userId)

      return true
    } catch (error) {
      throw this.handleError(error, 'DELETE_PRODUCT_FAILED')
    }
  }

  // Advanced Search with Supabase + optional Elasticsearch
  async searchProducts(searchRequest: ProductSearchRequest): Promise<ProductSearchResponse> {
    try {
      // Use Elasticsearch if available and query is provided
      if (this.elasticsearch && searchRequest.query) {
        return await this.searchWithElasticsearch(searchRequest)
      }

      // Fallback to Supabase search
      return await this.searchWithSupabase(searchRequest)
    } catch (error) {
      throw this.handleError(error, 'SEARCH_PRODUCTS_FAILED')
    }
  }

  private async searchWithSupabase(searchRequest: ProductSearchRequest): Promise<ProductSearchResponse> {
    const {
      query,
      category_id,
      brand,
      min_price,
      max_price,
      in_stock,
      is_featured,
      is_on_sale,
      tags,
      sort_by = 'created_at',
      sort_order = 'desc',
      page = 1,
      limit = 20
    } = searchRequest

    let supabaseQuery = this.supabase
      .from('products')
      .select(`
        *,
        categories:category_id(id, name, slug)
      `)
      .eq('is_active', true)
      .eq('is_deleted', false)

    // Apply filters
    if (query) {
      supabaseQuery = supabaseQuery.or(`name.ilike.%${query}%,description.ilike.%${query}%`)
    }
    if (category_id) {
      supabaseQuery = supabaseQuery.eq('category_id', category_id)
    }
    if (brand) {
      supabaseQuery = supabaseQuery.ilike('brand', `%${brand}%`)
    }
    if (min_price !== undefined) {
      supabaseQuery = supabaseQuery.gte('price', min_price)
    }
    if (max_price !== undefined) {
      supabaseQuery = supabaseQuery.lte('price', max_price)
    }
    if (in_stock !== undefined) {
      supabaseQuery = supabaseQuery.eq('in_stock', in_stock)
    }
    if (is_featured !== undefined) {
      supabaseQuery = supabaseQuery.eq('is_featured', is_featured)
    }
    if (is_on_sale !== undefined) {
      supabaseQuery = supabaseQuery.eq('is_on_sale', is_on_sale)
    }
    if (tags && tags.length > 0) {
      supabaseQuery = supabaseQuery.contains('tags', tags)
    }

    // Apply sorting
    const ascending = sort_order === 'asc'
    supabaseQuery = supabaseQuery.order(sort_by, { ascending })

    // Apply pagination
    const from = (page - 1) * limit
    const to = from + limit - 1
    supabaseQuery = supabaseQuery.range(from, to)

    const { data: products, error, count } = await supabaseQuery

    if (error) {
      throw new Error(`Search failed: ${error.message}`)
    }

    // Get filters for faceted search
    const filters = await this.getSearchFilters(searchRequest)

    return {
      products: products || [],
      total: count || 0,
      page,
      limit,
      totalPages: Math.ceil((count || 0) / limit),
      filters
    }
  }

  private async searchWithElasticsearch(searchRequest: ProductSearchRequest): Promise<ProductSearchResponse> {
    if (!this.elasticsearch) {
      throw new Error('Elasticsearch not configured')
    }

    const {
      query,
      category_id,
      brand,
      min_price,
      max_price,
      in_stock,
      is_featured,
      is_on_sale,
      tags,
      sort_by = 'created_at',
      sort_order = 'desc',
      page = 1,
      limit = 20
    } = searchRequest

    const must: any[] = []
    const filter: any[] = []

    // Text search
    if (query) {
      must.push({
        multi_match: {
          query,
          fields: ['name^2', 'description', 'short_description', 'brand'],
          fuzziness: 'AUTO'
        }
      })
    }

    // Filters
    filter.push({ term: { is_active: true } })
    filter.push({ term: { is_deleted: false } })

    if (category_id) filter.push({ term: { category_id } })
    if (brand) filter.push({ term: { 'brand.keyword': brand } })
    if (in_stock !== undefined) filter.push({ term: { in_stock } })
    if (is_featured !== undefined) filter.push({ term: { is_featured } })
    if (is_on_sale !== undefined) filter.push({ term: { is_on_sale } })

    if (min_price !== undefined || max_price !== undefined) {
      const priceRange: any = {}
      if (min_price !== undefined) priceRange.gte = min_price
      if (max_price !== undefined) priceRange.lte = max_price
      filter.push({ range: { price: priceRange } })
    }

    if (tags && tags.length > 0) {
      filter.push({ terms: { tags } })
    }

    const body = {
      query: {
        bool: {
          must: must.length > 0 ? must : [{ match_all: {} }],
          filter
        }
      },
      sort: [
        { [sort_by]: { order: sort_order } }
      ],
      from: (page - 1) * limit,
      size: limit,
      aggs: {
        categories: { terms: { field: 'category_id', size: 50 } },
        brands: { terms: { field: 'brand.keyword', size: 50 } },
        tags: { terms: { field: 'tags', size: 50 } }
      }
    }

    const response = await this.elasticsearch.search({
      index: 'products',
      body
    })

    const responseBody = (response as any).body || response
    const products = responseBody.hits.hits.map((hit: any) => hit._source)
    const total = responseBody.hits.total.value
    const aggregations = responseBody.aggregations

    // Build filters from aggregations
    const filters = {
      categories: aggregations.categories.buckets.map((bucket: any) => ({
        id: bucket.key,
        name: bucket.key, // Would need to fetch name from categories table
        count: bucket.doc_count
      })),
      brands: aggregations.brands.buckets.map((bucket: any) => ({
        name: bucket.key,
        count: bucket.doc_count
      })),
      priceRange: { min: 0, max: 10000 }, // Calculate from data
      tags: aggregations.tags.buckets.map((bucket: any) => ({
        name: bucket.key,
        count: bucket.doc_count
      }))
    }

    return {
      products,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      filters
    }
  }

  // Stock Management
  async updateStock(stockUpdate: StockUpdateRequest, userId?: string): Promise<Product> {
    try {
      const { product_id, quantity_change, reason, notes } = stockUpdate

      // Get current product
      const product = await this.getProduct(product_id, true)
      if (!product) {
        throw new Error('Product not found')
      }

      const newQuantity = Math.max(0, product.stock_quantity + quantity_change)
      const inStock = newQuantity > 0

      // Update product stock
      const { data, error } = await this.supabase
        .from('products')
        .update({
          stock_quantity: newQuantity,
          in_stock: inStock,
          updated_at: new Date().toISOString(),
          modified_by: userId,
          modified_at: new Date().toISOString()
        })
        .eq('id', product_id)
        .select('*')
        .single()

      if (error) {
        throw new Error(`Failed to update stock: ${error.message}`)
      }

      // Log stock movement
      await this.logStockMovement({
        product_id,
        quantity_change,
        reason,
        notes,
        previous_quantity: product.stock_quantity,
        new_quantity: newQuantity,
        user_id: userId
      })

      // Update cache
      if (this.enableCache) {
        await this.cacheProduct(data)
      }

      // Check for low stock alerts
      if (newQuantity <= product.min_stock_level) {
        await this.createInventoryAlert({
          product_id,
          product_name: product.name,
          current_stock: newQuantity,
          min_stock_level: product.min_stock_level,
          alert_type: newQuantity === 0 ? 'out_of_stock' : 'low_stock'
        })
      }

      // Emit event
      await this.emitProductEvent('stock_updated', product_id, { 
        old_quantity: product.stock_quantity, 
        new_quantity: newQuantity,
        change: quantity_change,
        reason 
      }, userId)

      return data
    } catch (error) {
      throw this.handleError(error, 'UPDATE_STOCK_FAILED')
    }
  }

  // Bulk Operations
  async bulkOperation(operation: BulkProductOperation, userId?: string): Promise<{ success: string[], failed: string[] }> {
    const results: { success: string[], failed: string[] } = { success: [], failed: [] }

    for (const productId of operation.product_ids) {
      try {
        switch (operation.action) {
          case 'activate':
            await this.supabase
              .from('products')
              .update({ is_active: true, modified_by: userId, updated_at: new Date().toISOString() })
              .eq('id', productId)
            break

          case 'deactivate':
            await this.supabase
              .from('products')
              .update({ is_active: false, modified_by: userId, updated_at: new Date().toISOString() })
              .eq('id', productId)
            break

          case 'delete':
            await this.deleteProduct(productId, userId)
            break

          case 'update_category':
            if (operation.data?.category_id) {
              await this.supabase
                .from('products')
                .update({ 
                  category_id: operation.data.category_id,
                  modified_by: userId,
                  updated_at: new Date().toISOString()
                })
                .eq('id', productId)
            }
            break

          case 'update_price':
            if (operation.data?.price) {
              await this.supabase
                .from('products')
                .update({ 
                  price: operation.data.price,
                  original_price: operation.data.original_price,
                  modified_by: userId,
                  updated_at: new Date().toISOString()
                })
                .eq('id', productId)
            }
            break
        }

        results.success.push(productId)

        // Clear cache for updated product
        if (this.enableCache) {
          await this.redis.del(`product:${productId}`)
        }
      } catch (error) {
        results.failed.push(productId)
        console.error(`Bulk operation failed for product ${productId}:`, error)
      }
    }

    return results
  }

  // Recommendations (Enhanced)
  async getRecommendations(productId: string, type: 'similar' | 'frequently_bought_together' | 'trending' = 'similar', limit = 10): Promise<ProductRecommendation[]> {
    try {
      const cacheKey = `recommendations:${productId}:${type}`
      
      if (this.enableCache) {
        const cached = await this.redis.get(cacheKey)
        if (cached) return JSON.parse(cached)
      }

      let recommendations: ProductRecommendation[] = []

      switch (type) {
        case 'similar':
          recommendations = await this.getSimilarProducts(productId, limit)
          break
        case 'frequently_bought_together':
          recommendations = await this.getFrequentlyBoughtTogether(productId, limit)
          break
        case 'trending':
          recommendations = await this.getTrendingProducts(limit)
          break
      }

      if (this.enableCache) {
        await this.redis.setex(cacheKey, 1800, JSON.stringify(recommendations)) // 30 minutes
      }

      return recommendations
    } catch (error) {
      throw this.handleError(error, 'GET_RECOMMENDATIONS_FAILED')
    }
  }

  // Helper Methods
  private async cacheProduct(product: Product): Promise<void> {
    await this.redis.setex(`product:${product.id}`, this.cacheTimeout, JSON.stringify(product))
  }

  private async getCachedProduct(id: string): Promise<Product | null> {
    const cached = await this.redis.get(`product:${id}`)
    return cached ? JSON.parse(cached) : null
  }

  private async indexProduct(product: Product): Promise<void> {
    if (!this.elasticsearch) return

    await this.elasticsearch.index({
      index: 'products',
      id: product.id,
      body: {
        ...product,
        suggest: {
          input: [product.name, product.brand].filter(Boolean),
          weight: product.is_featured ? 100 : 50
        }
      }
    })
  }

  private async getSearchFilters(searchRequest: ProductSearchRequest) {
    // Get category counts
    const { data: categories } = await this.supabase
      .from('products')
      .select('category_id, categories:category_id!inner(id, name)')
      .eq('is_active', true)
      .eq('is_deleted', false)

    // Get brand counts  
    const { data: brands } = await this.supabase
      .from('products')
      .select('brand')
      .not('brand', 'is', null)
      .eq('is_active', true)
      .eq('is_deleted', false)

    // Process and return filters
    return {
      categories: this.processFilters(categories || [], 'category_id'),
      brands: this.processFilters(brands || [], 'brand'),
      priceRange: { min: 0, max: 10000 },
      tags: []
    }
  }

  private processFilters(data: any[], field: string) {
    const counts: Record<string, number> = {}
    data?.forEach(item => {
      const value = item[field]
      if (value) {
        counts[value] = (counts[value] || 0) + 1
      }
    })

    return Object.entries(counts).map(([key, count]) => ({
      id: key,
      name: key,
      count: count as number
    }))
  }

  private async getSimilarProducts(productId: string, limit: number): Promise<ProductRecommendation[]> {
    const product = await this.getProduct(productId)
    if (!product) return []

    const { data } = await this.supabase
      .from('products')
      .select('id, name, category_id, brand, tags')
      .eq('is_active', true)
      .eq('is_deleted', false)
      .neq('id', productId)
      .limit(limit * 2) // Get more to calculate similarity

    return (data || [])
      .map(p => ({
        product_id: p.id,
        type: 'similar' as const,
        score: this.calculateSimilarity(product, p),
        reason: 'Similar category and attributes'
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
  }

  private calculateSimilarity(product1: Product, product2: any): number {
    let score = 0
    
    // Same category
    if (product1.category_id === product2.category_id) score += 0.4
    
    // Same brand
    if (product1.brand === product2.brand) score += 0.3
    
    // Similar tags
    const tags1 = product1.tags || []
    const tags2 = product2.tags || []
    const commonTags = tags1.filter(tag => tags2.includes(tag))
    score += (commonTags.length / Math.max(tags1.length, tags2.length, 1)) * 0.3

    return score
  }

  private async getFrequentlyBoughtTogether(productId: string, limit: number): Promise<ProductRecommendation[]> {
    // This would require order data analysis
    // For now, return similar products as placeholder
    return await this.getSimilarProducts(productId, limit)
  }

  private async getTrendingProducts(limit: number): Promise<ProductRecommendation[]> {
    const { data } = await this.supabase
      .from('products')
      .select('id')
      .eq('is_active', true)
      .eq('is_deleted', false)
      .eq('is_featured', true)
      .order('created_at', { ascending: false })
      .limit(limit)

    return (data || []).map(p => ({
      product_id: p.id,
      type: 'trending' as const,
      score: 0.8,
      reason: 'Featured product'
    }))
  }

  private async logStockMovement(movement: any): Promise<void> {
    // Log to stock_movements table (if exists) or create audit log
    try {
      await this.supabase
        .from('stock_movements')
        .insert({
          ...movement,
          created_at: new Date().toISOString()
        })
    } catch (error) {
      // Table might not exist, log to console or create audit entry
      console.log('Stock movement:', movement)
    }
  }

  private async createInventoryAlert(alert: Omit<InventoryAlert, 'created_at'>): Promise<void> {
    const alertData = {
      ...alert,
      created_at: new Date().toISOString()
    }

    // Store in database or send notification
    try {
      await this.supabase
        .from('inventory_alerts')
        .insert(alertData)
    } catch (error) {
      // Table might not exist, log or handle differently
      console.log('Inventory alert:', alertData)
    }
  }

  private async emitProductEvent(type: string, productId: string, data: any, userId?: string): Promise<void> {
    const event: ProductEvent = {
      type: type as any,
      product_id: productId,
      data,
      timestamp: new Date().toISOString(),
      user_id: userId
    }

    // Publish to Redis for real-time updates
    if (this.enableCache) {
      await this.redis.publish('product_events', JSON.stringify(event))
    }
  }

  private handleError(error: any, code: string): ProductServiceError {
    console.error(`Product Service Error [${code}]:`, error)
    
    return {
      code,
      message: error.message || 'An unexpected error occurred',
      details: error.details || error
    }
  }

  // Health Check
  async healthCheck(): Promise<{ status: string; services: Record<string, boolean> }> {
    const services = {
      supabase: false,
      redis: false,
      elasticsearch: false
    }

    try {
      // Test Supabase
      const { error } = await this.supabase.from('products').select('id').limit(1)
      services.supabase = !error
    } catch {
      services.supabase = false
    }

    try {
      // Test Redis
      await this.redis.ping()
      services.redis = true
    } catch {
      services.redis = false
    }

    try {
      // Test Elasticsearch
      if (this.elasticsearch) {
        await this.elasticsearch.ping()
        services.elasticsearch = true
      }
    } catch {
      services.elasticsearch = false
    }

    const allHealthy = Object.values(services).every(Boolean)
    
    return {
      status: allHealthy ? 'healthy' : 'degraded',
      services
    }
  }

  // Cleanup
  async cleanup(): Promise<void> {
    await this.redis.disconnect()
    if (this.elasticsearch) {
      await this.elasticsearch.close()
    }
  }
}