# Mukulah Product Service

A comprehensive product management microservice built for the Mukulah Universal Platform. This service maintains full compatibility with your existing Supabase products table while adding enterprise-grade features and performance optimizations.

## 🚀 Features

### Core Product Management
- **Full CRUD Operations** - Create, read, update, delete products
- **Advanced Search** - Text search with Supabase + optional Elasticsearch integration
- **Faceted Filtering** - Category, brand, price range, rating filters
- **Inventory Management** - Real-time stock tracking with low stock alerts
- **Bulk Operations** - Batch updates for multiple products

### Performance & Caching
- **Redis Caching** - Intelligent caching of frequently accessed products
- **Rate Limiting** - Configurable rate limits per endpoint type
- **Search Optimization** - Optional Elasticsearch for advanced search capabilities
- **Database Connection Pooling** - Optimized Supabase connections

### Security & Authentication
- **Supabase Auth Integration** - Compatible with your existing authentication
- **Role-based Access Control** - Admin, seller, user permissions
- **Request Validation** - Comprehensive input sanitization
- **Security Headers** - Helmet.js for security best practices

### Monitoring & Logging
- **Structured Logging** - Winston with configurable log levels
- **Health Checks** - Monitor service and dependency health
- **Error Handling** - Graceful error handling with detailed responses
- **Performance Metrics** - Request timing and resource usage

## 🏗 Architecture

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Mobile App    │    │   Admin Panel   │    │  Other Services │
│  (React Native)  │    │   (Next.js)     │    │                 │
└─────────┬───────┘    └─────────┬───────┘    └─────────┬───────┘
          │                      │                      │
          └──────────────────────┼──────────────────────┘
                                 │
                    ┌─────────────┴─────────────┐
                    │   API Gateway (Kong)      │
                    └─────────────┬─────────────┘
                                  │
                    ┌─────────────┴─────────────┐
                    │   Product Service         │
                    │   (Express + TypeScript)  │
                    └─────────────┬─────────────┘
                                  │
        ┌─────────────────────────┼─────────────────────────┐
        │                         │                         │
┌───────┴───────┐    ┌───────────┴──────────┐    ┌─────────┴─────────┐
│   Supabase    │    │      Redis           │    │   Elasticsearch   │
│  (Products DB) │    │    (Caching)        │    │   (Search Index)  │
└───────────────┘    └──────────────────────┘    └───────────────────┘
```

## 📁 Project Structure

```
src/
├── controllers/         # HTTP request handlers
│   └── productController.ts
├── services/           # Business logic layer
│   └── productService.ts
├── middleware/         # Express middleware
│   ├── auth.ts        # Authentication & authorization
│   ├── errorHandler.ts # Global error handling
│   ├── rateLimiter.ts # Rate limiting
│   └── validation.ts  # Request validation
├── types/             # TypeScript type definitions
│   └── product.ts
├── utils/             # Utility functions
│   └── logger.ts      # Logging configuration
└── index.ts           # Application entry point
```

## 🛠 Quick Start

### For New Projects

If you're starting fresh:

1. **Environment Setup**:
   ```bash
   cp .env.example .env
   # Edit .env with your Supabase credentials
   ```

2. **Install Dependencies**:
   ```bash
   npm install
   ```

3. **Start Service**:
   ```bash
   npm run dev
   ```

### For Existing Admin Panel Integration

**⚠️ IMPORTANT: If you have an existing admin panel (like the one in this repository), follow the comprehensive integration guide:**

👉 **[Admin Panel Integration Guide](./ADMIN_INTEGRATION_GUIDE.md)**

This guide provides:
- Zero-downtime migration strategy
- Backward compatibility with existing code
- Gradual feature rollout
- Rollback procedures
- Complete step-by-step instructions

### Prerequisites
- Node.js 18+
- Existing Supabase products table (compatible out-of-the-box)
- Redis instance (optional for caching)
- Elasticsearch instance (optional for advanced search)

## 🔌 API Endpoints

### Public Endpoints (No Authentication)

#### Search Products
```http
GET /api/products/search?q=laptop&category_id=123&min_price=100&max_price=1000
```

#### Get Product Details
```http
GET /api/products/:id
```

#### Get Product Recommendations
```http
GET /api/products/:id/recommendations?type=similar&limit=10
```

### Protected Endpoints (Authentication Required)

#### Create Product
```http
POST /api/products
Content-Type: application/json
Authorization: Bearer <token>

{
  "name": "MacBook Pro",
  "description": "Latest MacBook Pro with M3 chip",
  "price": 1999.99,
  "category_id": "electronics-uuid",
  "stock_quantity": 50,
  "images": [{"url": "...", "alt": "..."}]
}
```

#### Update Product
```http
PUT /api/products/:id
Content-Type: application/json
Authorization: Bearer <token>

{
  "price": 1899.99,
  "stock_quantity": 45
}
```

#### Update Stock
```http
POST /api/products/:id/stock
Content-Type: application/json
Authorization: Bearer <token>

{
  "quantity_change": -5,
  "reason": "sale",
  "notes": "Sold 5 units"
}
```

#### Bulk Operations
```http
POST /api/products/bulk
Content-Type: application/json
Authorization: Bearer <token>

{
  "action": "update_price",
  "product_ids": ["uuid1", "uuid2"],
  "data": {
    "price": 999.99
  }
}
```

### Admin Endpoints (Admin Role Required)

#### Get All Products (Admin)
```http
GET /api/products
Authorization: Bearer <admin-token>
```

## 🔄 Integration with Existing Apps

### Mobile App Integration (React Native)

Your existing API calls in `src/api/server/api.ts` will work seamlessly:

```typescript
// Your existing mobile app code works unchanged
const products = await api.get('/products/search', { params: filters })
const product = await api.get(`/products/${id}`)
```

### Admin Panel Integration (Next.js)

Your existing admin panel product management continues to work:

```typescript
// Your existing admin code works unchanged
const response = await fetch('/api/products', {
  method: 'POST',
  headers: { 'Authorization': `Bearer ${token}` },
  body: JSON.stringify(productData)
})
```

## 📊 Enhanced Features

### Intelligent Caching
- **Product Caching**: Frequently accessed products cached in Redis
- **Search Result Caching**: Search results cached for faster repeated queries
- **Cache Invalidation**: Automatic cache updates on product changes

### Advanced Search
- **Full-text Search**: Search across name, description, brand
- **Faceted Search**: Filter by multiple attributes simultaneously  
- **Auto-complete**: Product name suggestions (with Elasticsearch)
- **Fuzzy Matching**: Handle typos and partial matches

### Inventory Management
- **Real-time Stock Tracking**: Immediate stock updates
- **Low Stock Alerts**: Automatic notifications when stock runs low
- **Stock Movement Logging**: Audit trail of all stock changes
- **Bulk Stock Updates**: Update multiple products at once

### Performance Monitoring
- **Health Checks**: Monitor service and database health
- **Request Metrics**: Track response times and error rates
- **Resource Usage**: Monitor memory and CPU usage
- **Error Tracking**: Detailed error logging and alerting

## 🧪 Testing

Run tests:
```bash
npm test
```

Run with coverage:
```bash
npm run test:coverage
```

## 🚀 Deployment

### Docker Deployment

1. Build the image:
```bash
docker build -t mukulah-product-service .
```

2. Run the container:
```bash
docker run -p 3002:3002 --env-file .env mukulah-product-service
```

### Production Considerations

1. **Environment Variables**: Set all required environment variables
2. **Redis**: Set up Redis cluster for high availability
3. **Elasticsearch**: Configure Elasticsearch cluster (optional)
4. **Load Balancing**: Use multiple service instances behind load balancer
5. **Monitoring**: Set up application monitoring and alerting
6. **Logging**: Configure centralized logging (ELK stack)

## 🔧 Configuration

### Rate Limiting
```typescript
// Configurable rate limits per endpoint type
const rateLimiters = {
  general: 100,    // requests per minute
  search: 50,      // search requests per minute  
  modify: 20,      // create/update requests per minute
  bulk: 5          // bulk operation requests per minute
}
```

### Caching Strategy
```typescript
// Cache configuration
const cacheConfig = {
  productCache: 300,      // 5 minutes
  searchCache: 180,       // 3 minutes
  recommendationCache: 1800 // 30 minutes
}
```

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature-name`
3. Commit changes: `git commit -am 'Add feature'`
4. Push to branch: `git push origin feature-name`
5. Submit a pull request

## 📝 License

This project is licensed under the MIT License - see the LICENSE file for details.

## 🆘 Support

- **Documentation**: Check this README and inline code comments
- **Issues**: Create GitHub issues for bugs and feature requests
- **Discord**: Join our development community

## 🔮 Roadmap

- [ ] **AI-Powered Recommendations** - Machine learning product recommendations
- [ ] **Real-time Notifications** - WebSocket support for real-time updates
- [ ] **Advanced Analytics** - Product performance dashboards
- [ ] **Multi-tenant Support** - Support for multiple stores/sellers
- [ ] **GraphQL API** - GraphQL endpoint alongside REST API
- [ ] **Export/Import** - CSV/Excel product import/export functionality

---

## Quick Start Checklist

- [ ] Copy `.env.example` to `.env` and configure
- [ ] Run `npm install`
- [ ] Verify Supabase connection
- [ ] Start development server: `npm run dev`
- [ ] Test health endpoint: `http://localhost:3002/health`
- [ ] Test product search: `http://localhost:3002/api/products/search`
- [ ] Integrate with your existing mobile app and admin panel

Your Product Service is now ready to enhance your existing Supabase-based e-commerce platform! 🎉