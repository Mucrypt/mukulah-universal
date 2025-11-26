#!/bin/bash
# Redis Cluster Setup and Management Script
# Mukulah Universal Platform Cache Layer
# Version: 1.0

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
REDIS_PASSWORD="mukulah_redis_cluster_2025"
CLUSTER_NODES=(
    "redis-master-1:6379"
    "redis-master-2:6379" 
    "redis-master-3:6379"
    "redis-slave-1:6379"
    "redis-slave-2:6379"
    "redis-slave-3:6379"
)

# Functions
log_info() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

log_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

log_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Check if Docker is running
check_docker() {
    if ! docker info > /dev/null 2>&1; then
        log_error "Docker is not running. Please start Docker first."
        exit 1
    fi
    log_success "Docker is running"
}

# Start Redis cluster
start_cluster() {
    log_info "Starting Redis cluster..."
    
    # Start all Redis nodes
    docker-compose up -d redis-master-1 redis-master-2 redis-master-3 redis-slave-1 redis-slave-2 redis-slave-3
    
    # Wait for nodes to be ready
    log_info "Waiting for Redis nodes to be ready..."
    sleep 15
    
    # Check if nodes are running
    for node in "${CLUSTER_NODES[@]}"; do
        container_name=$(echo $node | cut -d':' -f1)
        if docker ps --filter "name=${container_name}" --filter "status=running" -q | grep -q .; then
            log_success "${container_name} is running"
        else
            log_error "${container_name} is not running"
            exit 1
        fi
    done
}

# Initialize cluster
init_cluster() {
    log_info "Initializing Redis cluster..."
    
    # Create cluster
    docker run --rm --net cache_redis-cluster-net redis:7-alpine \
        redis-cli --cluster create \
        ${CLUSTER_NODES[@]} \
        --cluster-replicas 1 \
        --cluster-yes \
        -a ${REDIS_PASSWORD}
    
    if [ $? -eq 0 ]; then
        log_success "Redis cluster initialized successfully"
    else
        log_error "Failed to initialize Redis cluster"
        exit 1
    fi
}

# Check cluster status
check_cluster() {
    log_info "Checking cluster status..."
    
    docker run --rm --net cache_redis-cluster-net redis:7-alpine \
        redis-cli -h redis-master-1 -p 6379 -a ${REDIS_PASSWORD} \
        --cluster check redis-master-1:6379
}

# Get cluster info
cluster_info() {
    log_info "Getting cluster information..."
    
    echo -e "\n${BLUE}=== Cluster Nodes ===${NC}"
    docker run --rm --net cache_redis-cluster-net redis:7-alpine \
        redis-cli -h redis-master-1 -p 6379 -a ${REDIS_PASSWORD} \
        cluster nodes
    
    echo -e "\n${BLUE}=== Cluster Info ===${NC}"
    docker run --rm --net cache_redis-cluster-net redis:7-alpine \
        redis-cli -h redis-master-1 -p 6379 -a ${REDIS_PASSWORD} \
        cluster info
    
    echo -e "\n${BLUE}=== Memory Usage ===${NC}"
    for node in redis-master-1 redis-master-2 redis-master-3; do
        echo -e "\n${YELLOW}${node}:${NC}"
        docker run --rm --net cache_redis-cluster-net redis:7-alpine \
            redis-cli -h ${node} -p 6379 -a ${REDIS_PASSWORD} \
            info memory | grep -E "(used_memory_human|maxmemory_human|used_memory_peak_human)"
    done
}

# Test cluster performance
test_performance() {
    log_info "Running performance tests..."
    
    echo -e "\n${BLUE}=== SET Performance Test ===${NC}"
    docker run --rm --net cache_redis-cluster-net redis:7-alpine \
        redis-cli -h redis-master-1 -p 6379 -a ${REDIS_PASSWORD} \
        --cluster --eval /dev/stdin redis-master-1:6379 <<< "
        for i=1,10000 do
            redis.call('set', 'test:key:' .. i, 'value:' .. i, 'EX', 3600)
        end
        return 'SET test completed'
        "
    
    echo -e "\n${BLUE}=== GET Performance Test ===${NC}"
    docker run --rm --net cache_redis-cluster-net redis:7-alpine \
        redis-cli -h redis-master-1 -p 6379 -a ${REDIS_PASSWORD} \
        --cluster --eval /dev/stdin redis-master-1:6379 <<< "
        local count = 0
        for i=1,10000 do
            local result = redis.call('get', 'test:key:' .. i)
            if result then count = count + 1 end
        end
        return 'GET test completed. Found: ' .. count .. ' keys'
        "
    
    log_success "Performance tests completed"
}

# Cleanup test data
cleanup_test() {
    log_info "Cleaning up test data..."
    
    docker run --rm --net cache_redis-cluster-net redis:7-alpine \
        redis-cli -h redis-master-1 -p 6379 -a ${REDIS_PASSWORD} \
        --cluster --eval /dev/stdin redis-master-1:6379 <<< "
        local keys = redis.call('keys', 'test:*')
        if #keys > 0 then
            redis.call('del', unpack(keys))
            return 'Deleted ' .. #keys .. ' test keys'
        else
            return 'No test keys found'
        end
        "
    
    log_success "Test cleanup completed"
}

# Monitor cluster
monitor_cluster() {
    log_info "Starting cluster monitoring (Press Ctrl+C to stop)..."
    
    while true; do
        clear
        echo -e "${GREEN}=== Redis Cluster Monitor ===${NC}"
        echo -e "Timestamp: $(date)"
        echo -e "\n${BLUE}=== Cluster Status ===${NC}"
        
        # Check if all nodes are reachable
        for node in redis-master-1 redis-master-2 redis-master-3; do
            if docker run --rm --net cache_redis-cluster-net redis:7-alpine \
                redis-cli -h ${node} -p 6379 -a ${REDIS_PASSWORD} ping > /dev/null 2>&1; then
                echo -e "${GREEN}✓${NC} ${node} - Online"
            else
                echo -e "${RED}✗${NC} ${node} - Offline"
            fi
        done
        
        echo -e "\n${BLUE}=== Key Statistics ===${NC}"
        docker run --rm --net cache_redis-cluster-net redis:7-alpine \
            redis-cli -h redis-master-1 -p 6379 -a ${REDIS_PASSWORD} \
            info keyspace
        
        echo -e "\n${BLUE}=== Memory Usage ===${NC}"
        for node in redis-master-1 redis-master-2 redis-master-3; do
            memory_info=$(docker run --rm --net cache_redis-cluster-net redis:7-alpine \
                redis-cli -h ${node} -p 6379 -a ${REDIS_PASSWORD} \
                info memory | grep "used_memory_human")
            echo "${node}: ${memory_info}"
        done
        
        sleep 5
    done
}

# Stop cluster
stop_cluster() {
    log_info "Stopping Redis cluster..."
    docker-compose down
    log_success "Redis cluster stopped"
}

# Reset cluster (dangerous!)
reset_cluster() {
    log_warning "This will destroy all data in the cluster!"
    read -p "Are you sure? (yes/no): " confirm
    
    if [ "$confirm" = "yes" ]; then
        log_info "Resetting cluster..."
        docker-compose down -v
        docker system prune -f
        log_success "Cluster reset completed"
    else
        log_info "Reset cancelled"
    fi
}

# Show help
show_help() {
    echo -e "${GREEN}Redis Cluster Management Script${NC}"
    echo -e "Usage: $0 [command]"
    echo -e ""
    echo -e "Commands:"
    echo -e "  ${BLUE}start${NC}       - Start the Redis cluster"
    echo -e "  ${BLUE}init${NC}        - Initialize the cluster (run after start)"
    echo -e "  ${BLUE}status${NC}      - Check cluster status"
    echo -e "  ${BLUE}info${NC}        - Show detailed cluster information"
    echo -e "  ${BLUE}test${NC}        - Run performance tests"
    echo -e "  ${BLUE}cleanup${NC}     - Clean up test data"
    echo -e "  ${BLUE}monitor${NC}     - Monitor cluster in real-time"
    echo -e "  ${BLUE}stop${NC}        - Stop the cluster"
    echo -e "  ${BLUE}reset${NC}       - Reset cluster (destroys all data)"
    echo -e "  ${BLUE}help${NC}        - Show this help"
    echo -e ""
    echo -e "Examples:"
    echo -e "  $0 start && $0 init    # Start and initialize cluster"
    echo -e "  $0 status              # Check if cluster is healthy"
    echo -e "  $0 monitor             # Watch cluster in real-time"
}

# Main script logic
case "$1" in
    start)
        check_docker
        start_cluster
        ;;
    init)
        init_cluster
        ;;
    status|check)
        check_cluster
        ;;
    info)
        cluster_info
        ;;
    test)
        test_performance
        ;;
    cleanup)
        cleanup_test
        ;;
    monitor)
        monitor_cluster
        ;;
    stop)
        stop_cluster
        ;;
    reset)
        reset_cluster
        ;;
    help|--help|-h)
        show_help
        ;;
    *)
        log_error "Unknown command: $1"
        echo ""
        show_help
        exit 1
        ;;
esac