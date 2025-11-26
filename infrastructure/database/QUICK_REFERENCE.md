# 🔧 Database Sync Service - Quick Reference

## 🚀 **Quick Commands**

```bash
# Install dependencies
npm install

# Development mode (auto-restart)
npm run dev

# Build for production
npm run build

# Start production service
npm start

# Run tests
npx ts-node test-sync.ts

# Check build output
ls -la dist/
```

---

## ⚙️ **Configuration Examples**

### **E-Commerce Product Sync**
```typescript
{
  id: 'ecommerce_products',
  source: 'supabase',
  target: ['mongodb', 'sqlserver'],
  table: 'products',
  mapping: [
    { source: 'id', target: '_id' },
    { source: 'name', target: 'name' },
    { source: 'price', target: 'price', type: 'number' },
    { source: 'category_id', target: 'category' },
    { source: 'images', target: 'images', type: 'json' }
  ],
  conditions: [
    { field: 'is_active', operator: 'eq', value: true }
  ],
  realtime: true
}
```

### **Travel Destinations Sync**
```typescript
{
  id: 'travel_destinations',
  source: 'supabase', 
  target: ['mongodb'],
  table: 'destinations',
  mapping: [
    { source: 'id', target: '_id' },
    { source: 'name', target: 'destination_name' },
    { source: 'country', target: 'country' },
    { source: 'description', target: 'description' },
    { source: 'coordinates', target: 'location', type: 'json' }
  ],
  realtime: true
}
```

### **Social Posts Sync**
```typescript
{
  id: 'social_posts',
  source: 'supabase',
  target: ['mongodb'],
  table: 'posts', 
  mapping: [
    { source: 'id', target: '_id' },
    { source: 'user_id', target: 'author_id' },
    { source: 'content', target: 'text_content' },
    { source: 'hashtags', target: 'tags', type: 'json' },
    { source: 'media_urls', target: 'media', type: 'json' }
  ],
  conditions: [
    { field: 'is_published', operator: 'eq', value: true }
  ],
  realtime: true
}
```

### **Crypto Hub Portfolio Sync**
```typescript
{
  id: 'crypto_portfolios',
  source: 'supabase',
  target: ['mongodb', 'sqlserver'],
  table: 'crypto_portfolios',
  mapping: [
    { source: 'id', target: '_id' },
    { source: 'user_id', target: 'user_id' },
    { source: 'holdings', target: 'holdings', type: 'json' },
    { source: 'total_value', target: 'total_value', type: 'number' },
    { source: 'performance', target: 'performance', type: 'json' }
  ],
  realtime: true
}
```

### **Real Estate Properties Sync**
```typescript
{
  id: 'real_estate_properties',
  source: 'supabase',
  target: ['mongodb'],
  table: 'properties',
  mapping: [
    { source: 'id', target: '_id' },
    { source: 'title', target: 'property_title' },
    { source: 'price', target: 'price', type: 'number' },
    { source: 'location', target: 'location', type: 'json' },
    { source: 'features', target: 'features', type: 'json' },
    { source: 'images', target: 'gallery', type: 'json' }
  ],
  conditions: [
    { field: 'is_active', operator: 'eq', value: true }
  ],
  realtime: true
}
```

### **Jobs Platform Sync**
```typescript
{
  id: 'job_postings',
  source: 'supabase',
  target: ['mongodb', 'sqlserver'],
  table: 'job_postings',
  mapping: [
    { source: 'id', target: '_id' },
    { source: 'title', target: 'job_title' },
    { source: 'company', target: 'company_name' },
    { source: 'description', target: 'job_description' },
    { source: 'requirements', target: 'requirements', type: 'json' },
    { source: 'salary_range', target: 'salary', type: 'json' },
    { source: 'location', target: 'location' }
  ],
  conditions: [
    { field: 'status', operator: 'eq', value: 'active' }
  ],
  realtime: true
}
```

### **Sports Live Data Sync**
```typescript
{
  id: 'sports_live_scores',
  source: 'redis',
  target: ['sqlserver'],
  table: 'live_scores',
  mapping: [
    { source: 'match_id', target: 'match_id' },
    { source: 'home_team', target: 'home_team' },
    { source: 'away_team', target: 'away_team' },
    { source: 'score', target: 'current_score', type: 'json' },
    { source: 'timestamp', target: 'update_time', type: 'date' }
  ],
  realtime: true
}
```

---

## 🔍 **Monitoring Commands**

### **Check Service Status**
```typescript
const stats = await syncService.getStats()
console.log('Queue Length:', stats.queueLength)
console.log('Failed Events:', stats.failedQueueLength) 
console.log('Active Rules:', stats.syncRules)
console.log('Service Running:', stats.isRunning)
```

### **Redis Queue Monitoring**
```bash
# Connect to Redis
redis-cli

# Check queue lengths
LLEN sync_events
LLEN failed_sync_events

# View queued events
LRANGE sync_events 0 10
```

---

## 🐛 **Troubleshooting**

### **Common Issues & Solutions**

**1. Module not found errors**
```bash
# Solution: Install dependencies
npm install
```

**2. TypeScript compilation errors**
```bash
# Solution: Use skipLibCheck
npx tsc --skipLibCheck
```

**3. Database connection failures**
```bash
# Check environment variables
cat .env

# Test individual connections
node -e "const { MongoClient } = require('mongodb'); new MongoClient('mongodb://localhost:27017').connect().then(() => console.log('MongoDB OK')).catch(console.error)"
```

**4. Redis connection issues**
```bash
# Check Redis is running
redis-cli ping

# Should return: PONG
```

---

## 📊 **Environment Variables**

```bash
# Required for all features
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
MONGODB_URL=mongodb://localhost:27017
SQLSERVER_HOST=localhost
SQLSERVER_USER=sa
SQLSERVER_PASSWORD=your-password
REDIS_URL=redis://localhost:6379

# Note: Currently using Supabase Auth for authentication
# Future migration planned to reduce Supabase dependency
# Custom auth system will be implemented
```

---

## 🔄 **Data Flow Examples**

### **Universal App Sections → Database Usage**

```
🛒 E-Commerce (Shop):
  Products → Supabase (source) → MongoDB (search) → SQL Server (analytics)
  Orders → Supabase (source) → SQL Server (analytics)
  Categories → Supabase (source) → MongoDB (search)
  Cart Items → Supabase (source) → Redis (real-time)

🌍 Travel:
  Destinations → Supabase (source) → MongoDB (search)
  Bookings → Supabase (source) → SQL Server (analytics)
  Reviews → Supabase (source) → MongoDB (search)
  Itineraries → Supabase (source) → MongoDB (search)

💰 Crypto Hub:
  Trades → Supabase (source) → SQL Server (analytics)
  Portfolios → Supabase (source) → MongoDB (search)
  Market Data → Redis (real-time) → SQL Server (analytics)
  Watchlists → Supabase (source) → Redis (real-time)

🏠 Real Estate:
  Properties → Supabase (source) → MongoDB (search)
  Listings → Supabase (source) → SQL Server (analytics)
  Property Images → Supabase (source) → MongoDB (metadata)
  Search Filters → MongoDB (optimized queries)

📱 Social Network:
  Posts → Supabase (source) → MongoDB (search)
  Messages → Supabase (source) → Redis (real-time)
  User Activity → Supabase (source) → SQL Server (analytics)
  Connections → Supabase (source) → MongoDB (graph data)

💼 Services:
  Service Listings → Supabase (source) → MongoDB (search)
  Bookings → Supabase (source) → SQL Server (analytics)
  Provider Profiles → Supabase (source) → MongoDB (search)
  Reviews & Ratings → Supabase (source) → MongoDB (search)

👔 Jobs:
  Job Postings → Supabase (source) → MongoDB (search)
  Applications → Supabase (source) → SQL Server (analytics)
  User Profiles → Supabase (source) → MongoDB (search)
  Skills & Experience → Supabase (source) → MongoDB (search)

🎮 Sports Live:
  Live Scores → Redis (real-time) → SQL Server (analytics)
  Betting Data → Supabase (source) → SQL Server (analytics)
  User Predictions → Supabase (source) → MongoDB (search)
  Match Statistics → Redis (real-time) → SQL Server (analytics)

📺 Media:
  Content Metadata → Supabase (source) → MongoDB (search)
  User Engagement → Supabase (source) → SQL Server (analytics)
  Media Files → Supabase (source) → MongoDB (metadata)
  Streaming Data → Redis (real-time) → SQL Server (analytics)

🔐 Authentication (Current: Supabase Auth):
  User Sessions → Supabase (current) → Redis (sessions)
  User Profiles → Supabase (current) → MongoDB (search)
  Access Tokens → Redis (real-time)
  
  Note: Future migration planned to custom auth system
  with reduced Supabase dependency
```

---

## 🧪 **Testing Examples**

### **Test Product Sync**
```typescript
// Create test product in Supabase
const product = {
  name: 'Test Product',
  price: 99.99,
  category_id: 1,
  is_active: true
}

// Should automatically sync to:
// - MongoDB: Fast product search
// - SQL Server: Sales analytics
```

### **Test Travel Destination**
```typescript
// Create destination in Supabase
const destination = {
  name: 'Paris',
  country: 'France', 
  description: 'City of Light',
  coordinates: { lat: 48.8566, lng: 2.3522 }
}

// Should sync to MongoDB for location search
```

---

## 📁 **File Structure Reference**

```
infrastructure/database/
├── sync-service.ts          # Main sync service code
├── package.json            # Dependencies & scripts
├── tsconfig.json          # TypeScript configuration  
├── Dockerfile             # Container deployment
├── docker-compose.yml     # Multi-service orchestration
├── .env.example           # Environment template
├── test-sync.ts           # Test suite
├── build.sh               # Build script
├── DATABASE_SYNC_GUIDE.md # Complete documentation
└── dist/                  # Compiled JavaScript output
    ├── sync-service.js
    ├── sync-service.d.ts
    └── *.map files
```

---

## 🎯 **Next Steps Integration**

1. **Connect Mobile App**: Update your React Native app to trigger sync events
2. **Add Search Features**: Use MongoDB for fast search across all sections
3. **Build Analytics**: Create dashboards using SQL Server data
4. **Real-time Updates**: Implement WebSocket connections for live updates
5. **Scale Infrastructure**: Deploy to cloud with Kubernetes

**Your universal platform is ready for massive scale! 🚀**