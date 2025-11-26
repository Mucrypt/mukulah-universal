#!/bin/bash

# Database Sync Service Build Script
# Builds the TypeScript sync service for production

set -e

echo "🔧 Building Database Sync Service..."

# Install dependencies if node_modules doesn't exist
if [ ! -d "node_modules" ]; then
  echo "📦 Installing dependencies..."
  npm install
fi

# Clean previous build
if [ -d "dist" ]; then
  echo "🧹 Cleaning previous build..."
  rm -rf dist
fi

# Build TypeScript
echo "🏗️ Compiling TypeScript..."
npx tsc

# Check if build was successful
if [ $? -eq 0 ]; then
  echo "✅ Build completed successfully!"
  echo "📁 Output files in ./dist/"
  ls -la dist/
else
  echo "❌ Build failed!"
  exit 1
fi

echo "🚀 Ready for deployment!"