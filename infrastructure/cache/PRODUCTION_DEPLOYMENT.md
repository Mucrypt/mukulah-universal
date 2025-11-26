# Redis Cluster Production Deployment Guide
# Mukulah Universal Platform - Advanced Cache Service

## 🚀 Quick Start Production Deployment

### Prerequisites
- Docker & Docker Compose installed
- Minimum 4GB RAM available
- Port ranges 6379-6384 and 16379-16384 available

### 1. Deploy Redis Cluster
```bash
# Clone and navigate to cache directory
cd /home/mukulah/mukulah-universal/infrastructure/cache

# Install dependencies
npm install

# Generate node configurations
node deploy-cluster.js

# Start the cluster
docker-compose up -d

# Initialize cluster (automatic with deploy script)
# Manual: docker exec -it redis-master-1 redis-cli --cluster create \
#   redis-master-1:6379 redis-master-2:6380 redis-master-3:6381 \
#   --cluster-replicas 1 --cluster-yes -a mukulah_redis_cluster_2025
```

### 2. Verify Deployment
```bash
# Run comprehensive tests
node cluster-performance-test.js

# Check cluster status
./cluster-manager.js status

# View cluster nodes
docker exec -it redis-master-1 redis-cli -a mukulah_redis_cluster_2025 cluster nodes
```

### 3. Start Cache Service API
```bash
# Build and start cache service
npm run build
npm start

# Or using Docker
docker-compose up cache-service -d
```

## 📊 Performance Features

### Advanced Caching Layers
- **L1 Cache**: In-memory LRU cache (10,000 items, 5min TTL)
- **L2 Cache**: Redis Cluster with 6 nodes (3 masters, 3 slaves)
- **Compression**: Automatic gzip compression for large values
- **Serialization**: JSON with optional MessagePack support

### Production Optimizations
- **Circuit Breaker**: Auto-failover when Redis unavailable
- **Connection Pooling**: Optimized Redis cluster connections
- **Lazy Loading**: Deferred connections until needed
- **Memory Management**: Lazy freeing and efficient eviction
- **Monitoring**: Built-in Prometheus metrics

### Performance Benchmarks
Expected performance on standard hardware:
- **SET Operations**: 5,000+ ops/sec
- **GET Operations**: 10,000+ ops/sec  
- **MSET Batch**: 1,000+ items/sec
- **MGET Batch**: 2,000+ items/sec
- **Response Time**: <5ms average

## 🔧 Configuration

### Environment Variables
```bash
# Redis Configuration
REDIS_PASSWORD=mukulah_redis_cluster_2025
REDIS_CLUSTER_NODES=redis-master-1:6379,redis-master-2:6380,redis-master-3:6381

# Cache Service Settings
NODE_ENV=production
PORT=3002
LOG_LEVEL=info
CACHE_DEFAULT_TTL=3600
CACHE_MAX_MEMORY=256mb
METRICS_ENABLED=true

# Security
ALLOWED_ORIGINS=http://localhost:3000,https://your-domain.com
```

### Redis Cluster Configuration
Each Redis node is configured with:
- **Memory**: 512MB per node with LRU eviction
- **Persistence**: RDB snapshots (900s/1, 300s/10, 60s/10000)
- **Security**: Password authentication, disabled dangerous commands
- **Performance**: Lazy freeing, optimized data structures

## 📈 Monitoring & Observability

### Metrics Endpoints
- **Health Check**: `GET /health`
- **Metrics**: `GET /metrics` (Prometheus format)
- **Stats**: `GET /stats` (detailed performance stats)

### Key Metrics Monitored
- Cache hit/miss ratios
- Request latency distribution
- Memory usage (local + Redis)
- Connection pool statistics
- Circuit breaker state
- Cluster node health

### Alerting Thresholds
- Cache hit ratio < 80%
- Average latency > 50ms
- Memory usage > 90%
- Circuit breaker open
- Node failures

## 🔒 Security

### Authentication
- Redis password authentication
- Service-to-service authentication via headers
- Network isolation via Docker networks

### Network Security
- Internal cluster communication on private network
- External API access via defined ports only
- Rate limiting on API endpoints

### Data Protection
- Encryption in transit (Redis AUTH)
- Secure key naming conventions
- TTL-based automatic cleanup

## 🛠️ Management Commands

### Cluster Management
```bash
# Start cluster
./cluster-manager.js start

# Stop cluster  
./cluster-manager.js stop

# Check status
./cluster-manager.js status

# Run performance tests
./cluster-manager.js test

# Monitor in real-time
./cluster-manager.js monitor
```

### Cache Operations
```bash
# Set value
curl -X PUT "http://localhost:3002/cache/mykey" \
  -H "Content-Type: application/json" \
  -d '{"value": "myvalue", "ttl": 3600}'

# Get value
curl "http://localhost:3002/cache/mykey"

# Delete value
curl -X DELETE "http://localhost:3002/cache/mykey"

# Invalidate by tag
curl -X DELETE "http://localhost:3002/cache/tags/products"

# Batch operations
curl -X POST "http://localhost:3002/cache/mset" \
  -H "Content-Type: application/json" \
  -d '{"entries": [{"key": "key1", "data": "value1"}, {"key": "key2", "data": "value2"}]}'
```

## 🔧 Troubleshooting

### Common Issues

#### Cluster Formation Failed
```bash
# Check node connectivity
docker exec -it redis-master-1 redis-cli -a mukulah_redis_cluster_2025 ping

# Reset cluster
docker exec -it redis-master-1 redis-cli -a mukulah_redis_cluster_2025 cluster reset

# Reinitialize
docker exec -it redis-master-1 redis-cli --cluster create \
  redis-master-1:6379 redis-master-2:6380 redis-master-3:6381 \
  --cluster-replicas 1 --cluster-yes -a mukulah_redis_cluster_2025
```

#### High Memory Usage
```bash
# Check memory per node
docker exec -it redis-master-1 redis-cli -a mukulah_redis_cluster_2025 info memory

# Trigger cleanup
docker exec -it redis-master-1 redis-cli -a mukulah_redis_cluster_2025 memory purge

# Analyze key sizes
docker exec -it redis-master-1 redis-cli -a mukulah_redis_cluster_2025 --bigkeys
```

#### Performance Issues
```bash
# Check slow log
docker exec -it redis-master-1 redis-cli -a mukulah_redis_cluster_2025 slowlog get 10

# Monitor commands
docker exec -it redis-master-1 redis-cli -a mukulah_redis_cluster_2025 monitor

# Run performance test
node cluster-performance-test.js
```

#### Circuit Breaker Open
```bash
# Check cache service logs
docker logs mukulah-cache-service --tail 50

# Verify Redis connectivity
curl http://localhost:3002/health

# Reset circuit breaker (restart service)
docker restart mukulah-cache-service
```

## 📦 Scaling

### Horizontal Scaling
To add more Redis nodes:
1. Update `docker-compose.yml` with new nodes
2. Run cluster rebalancing
3. Update application configuration

### Vertical Scaling
To increase node capacity:
1. Update memory limits in `docker-compose.yml`
2. Adjust Redis maxmemory settings
3. Restart nodes one by one

### Load Balancing
- Use read slaves for read-heavy workloads
- Implement client-side routing
- Consider Redis Proxy for connection pooling

## 🔄 Backup & Recovery

### Automated Backups
```bash
# RDB snapshots are automatic (configured intervals)
# Manual snapshot
docker exec -it redis-master-1 redis-cli -a mukulah_redis_cluster_2025 bgsave

# Copy backup files
docker cp redis-master-1:/data/dump.rdb ./backups/
```

### Recovery Process
```bash
# Stop cluster
docker-compose down

# Restore backup files to data volumes
cp ./backups/dump.rdb ./data/redis-master-1/

# Start cluster
docker-compose up -d
```

## 🚀 Production Checklist

- [ ] All Redis nodes healthy and clustered
- [ ] Cache service API responding
- [ ] Performance tests passing (>80% score)
- [ ] Monitoring configured and alerting
- [ ] Backup strategy implemented  
- [ ] Security review completed
- [ ] Load testing performed
- [ ] Failover scenarios tested
- [ ] Documentation updated
- [ ] Team training completed

## 📞 Support

For issues or questions:
1. Check logs: `docker logs <container-name>`
2. Run diagnostics: `./cluster-manager.js status`
3. Review monitoring dashboards
4. Contact DevOps team

---

**Mukulah Universal Platform Cache Service**  
Version 2.0 - Production Ready  
Last Updated: 2025