/**
 * Health Check Script for Docker
 * Simple health check for container orchestration
 */

const http = require('http')

const options = {
  host: 'localhost',
  port: process.env.PORT || 3001,
  path: '/health',
  timeout: 2000
}

const request = http.request(options, (res) => {
  if (res.statusCode === 200) {
    console.log('Health check passed')
    process.exit(0)
  } else {
    console.log(`Health check failed with status: ${res.statusCode}`)
    process.exit(1)
  }
})

request.on('error', (err) => {
  console.log(`Health check failed: ${err.message}`)
  process.exit(1)
})

request.on('timeout', () => {
  console.log('Health check timeout')
  process.exit(1)
})

request.end()