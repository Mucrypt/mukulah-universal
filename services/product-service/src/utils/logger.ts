 import winston from 'winston'

// Define log levels
const levels = {
  error: 0,
  warn: 1,
  info: 2,
  http: 3,
  debug: 4
}

// Define colors for each level
const colors = {
  error: 'red',
  warn: 'yellow',
  info: 'green',
  http: 'magenta',
  debug: 'blue'
}

// Add colors to winston
winston.addColors(colors)

// Define log format
const format = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss:ms' }),
  winston.format.errors({ stack: true }),
  winston.format.colorize({ all: true }),
  winston.format.printf(info => {
    const { timestamp, level, message, ...args } = info
    const ts = String(timestamp).slice(0, -4) // Remove milliseconds
    
    // Handle object logging
    const meta = Object.keys(args).length ? JSON.stringify(args, null, 2) : ''
    
    return `${ts} [${level}]: ${message} ${meta}`
  })
)

// Define console format (without colors for production)
const consoleFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.errors({ stack: true }),
  winston.format.json()
)

// Create transports
const transports = []

// Console transport
if (process.env.NODE_ENV === 'development') {
  transports.push(
    new winston.transports.Console({
      format: format,
      level: 'debug'
    })
  )
} else {
  transports.push(
    new winston.transports.Console({
      format: consoleFormat,
      level: 'info'
    })
  )
}

// File transports for production
if (process.env.NODE_ENV === 'production') {
  // Error log file
  transports.push(
    new winston.transports.File({
      filename: 'logs/error.log',
      level: 'error',
      format: consoleFormat,
      maxsize: 5242880, // 5MB
      maxFiles: 5
    })
  )

  // Combined log file
  transports.push(
    new winston.transports.File({
      filename: 'logs/combined.log',
      format: consoleFormat,
      maxsize: 5242880, // 5MB
      maxFiles: 5
    })
  )
}

// Create the logger
export const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || (process.env.NODE_ENV === 'development' ? 'debug' : 'info'),
  levels,
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  transports,
  // Handle uncaught exceptions
  exceptionHandlers: [
    new winston.transports.File({ filename: 'logs/exceptions.log' })
  ],
  // Handle unhandled promise rejections
  rejectionHandlers: [
    new winston.transports.File({ filename: 'logs/rejections.log' })
  ]
})

// Create a stream object for HTTP request logging (Morgan)
export const loggerStream = {
  write: (message: string) => {
    logger.http(message.trim())
  }
}

// Helper functions for structured logging
export const logWithContext = (level: string, message: string, context: any = {}) => {
  logger.log(level, message, {
    service: 'product-service',
    timestamp: new Date().toISOString(),
    ...context
  })
}

export const logError = (error: Error, context: any = {}) => {
  logger.error(error.message, {
    service: 'product-service',
    error: {
      name: error.name,
      message: error.message,
      stack: error.stack
    },
    timestamp: new Date().toISOString(),
    ...context
  })
}

export const logRequest = (req: any, context: any = {}) => {
  logger.http('Request', {
    service: 'product-service',
    request: {
      method: req.method,
      url: req.url,
      headers: req.headers,
      body: req.body,
      user: req.user?.id
    },
    timestamp: new Date().toISOString(),
    ...context
  })
}

export const logResponse = (res: any, responseTime: number, context: any = {}) => {
  logger.http('Response', {
    service: 'product-service',
    response: {
      statusCode: res.statusCode,
      responseTime: `${responseTime}ms`
    },
    timestamp: new Date().toISOString(),
    ...context
  })
}

// Create logs directory if it doesn't exist
if (process.env.NODE_ENV === 'production') {
  const fs = require('fs')
  const path = require('path')
  
  const logsDir = path.join(process.cwd(), 'logs')
  if (!fs.existsSync(logsDir)) {
    fs.mkdirSync(logsDir, { recursive: true })
  }
}