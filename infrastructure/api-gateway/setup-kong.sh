#!/bin/bash

# Kong API Gateway Setup Script
# Mukulah Universal Platform
# Version: 2.0

set -e

echo "🚀 Setting up Kong API Gateway for Mukulah Universal Platform..."

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
COMPOSE_FILE="docker-compose.yml"
KONG_CONFIG="kong-gateway.yml"
KONG_ADMIN_URL="http://localhost:8001"
KONG_PROXY_URL="http://localhost:8000"
KONGA_URL="http://localhost:1337"

# Function to print status
print_status() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

print_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Check if Docker is running
check_docker() {
    print_status "Checking Docker status..."
    if ! docker info > /dev/null 2>&1; then
        print_error "Docker is not running. Please start Docker and try again."
        exit 1
    fi
    print_success "Docker is running"
}

# Check if Docker Compose is available
check_docker_compose() {
    print_status "Checking Docker Compose..."
    if ! command -v docker-compose &> /dev/null; then
        if ! docker compose version &> /dev/null; then
            print_error "Docker Compose is not available"
            exit 1
        fi
        DOCKER_COMPOSE_CMD="docker compose"
    else
        DOCKER_COMPOSE_CMD="docker-compose"
    fi
    print_success "Docker Compose is available"
}

# Create necessary directories
create_directories() {
    print_status "Creating necessary directories..."
    
    mkdir -p logs
    mkdir -p config
    mkdir -p ssl
    
    print_success "Directories created"
}

# Generate SSL certificates (self-signed for development)
generate_ssl_certs() {
    print_status "Generating SSL certificates for development..."
    
    if [ ! -f ssl/kong.crt ] || [ ! -f ssl/kong.key ]; then
        openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
            -keyout ssl/kong.key \
            -out ssl/kong.crt \
            -subj "/C=US/ST=State/L=City/O=Mukulah/CN=localhost"
        
        print_success "SSL certificates generated"
    else
        print_warning "SSL certificates already exist"
    fi
}

# Create external network if it doesn't exist
create_networks() {
    print_status "Creating Docker networks..."
    
    if ! docker network ls | grep -q "microservices-network"; then
        docker network create microservices-network
        print_success "Created microservices-network"
    else
        print_warning "microservices-network already exists"
    fi
}

# Start Kong services
start_services() {
    print_status "Starting Kong API Gateway services..."
    
    # Pull latest images
    $DOCKER_COMPOSE_CMD pull
    
    # Start services
    $DOCKER_COMPOSE_CMD up -d
    
    print_success "Kong services started"
}

# Wait for Kong to be ready
wait_for_kong() {
    print_status "Waiting for Kong to be ready..."
    
    local max_attempts=30
    local attempt=1
    
    while [ $attempt -le $max_attempts ]; do
        if curl -s $KONG_ADMIN_URL/status > /dev/null 2>&1; then
            print_success "Kong is ready!"
            break
        fi
        
        echo -n "."
        sleep 2
        attempt=$((attempt + 1))
    done
    
    if [ $attempt -gt $max_attempts ]; then
        print_error "Kong failed to start within expected time"
        exit 1
    fi
}

# Load Kong configuration
load_kong_config() {
    print_status "Loading Kong configuration..."
    
    if [ -f "$KONG_CONFIG" ]; then
        # Use deck to sync configuration
        if command -v deck &> /dev/null; then
            deck sync --kong-addr $KONG_ADMIN_URL
            print_success "Kong configuration loaded via deck"
        else
            print_warning "deck not found. Please install deck for declarative configuration"
            print_status "Alternative: Use Kong Admin API or Konga GUI"
        fi
    else
        print_error "Kong configuration file not found: $KONG_CONFIG"
    fi
}

# Setup Konga (Kong GUI)
setup_konga() {
    print_status "Setting up Konga (Kong GUI)..."
    
    # Wait for Konga to be ready
    local max_attempts=20
    local attempt=1
    
    while [ $attempt -le $max_attempts ]; do
        if curl -s $KONGA_URL > /dev/null 2>&1; then
            print_success "Konga is ready!"
            break
        fi
        
        echo -n "."
        sleep 3
        attempt=$((attempt + 1))
    done
    
    print_status "Konga GUI available at: $KONGA_URL"
    print_status "Default admin setup required on first visit"
}

# Display service URLs
display_urls() {
    print_success "🎉 Kong API Gateway setup completed!"
    echo ""
    echo "📋 Service URLs:"
    echo "   Kong Proxy (HTTP):  $KONG_PROXY_URL"
    echo "   Kong Proxy (HTTPS): https://localhost:8443"
    echo "   Kong Admin API:     $KONG_ADMIN_URL" 
    echo "   Konga GUI:          $KONGA_URL"
    echo "   Prometheus:         http://localhost:9090"
    echo "   Grafana:            http://localhost:3000 (admin/grafana_admin_2025)"
    echo ""
    echo "🔧 Configuration:"
    echo "   Kong Config:        $KONG_CONFIG"
    echo "   Docker Compose:     $COMPOSE_FILE"
    echo ""
    echo "📊 API Endpoints:"
    echo "   E-Commerce:         $KONG_PROXY_URL/api/v1/products"
    echo "   Travel:             $KONG_PROXY_URL/api/v1/travel"
    echo "   Crypto Hub:         $KONG_PROXY_URL/api/v1/crypto"
    echo "   Real Estate:        $KONG_PROXY_URL/api/v1/real-estate"
    echo "   Social:             $KONG_PROXY_URL/api/v1/social"
    echo "   Jobs:               $KONG_PROXY_URL/api/v1/jobs"
    echo "   Sports Live:        $KONG_PROXY_URL/api/v1/sports"
    echo "   Media:              $KONG_PROXY_URL/api/v1/media"
    echo "   Universal Search:   $KONG_PROXY_URL/api/v1/search"
    echo ""
    echo "🚀 Next Steps:"
    echo "   1. Configure individual microservices"
    echo "   2. Set up authentication keys"
    echo "   3. Configure rate limiting per client"
    echo "   4. Set up monitoring dashboards"
    echo ""
}

# Health check
health_check() {
    print_status "Running health checks..."
    
    # Check Kong status
    if curl -s $KONG_ADMIN_URL/status | grep -q "database.*healthy"; then
        print_success "Kong database is healthy"
    else
        print_warning "Kong database health check failed"
    fi
    
    # Check Redis connection
    if docker exec redis-cluster redis-cli ping | grep -q "PONG"; then
        print_success "Redis is responding"
    else
        print_warning "Redis health check failed"
    fi
    
    print_success "Health checks completed"
}

# Main execution
main() {
    echo "🌟 Mukulah Universal Platform - Kong API Gateway Setup"
    echo "=================================================="
    echo ""
    
    check_docker
    check_docker_compose
    create_directories
    generate_ssl_certs
    create_networks
    start_services
    wait_for_kong
    load_kong_config
    setup_konga
    health_check
    display_urls
}

# Handle script arguments
case "${1:-setup}" in
    setup)
        main
        ;;
    stop)
        print_status "Stopping Kong services..."
        $DOCKER_COMPOSE_CMD down
        print_success "Kong services stopped"
        ;;
    restart)
        print_status "Restarting Kong services..."
        $DOCKER_COMPOSE_CMD restart
        print_success "Kong services restarted"
        ;;
    logs)
        print_status "Showing Kong logs..."
        $DOCKER_COMPOSE_CMD logs -f kong-gateway
        ;;
    status)
        print_status "Checking Kong status..."
        curl -s $KONG_ADMIN_URL/status | jq .
        ;;
    health)
        health_check
        ;;
    *)
        echo "Usage: $0 {setup|stop|restart|logs|status|health}"
        echo ""
        echo "Commands:"
        echo "  setup    - Complete Kong setup (default)"
        echo "  stop     - Stop all Kong services"  
        echo "  restart  - Restart Kong services"
        echo "  logs     - Show Kong logs"
        echo "  status   - Check Kong status"
        echo "  health   - Run health checks"
        exit 1
        ;;
esac