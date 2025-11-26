#!/bin/bash

# User Service Startup Script
# Quick setup and testing for development

echo "🚀 Mukulah Universal Platform - User Service"
echo "============================================="

# Check if .env exists
if [ ! -f .env ]; then
    echo "⚠️  Creating .env file from example..."
    cp .env.example .env
    echo "✅ Please configure your .env file with actual values"
fi

# Install dependencies if node_modules doesn't exist
if [ ! -d "node_modules" ]; then
    echo "📦 Installing dependencies..."
    npm install
fi

# Build the service
echo "🔨 Building the service..."
npm run build

# Check if Redis is running
echo "🔍 Checking Redis connection..."
if ! redis-cli ping > /dev/null 2>&1; then
    echo "⚠️  Redis is not running. Starting Redis with Docker..."
    docker run -d --name mukulah-redis -p 6379:6379 redis:7-alpine
fi

# Check database connectivity (basic check)
echo "🗄️  Database connection will be checked on startup..."

# Start the service
echo "🎯 Starting User Service..."
echo "📍 Service will be available at: http://localhost:3001"
echo "📊 Health check: http://localhost:3001/health"
echo "📈 Metrics: http://localhost:3001/metrics"
echo ""
echo "📖 API Documentation:"
echo "   Auth: http://localhost:3001/api/v1/auth/*"
echo "   Users: http://localhost:3001/api/v1/users/*"
echo ""
echo "🛑 Press Ctrl+C to stop the service"
echo ""

# Start in development mode
npm run dev