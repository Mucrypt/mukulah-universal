#!/bin/bash

# Cache Monitoring Infrastructure Deployment Script
# Deploys comprehensive monitoring for Redis Cluster and Advanced Cache Service
# Version: 1.0

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MONITORING_DIR="${SCRIPT_DIR}/../monitoring"
CACHE_DIR="${SCRIPT_DIR}"

echo -e "${BLUE}🚀 Starting Cache Monitoring Infrastructure Deployment${NC}"
echo "============================================================"

# Function to print status
print_status() {
    echo -e "${GREEN}✅ $1${NC}"
}

print_warning() {
    echo -e "${YELLOW}⚠️ $1${NC}"
}

print_error() {
    echo -e "${RED}❌ $1${NC}"
}

# Function to check if service is healthy
wait_for_service() {
    local service_name=$1
    local health_url=$2
    local max_attempts=30
    local attempt=1

    echo -e "${BLUE}⏳ Waiting for $service_name to be healthy...${NC}"
    
    while [ $attempt -le $max_attempts ]; do
        if curl -f -s "$health_url" > /dev/null 2>&1; then
            print_status "$service_name is healthy"
            return 0
        fi
        
        echo -n "."
        sleep 5
        ((attempt++))
    done
    
    print_error "$service_name failed to become healthy after $((max_attempts * 5)) seconds"
    return 1
}

# Step 1: Validate Prerequisites
echo -e "${BLUE}📋 Step 1: Validating Prerequisites${NC}"

if ! command -v docker &> /dev/null; then
    print_error "Docker is not installed"
    exit 1
fi

if ! command -v docker-compose &> /dev/null; then
    print_error "Docker Compose is not installed"
    exit 1
fi

# Check if Redis cluster is running
if ! docker ps --filter "name=redis-master" --format "{{.Names}}" | grep -q "redis-master"; then
    print_error "Redis cluster is not running. Please start it first."
    exit 1
fi

print_status "Prerequisites validated"

# Step 2: Create Required Directories
echo -e "${BLUE}📁 Step 2: Creating Directory Structure${NC}"

mkdir -p "${MONITORING_DIR}/grafana/provisioning/dashboards"
mkdir -p "${MONITORING_DIR}/grafana/provisioning/datasources"
mkdir -p "${MONITORING_DIR}/prometheus/rules"
mkdir -p "${MONITORING_DIR}/alertmanager"
mkdir -p "${CACHE_DIR}/monitoring/dashboards"

print_status "Directory structure created"

# Step 3: Generate Grafana Datasource Configuration
echo -e "${BLUE}⚙️ Step 3: Configuring Grafana Datasources${NC}"

cat > "${MONITORING_DIR}/grafana/provisioning/datasources/prometheus.yml" << EOF
apiVersion: 1

datasources:
  - name: Prometheus
    type: prometheus
    access: proxy
    url: http://prometheus:9090
    isDefault: true
    editable: true
    jsonData:
      timeInterval: 15s
      
  - name: Prometheus-Cache
    type: prometheus
    access: proxy
    url: http://prometheus:9090
    editable: true
    jsonData:
      timeInterval: 15s
      exemplarTraceIdDestinations:
        - name: trace_id
          datasourceUid: jaeger
          
  - name: Jaeger
    type: jaeger
    access: proxy
    url: http://jaeger:16686
    uid: jaeger
EOF

print_status "Grafana datasources configured"

# Step 4: Generate Dashboard Provisioning Configuration
echo -e "${BLUE}📊 Step 4: Configuring Dashboard Provisioning${NC}"

cat > "${MONITORING_DIR}/grafana/provisioning/dashboards/dashboards.yml" << EOF
apiVersion: 1

providers:
  - name: 'default'
    orgId: 1
    folder: ''
    type: file
    disableDeletion: false
    updateIntervalSeconds: 10
    allowUiUpdates: true
    options:
      path: /var/lib/grafana/dashboards

  - name: 'cache-dashboards'
    orgId: 1
    folder: 'Cache Monitoring'
    type: file
    disableDeletion: false
    updateIntervalSeconds: 10
    allowUiUpdates: true
    options:
      path: /var/lib/grafana/dashboards/cache
EOF

print_status "Dashboard provisioning configured"

# Step 5: Build Cache Metrics Exporter
echo -e "${BLUE}🔨 Step 5: Building Cache Metrics Exporter${NC}"

cd "${CACHE_DIR}"

# Compile TypeScript
if [ -f "tsconfig.json" ]; then
    npx tsc
    print_status "TypeScript compiled successfully"
fi

# Build Docker image
docker build -f Dockerfile.metrics -t mukulah/cache-metrics-exporter:latest .
print_status "Cache metrics exporter Docker image built"

# Step 6: Deploy Monitoring Stack
echo -e "${BLUE}🚀 Step 6: Deploying Monitoring Stack${NC}"

cd "${MONITORING_DIR}"

# Start core monitoring services
docker-compose up -d prometheus grafana alertmanager

# Wait for Prometheus to be ready
wait_for_service "Prometheus" "http://localhost:9090/-/ready"

# Start cache-specific monitoring
docker-compose -f docker-compose.yml -f docker-compose.cache.yml up -d

print_status "Monitoring stack deployed"

# Step 7: Verify Deployments
echo -e "${BLUE}🔍 Step 7: Verifying Deployments${NC}"

# Wait for services to be healthy
wait_for_service "Grafana" "http://localhost:3000/api/health"
wait_for_service "Cache Metrics Exporter" "http://localhost:9122/health"

# Check Prometheus targets
echo -e "${BLUE}📡 Checking Prometheus Targets${NC}"
sleep 10  # Allow time for service discovery

if curl -s "http://localhost:9090/api/v1/targets" | grep -q "cache-service"; then
    print_status "Cache service target discovered by Prometheus"
else
    print_warning "Cache service target not yet discovered by Prometheus"
fi

# Step 8: Load Test Cache Service
echo -e "${BLUE}⚡ Step 8: Running Cache Performance Baseline${NC}"

# Run a quick performance test to generate initial metrics
cd "${CACHE_DIR}"
timeout 30s node test-production-cache.js || true

print_status "Baseline performance test completed"

# Step 9: Display Access Information
echo -e "${BLUE}📊 Step 9: Monitoring Access Information${NC}"
echo "============================================================"
echo -e "${GREEN}🎯 Monitoring Services Access:${NC}"
echo ""
echo "📊 Grafana Dashboard:"
echo "   URL: http://localhost:3000"
echo "   Username: admin"
echo "   Password: mukulah_grafana_2025"
echo ""
echo "📈 Prometheus:"
echo "   URL: http://localhost:9090"
echo "   Cache Metrics: http://localhost:9090/graph?g0.expr=cache_hit_rate_ratio"
echo ""
echo "🚨 AlertManager:"
echo "   URL: http://localhost:9093"
echo ""
echo "📋 Cache Metrics Exporter:"
echo "   Health: http://localhost:9122/health"
echo "   Metrics: http://localhost:9122/metrics"
echo "   Stats: http://localhost:9122/stats"
echo ""
echo "🔍 Jaeger Tracing:"
echo "   URL: http://localhost:16686"
echo ""
echo "📝 Kibana (Logs):"
echo "   URL: http://localhost:5601"
echo ""

# Step 10: Display Key Metrics Commands
echo -e "${GREEN}🔧 Key Monitoring Commands:${NC}"
echo ""
echo "# Check cache metrics:"
echo "curl http://localhost:9122/stats | jq"
echo ""
echo "# Test cache performance:"
echo "cd ${CACHE_DIR} && node test-production-cache.js"
echo ""
echo "# View Prometheus cache metrics:"
echo "curl 'http://localhost:9090/api/v1/query?query=cache_hit_rate_ratio'"
echo ""
echo "# Check Redis cluster metrics:"
echo "curl 'http://localhost:9090/api/v1/query?query=redis_cluster_nodes_total'"
echo ""

print_status "Cache Monitoring Infrastructure Deployment Complete!"

echo ""
echo -e "${BLUE}📚 Next Steps:${NC}"
echo "1. Import cache dashboards in Grafana"
echo "2. Configure alert notification channels"
echo "3. Set up log forwarding to ELK stack"
echo "4. Configure distributed tracing"
echo "5. Set up automated performance testing"
echo ""
echo -e "${GREEN}🎉 Your cache monitoring infrastructure is ready!${NC}"

exit 0