#!/usr/bin/env node

/**
 * Redis Cluster Production Deployment Script
 * Automated deployment, configuration, and monitoring setup
 */

const { exec, spawn } = require('child_process')
const fs = require('fs')
const path = require('path')
const util = require('util')

const execAsync = util.promisify(exec)

class RedisClusterDeployer {
  constructor() {
    this.config = {
      nodes: [
        { name: 'redis-master-1', port: 6379, role: 'master' },
        { name: 'redis-master-2', port: 6380, role: 'master' },
        { name: 'redis-master-3', port: 6381, role: 'master' },
        { name: 'redis-slave-1', port: 6382, role: 'slave' },
        { name: 'redis-slave-2', port: 6383, role: 'slave' },
        { name: 'redis-slave-3', port: 6384, role: 'slave' }
      ],
      password: process.env.REDIS_PASSWORD || 'mukulah_redis_cluster_2025',
      network: 'mukulah_cluster_network',
      dataPath: '/home/mukulah/mukulah-universal/infrastructure/cache/data',
      logPath: '/home/mukulah/mukulah-universal/infrastructure/cache/logs'
    }
    
    this.deploymentSteps = [
      'validateEnvironment',
      'createDirectories', 
      'generateConfigs',
      'createNetwork',
      'deployNodes',
      'initializeCluster',
      'configureReplication',
      'validateDeployment',
      'setupMonitoring'
    ]
  }

  async deploy() {
    console.log('🚀 Starting Redis Cluster Production Deployment')
    console.log('=' .repeat(60))
    
    try {
      for (const step of this.deploymentSteps) {
        console.log(`\n📋 Executing: ${step}`)
        await this[step]()
        console.log(`✅ Completed: ${step}`)
      }
      
      console.log('\n🎉 Redis Cluster Deployment Complete!')
      console.log('=' .repeat(60))
      
      await this.printSummary()
      return true
    } catch (error) {
      console.error(`💥 Deployment failed at step: ${error.step || 'unknown'}`)
      console.error(`Error: ${error.message}`)
      return false
    }
  }

  async validateEnvironment() {
    // Check Docker
    try {
      await execAsync('docker --version')
      console.log('✅ Docker found')
    } catch (error) {
      throw new Error('Docker not found. Please install Docker first.')
    }

    // Check Docker Compose
    try {
      await execAsync('docker-compose --version')
      console.log('✅ Docker Compose found')
    } catch (error) {
      throw new Error('Docker Compose not found. Please install Docker Compose first.')
    }

    // Check available memory
    const memInfo = fs.readFileSync('/proc/meminfo', 'utf8')
    const memAvailable = parseInt(memInfo.match(/MemAvailable:\s+(\d+)/)[1]) * 1024
    const requiredMem = 2 * 1024 * 1024 * 1024 // 2GB minimum
    
    if (memAvailable < requiredMem) {
      console.warn(`⚠️ Low memory: ${Math.round(memAvailable/1024/1024/1024*100)/100}GB available, 2GB+ recommended`)
    } else {
      console.log(`✅ Memory: ${Math.round(memAvailable/1024/1024/1024*100)/100}GB available`)
    }

    // Check disk space
    try {
      const { stdout } = await execAsync(`df -h ${__dirname}`)
      const diskInfo = stdout.split('\n')[1].split(/\s+/)
      console.log(`✅ Disk space: ${diskInfo[3]} available`)
    } catch (error) {
      console.warn('⚠️ Could not check disk space')
    }
  }

  async createDirectories() {
    const dirs = [
      this.config.dataPath,
      this.config.logPath,
      path.join(__dirname, 'configs'),
      path.join(__dirname, 'monitoring')
    ]
    
    for (const dir of dirs) {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true })
        console.log(`📁 Created directory: ${dir}`)
      }
    }
  }

  async generateConfigs() {
    console.log('⚙️ Generating Redis configurations...')
    
    for (const node of this.config.nodes) {
      const config = this.generateRedisConfig(node)
      const configPath = path.join(__dirname, 'configs', `${node.name}.conf`)
      
      fs.writeFileSync(configPath, config)
      console.log(`📝 Generated config: ${node.name}.conf`)
    }
  }

  generateRedisConfig(node) {
    return `# Redis ${node.name} Configuration
# Generated at ${new Date().toISOString()}

# Basic Settings
port ${node.port}
protected-mode yes
requirepass ${this.config.password}
masterauth ${this.config.password}

# Cluster Configuration
cluster-enabled yes
cluster-config-file nodes-${node.port}.conf
cluster-node-timeout 15000
cluster-announce-ip ${node.name}
cluster-announce-port ${node.port}
cluster-announce-bus-port ${node.port + 10000}

# Persistence
save 900 1
save 300 10
save 60 10000
rdbcompression yes
rdbchecksum yes
dbfilename dump-${node.port}.rdb
dir /data

# Logging
loglevel notice
logfile /var/log/redis/redis-${node.port}.log
syslog-enabled yes
syslog-ident redis-${node.name}

# Memory Management
maxmemory 512mb
maxmemory-policy allkeys-lru
lazyfree-lazy-eviction yes
lazyfree-lazy-expire yes
lazyfree-lazy-server-del yes

# Network
tcp-backlog 511
tcp-keepalive 300
timeout 0

# Performance Optimizations
hash-max-ziplist-entries 512
hash-max-ziplist-value 64
list-max-ziplist-size -2
list-compress-depth 0
set-max-intset-entries 512
zset-max-ziplist-entries 128
zset-max-ziplist-value 64
hll-sparse-max-bytes 3000

# Security
bind 0.0.0.0
rename-command FLUSHDB ""
rename-command FLUSHALL ""
rename-command EVAL ""
rename-command DEBUG ""

# Replication (for slaves)
${node.role === 'slave' ? `replica-read-only yes
replica-serve-stale-data yes
replica-priority 100` : ''}

# Client Output Buffer Limits
client-output-buffer-limit normal 0 0 0
client-output-buffer-limit replica 256mb 64mb 60
client-output-buffer-limit pubsub 32mb 8mb 60

# Slow Log
slowlog-log-slower-than 10000
slowlog-max-len 128
`
  }

  async createNetwork() {
    try {
      await execAsync(`docker network create ${this.config.network} --driver bridge`)
      console.log(`🌐 Created network: ${this.config.network}`)
    } catch (error) {
      if (error.message.includes('already exists')) {
        console.log(`🌐 Network already exists: ${this.config.network}`)
      } else {
        throw error
      }
    }
  }

  async deployNodes() {
    console.log('🚀 Deploying Redis nodes...')
    
    const deployPromises = this.config.nodes.map(node => this.deployNode(node))
    await Promise.all(deployPromises)
    
    // Wait for nodes to start
    console.log('⏳ Waiting for nodes to initialize...')
    await new Promise(resolve => setTimeout(resolve, 10000))
  }

  async deployNode(node) {
    const containerName = node.name
    const configPath = path.join(__dirname, 'configs', `${node.name}.conf`)
    const dataPath = path.join(this.config.dataPath, node.name)
    const logPath = path.join(this.config.logPath, node.name)
    
    // Create node-specific directories
    if (!fs.existsSync(dataPath)) fs.mkdirSync(dataPath, { recursive: true })
    if (!fs.existsSync(logPath)) fs.mkdirSync(logPath, { recursive: true })
    
    const dockerCmd = `docker run -d \\
      --name ${containerName} \\
      --network ${this.config.network} \\
      --restart unless-stopped \\
      -p ${node.port}:${node.port} \\
      -p ${node.port + 10000}:${node.port + 10000} \\
      -v ${configPath}:/usr/local/etc/redis/redis.conf \\
      -v ${dataPath}:/data \\
      -v ${logPath}:/var/log/redis \\
      --sysctl net.core.somaxconn=65535 \\
      --memory=512m \\
      --memory-swap=1g \\
      redis:7-alpine redis-server /usr/local/etc/redis/redis.conf`
    
    try {
      // Remove existing container if it exists
      try {
        await execAsync(`docker rm -f ${containerName}`)
      } catch (e) {} // Ignore if container doesn't exist
      
      await execAsync(dockerCmd.replace(/\\\s+/g, ' '))
      console.log(`✅ Deployed: ${containerName}`)
    } catch (error) {
      throw new Error(`Failed to deploy ${containerName}: ${error.message}`)
    }
  }

  async initializeCluster() {
    console.log('🔧 Initializing Redis Cluster...')
    
    // Get master nodes
    const masterNodes = this.config.nodes
      .filter(node => node.role === 'master')
      .map(node => `${node.name}:${node.port}`)
      .join(' ')
    
    const clusterCmd = `docker exec -it redis-master-1 redis-cli --cluster create ${masterNodes} --cluster-replicas 0 --cluster-yes -a ${this.config.password}`
    
    try {
      await execAsync(clusterCmd)
      console.log('✅ Cluster initialized')
    } catch (error) {
      // Try alternative approach
      console.log('⚠️ Retrying cluster initialization...')
      
      const Redis = require('ioredis')
      const cluster = new Redis.Cluster([
        { host: 'redis-master-1', port: 6379, password: this.config.password },
        { host: 'redis-master-2', port: 6380, password: this.config.password },
        { host: 'redis-master-3', port: 6381, password: this.config.password }
      ], {
        enableOfflineQueue: false,
        maxRedirections: 16,
        retryDelayOnFailover: 100
      })
      
      try {
        await cluster.ping()
        console.log('✅ Cluster connection verified')
        await cluster.quit()
      } catch (clusterError) {
        throw new Error(`Cluster initialization failed: ${clusterError.message}`)
      }
    }
  }

  async configureReplication() {
    console.log('🔄 Configuring replication...')
    
    const Redis = require('ioredis')
    const masterNodes = this.config.nodes.filter(node => node.role === 'master')
    const slaveNodes = this.config.nodes.filter(node => node.role === 'slave')
    
    for (let i = 0; i < slaveNodes.length; i++) {
      const slave = slaveNodes[i]
      const master = masterNodes[i % masterNodes.length]
      
      try {
        const slaveClient = new Redis({
          host: slave.name,
          port: slave.port,
          password: this.config.password
        })
        
        await slaveClient.replicaof(master.name, master.port)
        await slaveClient.quit()
        
        console.log(`✅ ${slave.name} replicating ${master.name}`)
      } catch (error) {
        console.warn(`⚠️ Failed to configure replication for ${slave.name}: ${error.message}`)
      }
    }
  }

  async validateDeployment() {
    console.log('🔍 Validating deployment...')
    
    const Redis = require('ioredis')
    
    try {
      const cluster = new Redis.Cluster([
        { host: 'redis-master-1', port: 6379, password: this.config.password },
        { host: 'redis-master-2', port: 6380, password: this.config.password },
        { host: 'redis-master-3', port: 6381, password: this.config.password }
      ])
      
      // Test basic operations
      await cluster.set('deployment_test', 'success')
      const value = await cluster.get('deployment_test')
      
      if (value !== 'success') {
        throw new Error('Basic operations test failed')
      }
      
      // Get cluster info
      const clusterInfo = await cluster.cluster('info')
      const clusterNodes = await cluster.cluster('nodes')
      
      console.log('✅ Cluster validation passed')
      console.log(`📊 Cluster info: ${clusterInfo.split('\r\n')[0]}`)
      
      await cluster.quit()
    } catch (error) {
      throw new Error(`Deployment validation failed: ${error.message}`)
    }
  }

  async setupMonitoring() {
    console.log('📊 Setting up monitoring...')
    
    // Create monitoring configuration
    const monitoringConfig = {
      version: '3.8',
      services: {
        'redis-exporter': {
          image: 'oliver006/redis_exporter:latest',
          ports: ['9121:9121'],
          environment: [
            `REDIS_ADDR=redis://redis-master-1:6379,redis://redis-master-2:6380,redis://redis-master-3:6381`,
            `REDIS_PASSWORD=${this.config.password}`
          ],
          networks: [this.config.network],
          restart: 'unless-stopped'
        },
        'prometheus': {
          image: 'prom/prometheus:latest',
          ports: ['9090:9090'],
          volumes: ['./monitoring/prometheus.yml:/etc/prometheus/prometheus.yml'],
          networks: [this.config.network],
          restart: 'unless-stopped'
        },
        'grafana': {
          image: 'grafana/grafana:latest',
          ports: ['3001:3000'],
          environment: [
            'GF_SECURITY_ADMIN_PASSWORD=admin'
          ],
          volumes: ['grafana-storage:/var/lib/grafana'],
          networks: [this.config.network],
          restart: 'unless-stopped'
        }
      },
      volumes: {
        'grafana-storage': {}
      },
      networks: {
        [this.config.network]: {
          external: true
        }
      }
    }
    
    // Create Prometheus config
    const prometheusConfig = `
global:
  scrape_interval: 15s

scrape_configs:
  - job_name: 'redis'
    static_configs:
      - targets: ['redis-exporter:9121']
  
  - job_name: 'cache-service'
    static_configs:
      - targets: ['cache-service:3002']
`
    
    // Write configs
    const monitoringPath = path.join(__dirname, 'monitoring')
    fs.writeFileSync(
      path.join(monitoringPath, 'docker-compose.monitoring.yml'),
      `version: '3.8'\n${JSON.stringify(monitoringConfig, null, 2).slice(1, -1)}`
    )
    fs.writeFileSync(path.join(monitoringPath, 'prometheus.yml'), prometheusConfig)
    
    console.log('✅ Monitoring configuration created')
    console.log('   To start monitoring: cd monitoring && docker-compose -f docker-compose.monitoring.yml up -d')
    console.log('   Prometheus: http://localhost:9090')
    console.log('   Grafana: http://localhost:3001 (admin/admin)')
  }

  async printSummary() {
    console.log('\n📋 Deployment Summary')
    console.log('=' .repeat(40))
    console.log('🔗 Redis Cluster Endpoints:')
    
    this.config.nodes.forEach(node => {
      console.log(`   ${node.name}: localhost:${node.port} (${node.role})`)
    })
    
    console.log('\n🔧 Management Commands:')
    console.log('   Status: ./cluster-manager.js status')
    console.log('   Test: ./cluster-manager.js test')
    console.log('   Performance Test: node cluster-performance-test.js')
    console.log('   Stop: ./cluster-manager.js stop')
    
    console.log('\n📊 Monitoring:')
    console.log('   Start: cd monitoring && docker-compose -f docker-compose.monitoring.yml up -d')
    console.log('   Prometheus: http://localhost:9090')
    console.log('   Grafana: http://localhost:3001')
    
    console.log('\n🔐 Security:')
    console.log(`   Password: ${this.config.password}`)
    console.log('   Change password in environment: export REDIS_PASSWORD=your_new_password')
    
    console.log('\n📁 Data & Logs:')
    console.log(`   Data: ${this.config.dataPath}`)
    console.log(`   Logs: ${this.config.logPath}`)
  }
}

// CLI interface
if (require.main === module) {
  const deployer = new RedisClusterDeployer()
  
  deployer.deploy()
    .then(success => {
      if (success) {
        console.log('\n🎉 Deployment successful! Your Redis cluster is ready for production.')
        process.exit(0)
      } else {
        console.log('\n💥 Deployment failed. Check the logs above for details.')
        process.exit(1)
      }
    })
    .catch(error => {
      console.error('💥 Deployment error:', error.message)
      process.exit(1)
    })
}

module.exports = RedisClusterDeployer