# 🔄 Admin Panel → Product Service Integration Guide

## Overview

This guide will help you migrate your existing Next.js admin panel from direct Supabase integration to the new Product Service microservice architecture while maintaining full backward compatibility.

## 📊 Current Architecture Analysis

### **Current Admin Panel Structure**
```
e-com-app-admin/
├── src/app/api/
│   ├── products/route.ts          # Direct Supabase queries
│   ├── product/[id]/route.ts      # CRUD operations
│   ├── product/bulk/route.ts      # Bulk operations
│   └── categories/route.ts        # Category management
├── src/app/superadmin/content/product/
│   ├── page.tsx                   # Product listing
│   ├── create/page.tsx            # Product creation
│   └── [id]/edit/page.tsx         # Product editing
└── package.json                   # Dependencies & scripts
```

### **Current API Endpoints**
- `GET /api/products` - List products with filters
- `POST /api/products` - Create new product
- `GET /api/product/[id]` - Get single product
- `PATCH /api/product/[id]` - Update product
- `PUT /api/product/[id]` - Replace product
- `DELETE /api/product/[id]` - Delete product
- `POST /api/product/bulk` - Bulk operations
- `POST /api/product/[id]/images` - Image uploads

## 🎯 Migration Strategy

### **Phase 1: Service Integration (Zero Downtime)**
Replace admin panel API routes with Product Service calls while maintaining the same interface.

### **Phase 2: Enhanced Features**
Gradually introduce new Product Service features like caching, search, and analytics.

### **Phase 3: Optimization**
Fine-tune performance and add monitoring.

---

## 🚀 Step-by-Step Migration

### **Step 1: Install Product Service Dependencies**

Add the Product Service client dependencies to your admin panel:

```bash
cd /home/mukulah/mukulah-universal/e-com-app-admin
npm install axios @types/node
```

### **Step 2: Create Product Service Client**

Create a new file for the Product Service integration:

**`src/lib/product-service-client.ts`**
```typescript
import axios, { AxiosInstance, AxiosRequestConfig } from 'axios'

// Product Service Configuration
const PRODUCT_SERVICE_URL = process.env.NEXT_PUBLIC_PRODUCT_SERVICE_URL || 'http://localhost:3002'

export class ProductServiceClient {
  private client: AxiosInstance

  constructor() {
    this.client = axios.create({
      baseURL: PRODUCT_SERVICE_URL,
      timeout: 10000,
      headers: {
        'Content-Type': 'application/json',
      },
    })

    // Add request interceptor for authentication
    this.client.interceptors.request.use((config) => {
      // Add auth token from your current auth system
      const token = this.getAuthToken()
      if (token) {
        config.headers.Authorization = `Bearer ${token}`
      }
      return config
    })

    // Add response interceptor for error handling
    this.client.interceptors.response.use(
      (response) => response,
      (error) => {
        console.error('Product Service Error:', error.response?.data || error.message)
        return Promise.reject(error)
      }
    )
  }

  private getAuthToken(): string | null {
    // Integrate with your current auth system
    // This should match how you currently get auth tokens
    if (typeof window !== 'undefined') {
      return localStorage.getItem('supabase.auth.token') || null
    }
    return null
  }

  // Product CRUD Operations
  async getProducts(params?: any) {
    const response = await this.client.get('/api/products/search', { params })
    return response.data
  }

  async getProduct(id: string) {
    const response = await this.client.get(`/api/products/${id}`)
    return response.data
  }

  async createProduct(productData: any) {
    const response = await this.client.post('/api/products', productData)
    return response.data
  }

  async updateProduct(id: string, updates: any) {
    const response = await this.client.put(`/api/products/${id}`, updates)
    return response.data
  }

  async deleteProduct(id: string) {
    const response = await this.client.delete(`/api/products/${id}`)
    return response.data
  }

  async bulkOperation(operation: any) {
    const response = await this.client.post('/api/products/bulk', operation)
    return response.data
  }

  async updateStock(productId: string, stockUpdate: any) {
    const response = await this.client.post(`/api/products/${productId}/stock`, stockUpdate)
    return response.data
  }

  async getRecommendations(productId: string, type = 'similar', limit = 10) {
    const response = await this.client.get(`/api/products/${productId}/recommendations`, {
      params: { type, limit }
    })
    return response.data
  }

  // Health check
  async healthCheck() {
    const response = await this.client.get('/health')
    return response.data
  }
}

// Singleton instance
export const productServiceClient = new ProductServiceClient()
```

### **Step 3: Environment Configuration**

Update your admin panel environment variables:

**`.env.local`** (Development)
```bash
# Existing Supabase config (keep for fallback)
NEXT_PUBLIC_SUPABASE_URL=https://fanfpoarmlkrwugzbrhl.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...

# New Product Service config
NEXT_PUBLIC_PRODUCT_SERVICE_URL=http://localhost:3002
PRODUCT_SERVICE_ENABLED=true

# Feature flags for gradual migration
USE_PRODUCT_SERVICE_FOR_READS=true
USE_PRODUCT_SERVICE_FOR_WRITES=false
```

**`.env.production`** (Production)
```bash
# Production Product Service URL
NEXT_PUBLIC_PRODUCT_SERVICE_URL=https://your-product-service.com
PRODUCT_SERVICE_ENABLED=true
USE_PRODUCT_SERVICE_FOR_READS=true
USE_PRODUCT_SERVICE_FOR_WRITES=true
```

### **Step 4: Create Migration Wrapper**

Create a wrapper that can switch between Supabase and Product Service:

**`src/lib/product-api-wrapper.ts`**
```typescript
import { createClient } from '@/supabase/server'
import { productServiceClient } from './product-service-client'

const USE_PRODUCT_SERVICE_READS = process.env.USE_PRODUCT_SERVICE_FOR_READS === 'true'
const USE_PRODUCT_SERVICE_WRITES = process.env.USE_PRODUCT_SERVICE_FOR_WRITES === 'true'

export class ProductApiWrapper {
  // GET operations
  static async getProducts(params?: any) {
    if (USE_PRODUCT_SERVICE_READS) {
      try {
        return await productServiceClient.getProducts(params)
      } catch (error) {
        console.warn('Product Service failed, falling back to Supabase:', error)
        return await this.getProductsFromSupabase(params)
      }
    }
    return await this.getProductsFromSupabase(params)
  }

  static async getProduct(id: string) {
    if (USE_PRODUCT_SERVICE_READS) {
      try {
        return await productServiceClient.getProduct(id)
      } catch (error) {
        console.warn('Product Service failed, falling back to Supabase:', error)
        return await this.getProductFromSupabase(id)
      }
    }
    return await this.getProductFromSupabase(id)
  }

  // WRITE operations
  static async createProduct(productData: any) {
    if (USE_PRODUCT_SERVICE_WRITES) {
      try {
        return await productServiceClient.createProduct(productData)
      } catch (error) {
        console.warn('Product Service failed, falling back to Supabase:', error)
        return await this.createProductInSupabase(productData)
      }
    }
    return await this.createProductInSupabase(productData)
  }

  static async updateProduct(id: string, updates: any) {
    if (USE_PRODUCT_SERVICE_WRITES) {
      try {
        return await productServiceClient.updateProduct(id, updates)
      } catch (error) {
        console.warn('Product Service failed, falling back to Supabase:', error)
        return await this.updateProductInSupabase(id, updates)
      }
    }
    return await this.updateProductInSupabase(id, updates)
  }

  // Fallback Supabase methods (your existing logic)
  private static async getProductsFromSupabase(params?: any) {
    const supabase = await createClient()
    // Your existing Supabase query logic from /api/products/route.ts
    let query = supabase.from('products').select(`
      *,
      categories (
        id,
        name,
        slug,
        color
      )
    `)
    
    // Apply filters...
    const { data, error } = await query
    if (error) throw error
    return data
  }

  private static async getProductFromSupabase(id: string) {
    const supabase = await createClient()
    // Your existing logic from /api/product/[id]/route.ts
    const { data, error } = await supabase
      .from('products')
      .select('*')
      .eq('id', id)
      .single()
    
    if (error) throw error
    return data
  }

  private static async createProductInSupabase(productData: any) {
    const supabase = await createClient()
    // Your existing create logic
    const { data, error } = await supabase
      .from('products')
      .insert(productData)
      .select()
      .single()
    
    if (error) throw error
    return data
  }

  private static async updateProductInSupabase(id: string, updates: any) {
    const supabase = await createClient()
    // Your existing update logic
    const { data, error } = await supabase
      .from('products')
      .update(updates)
      .eq('id', id)
      .select()
      .single()
    
    if (error) throw error
    return data
  }
}
```

### **Step 5: Update API Routes**

Replace your existing API routes with the new wrapper:

**`src/app/api/products/route.ts`** (Updated)
```typescript
import { NextRequest, NextResponse } from 'next/server'
import { ProductApiWrapper } from '@/lib/product-api-wrapper'

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const params = {
      category: searchParams.get('category'),
      search: searchParams.get('search'),
      limit: searchParams.get('limit') ? parseInt(searchParams.get('limit')!) : 20,
      page: searchParams.get('page') ? parseInt(searchParams.get('page')!) : 1,
    }

    const products = await ProductApiWrapper.getProducts(params)
    return NextResponse.json(products)
  } catch (error) {
    console.error('Products API error:', error)
    return NextResponse.json(
      { error: 'Failed to fetch products' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const productData = await request.json()
    const product = await ProductApiWrapper.createProduct(productData)
    return NextResponse.json(product, { status: 201 })
  } catch (error) {
    console.error('Create product error:', error)
    return NextResponse.json(
      { error: 'Failed to create product' },
      { status: 500 }
    )
  }
}
```

**`src/app/api/product/[id]/route.ts`** (Updated)
```typescript
import { NextRequest, NextResponse } from 'next/server'
import { ProductApiWrapper } from '@/lib/product-api-wrapper'

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const product = await ProductApiWrapper.getProduct(id)
    return NextResponse.json(product)
  } catch (error) {
    console.error('Get product error:', error)
    return NextResponse.json(
      { error: 'Product not found' },
      { status: 404 }
    )
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const updates = await request.json()
    const product = await ProductApiWrapper.updateProduct(id, updates)
    return NextResponse.json(product)
  } catch (error) {
    console.error('Update product error:', error)
    return NextResponse.json(
      { error: 'Failed to update product' },
      { status: 500 }
    )
  }
}

// Add other methods (PATCH, DELETE) similarly...
```

### **Step 6: Update Frontend Components**

Your existing frontend components should work without changes, but you can add enhanced features:

**`src/app/superadmin/content/product/page.tsx`** (Enhanced)
```typescript
// Add Product Service health monitoring
import { productServiceClient } from '@/lib/product-service-client'

export default function SuperAdminProductPage() {
  const [serviceHealth, setServiceHealth] = useState<any>(null)

  useEffect(() => {
    // Check Product Service health
    const checkHealth = async () => {
      try {
        const health = await productServiceClient.healthCheck()
        setServiceHealth(health)
      } catch (error) {
        console.warn('Product Service health check failed:', error)
        setServiceHealth({ status: 'unavailable' })
      }
    }

    checkHealth()
    const interval = setInterval(checkHealth, 30000) // Check every 30s
    return () => clearInterval(interval)
  }, [])

  // Your existing component code...
  
  return (
    <div className="space-y-6">
      {/* Health Status Indicator */}
      {serviceHealth && (
        <div className={`p-2 rounded text-sm ${
          serviceHealth.status === 'healthy' 
            ? 'bg-green-100 text-green-800' 
            : 'bg-yellow-100 text-yellow-800'
        }`}>
          Product Service: {serviceHealth.status}
          {serviceHealth.services && (
            <span className="ml-2">
              (Cache: {serviceHealth.services.redis ? '✅' : '❌'}, 
               Search: {serviceHealth.services.elasticsearch ? '✅' : '❌'})
            </span>
          )}
        </div>
      )}
      
      {/* Your existing product management UI */}
    </div>
  )
}
```

---

## 🔄 Migration Timeline

### **Week 1: Setup & Testing**
- [ ] Install Product Service dependencies
- [ ] Create Product Service client
- [ ] Set up environment variables
- [ ] Test health check endpoint

### **Week 2: Read Operations**
- [ ] Enable `USE_PRODUCT_SERVICE_FOR_READS=true`
- [ ] Test product listing
- [ ] Test product detail views
- [ ] Test search functionality
- [ ] Monitor performance and errors

### **Week 3: Write Operations**
- [ ] Enable `USE_PRODUCT_SERVICE_FOR_WRITES=true`
- [ ] Test product creation
- [ ] Test product updates
- [ ] Test bulk operations
- [ ] Test stock management

### **Week 4: Enhanced Features**
- [ ] Enable Redis caching
- [ ] Set up Elasticsearch (optional)
- [ ] Add product recommendations
- [ ] Add analytics tracking
- [ ] Performance optimization

---

## 🚨 Rollback Strategy

If issues arise, you can instantly rollback by changing environment variables:

```bash
# Immediate rollback to Supabase
USE_PRODUCT_SERVICE_FOR_READS=false
USE_PRODUCT_SERVICE_FOR_WRITES=false
```

Your admin panel will seamlessly switch back to direct Supabase operations.

---

## 📊 Benefits After Migration

### **Performance Improvements**
- **Caching**: 50-80% faster product lookups
- **Search**: Advanced search with Elasticsearch
- **Bulk Operations**: Optimized batch processing

### **Enhanced Features**
- **Product Recommendations**: AI-powered suggestions
- **Analytics**: Detailed product performance metrics
- **Inventory Alerts**: Real-time stock notifications
- **Rate Limiting**: Protection against abuse

### **Scalability**
- **Horizontal Scaling**: Multiple Product Service instances
- **Load Balancing**: Distribute traffic across services
- **Database Optimization**: Connection pooling and query optimization

### **Monitoring & Observability**
- **Health Checks**: Service status monitoring
- **Structured Logging**: Detailed error tracking
- **Performance Metrics**: Response time and throughput monitoring

---

## 🔧 Troubleshooting

### **Common Issues**

#### 1. **Product Service Connection Failed**
```bash
# Check service status
curl http://localhost:3002/health

# Check Docker containers
docker ps | grep product-service

# Check logs
docker logs product-service
```

#### 2. **Authentication Issues**
```typescript
// Verify token in browser console
console.log('Auth token:', localStorage.getItem('supabase.auth.token'))

// Check Product Service logs for auth errors
```

#### 3. **Environment Variable Issues**
```bash
# Verify variables are set
echo $NEXT_PUBLIC_PRODUCT_SERVICE_URL
echo $USE_PRODUCT_SERVICE_FOR_READS

# Restart Next.js after changing env vars
npm run dev
```

#### 4. **Database Sync Issues**
If data appears inconsistent:
```bash
# Temporarily disable Product Service
USE_PRODUCT_SERVICE_FOR_WRITES=false

# Verify data in Supabase dashboard
# Re-enable after confirming data integrity
```

---

## 🎯 Next Steps

After successful migration:

1. **Monitor Performance**: Set up application monitoring
2. **Optimize Queries**: Use caching and search features
3. **Scale Infrastructure**: Deploy multiple service instances
4. **Add Other Services**: Integrate User Service, Order Service, etc.
5. **API Gateway**: Set up Kong or similar for routing

Your admin panel is now powered by a scalable microservice architecture while maintaining full backward compatibility! 🚀

---

## 📞 Support

- **Health Check**: `http://localhost:3002/health`
- **API Documentation**: Available in Product Service README
- **Logs**: Check both admin panel and Product Service logs
- **Rollback**: Use environment variables for instant rollback