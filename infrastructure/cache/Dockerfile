# Cache Service Production Dockerfile
# Multi-stage build for optimized production deployment

# Development stage
FROM node:18-alpine AS development
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
CMD ["npm", "run", "dev"]

# Build stage
FROM node:18-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production && npm cache clean --force
COPY . .
RUN npm run build

# Production stage
FROM node:18-alpine AS production

# Add system dependencies for Redis and health checks
RUN apk add --no-cache \
    curl \
    tini \
    && rm -rf /var/cache/apk/*

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S cache-service -u 1001

WORKDIR /app

# Copy package files and install production dependencies
COPY package*.json ./
RUN npm ci --only=production && \
    npm cache clean --force && \
    rm -rf /tmp/* /var/tmp/* ~/.npm

# Copy built application
COPY --from=build --chown=cache-service:nodejs /app/dist ./dist
COPY --from=build --chown=cache-service:nodejs /app/node_modules ./node_modules

# Create directories for logs and data
RUN mkdir -p /app/logs /app/data && \
    chown -R cache-service:nodejs /app

# Switch to non-root user
USER cache-service

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
    CMD curl -f http://localhost:${PORT:-3002}/health || exit 1

# Expose port
EXPOSE 3002

# Use tini as init system
ENTRYPOINT ["/sbin/tini", "--"]

# Start the application
CMD ["node", "dist/index.js"]