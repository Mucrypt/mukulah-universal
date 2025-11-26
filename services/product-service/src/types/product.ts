/**
 * Product Service Types - Compatible with Existing Supabase Schema
 * Matches your database.types.ts structure
 */

export interface Product {
  id: string
  name: string
  description?: string
  short_description?: string
  price: number
  original_price?: number
  cost_price?: number
  category_id?: string
  brand?: string
  sku?: string
  barcode?: string
  weight?: number
  dimensions?: any // JSONB
  images?: any[] // JSONB array
  image_url?: string
  in_stock: boolean
  stock_quantity: number
  min_stock_level: number
  is_digital: boolean
  is_featured: boolean
  is_on_sale: boolean
  sale_starts_at?: string
  sale_ends_at?: string
  rating: number
  review_count: number
  tags?: string[]
  meta_title?: string
  meta_description?: string
  is_active: boolean
  created_by?: string
  created_at: string
  updated_at: string
  modified_by?: string
  modified_at?: string
  is_deleted: boolean
  slug?: string
  seller_id?: string
  // Extended fields for service enhancements
  category?: Category
  seller?: Seller
  variants?: ProductVariant[]
  reviews?: ProductReview[]
  analytics?: ProductAnalytics
}

export interface Category {
  id: string
  name: string
  slug: string
  description?: string
  image_url?: string
  parent_id?: string
  sort_order: number
  is_active: boolean
  product_count?: number
  created_at: string
  updated_at: string
}

export interface Seller {
  id: string
  business_name: string
  contact_email: string
  is_verified: boolean
  rating?: number
  created_at: string
}

export interface ProductVariant {
  id: string
  product_id: string
  name: string
  sku?: string
  price?: number
  stock_quantity?: number
  attributes: Record<string, any>
  is_active: boolean
}

export interface ProductReview {
  id: string
  product_id: string
  user_id: string
  rating: number
  title?: string
  comment?: string
  is_verified_purchase: boolean
  created_at: string
}

export interface ProductAnalytics {
  product_id: string
  views: number
  clicks: number
  purchases: number
  revenue: number
  last_viewed_at?: string
  trending_score?: number
}

// Request/Response Types
export interface CreateProductRequest {
  name: string
  description?: string
  short_description?: string
  price: number
  original_price?: number
  cost_price?: number
  category_id?: string
  brand?: string
  sku?: string
  barcode?: string
  weight?: number
  dimensions?: any
  images?: any[]
  image_url?: string
  stock_quantity?: number
  min_stock_level?: number
  is_digital?: boolean
  is_featured?: boolean
  tags?: string[]
  meta_title?: string
  meta_description?: string
  seller_id?: string
}

export interface UpdateProductRequest extends Partial<CreateProductRequest> {
  id: string
}

export interface ProductSearchRequest {
  query?: string
  category_id?: string
  brand?: string
  min_price?: number
  max_price?: number
  in_stock?: boolean
  is_featured?: boolean
  is_on_sale?: boolean
  tags?: string[]
  sort_by?: 'price' | 'rating' | 'created_at' | 'name' | 'popularity'
  sort_order?: 'asc' | 'desc'
  page?: number
  limit?: number
}

export interface ProductSearchResponse {
  products: Product[]
  total: number
  page: number
  limit: number
  totalPages: number
  filters: {
    categories: { id: string; name: string; count: number }[]
    brands: { name: string; count: number }[]
    priceRange: { min: number; max: number }
    tags: { name: string; count: number }[]
  }
}

export interface BulkProductOperation {
  action: 'activate' | 'deactivate' | 'delete' | 'update_category' | 'update_price'
  product_ids: string[]
  data?: any
}

export interface StockUpdateRequest {
  product_id: string
  quantity_change: number
  reason: 'sale' | 'return' | 'adjustment' | 'restock'
  notes?: string
}

export interface PriceHistoryEntry {
  product_id: string
  price: number
  original_price?: number
  effective_date: string
  reason: string
  updated_by: string
}

export interface ProductRecommendation {
  product_id: string
  type: 'similar' | 'frequently_bought_together' | 'trending' | 'personalized'
  score: number
  reason?: string
}

export interface InventoryAlert {
  product_id: string
  product_name: string
  current_stock: number
  min_stock_level: number
  alert_type: 'low_stock' | 'out_of_stock' | 'overstocked'
  created_at: string
}

// Service Configuration
export interface ProductServiceConfig {
  enableCache: boolean
  cacheTimeout: number
  enableSearch: boolean
  enableRecommendations: boolean
  maxSearchResults: number
  defaultPageSize: number
  maxPageSize: number
}

// Advanced Search Types
export interface SearchFilters {
  categories?: string[]
  brands?: string[]
  priceRange?: { min: number; max: number }
  rating?: { min: number }
  availability?: 'in_stock' | 'out_of_stock' | 'all'
  features?: string[]
  tags?: string[]
  dateRange?: { start: string; end: string }
}

export interface SearchFacets {
  categories: FacetResult[]
  brands: FacetResult[]
  priceRanges: FacetResult[]
  ratings: FacetResult[]
  tags: FacetResult[]
}

export interface FacetResult {
  key: string
  count: number
  selected: boolean
}

// Import/Export Types
export interface ProductImportRequest {
  format: 'csv' | 'json' | 'xlsx'
  data: any[]
  options: {
    update_existing: boolean
    create_categories: boolean
    validate_only: boolean
  }
}

export interface ProductExportRequest {
  format: 'csv' | 'json' | 'xlsx'
  filters?: ProductSearchRequest
  fields?: string[]
}

export interface ImportResult {
  success_count: number
  error_count: number
  errors: { row: number; message: string }[]
  created_products: string[]
  updated_products: string[]
}

// Analytics Types
export interface ProductPerformanceMetrics {
  product_id: string
  period: 'day' | 'week' | 'month' | 'year'
  views: number
  clicks: number
  orders: number
  revenue: number
  conversion_rate: number
  avg_rating: number
  return_rate: number
}

export interface CategoryPerformanceMetrics {
  category_id: string
  product_count: number
  total_revenue: number
  avg_product_rating: number
  top_products: { id: string; name: string; revenue: number }[]
}

// Error Types
export interface ProductServiceError {
  code: string
  message: string
  details?: any
  field?: string
}

// API Response Types
export interface ProductServiceResponse<T = any> {
  success: boolean
  data?: T
  error?: ProductServiceError
  message?: string
  timestamp: string
}

export interface PaginatedResponse<T> {
  items: T[]
  total: number
  page: number
  limit: number
  totalPages: number
  hasNextPage: boolean
  hasPrevPage: boolean
}

// Event Types for Real-time Updates
export interface ProductEvent {
  type: 'product_created' | 'product_updated' | 'product_deleted' | 'stock_updated' | 'price_changed'
  product_id: string
  data: any
  timestamp: string
  user_id?: string
}

// Webhook Types
export interface WebhookEvent {
  id: string
  event_type: string
  data: any
  created_at: string
  delivered: boolean
  delivery_attempts: number
}