#!/usr/bin/env node

/**
 * Advanced Redis Cluster Performance Testing Suite
 * Comprehensive testing and benchmarking for production deployment
 */

const Redis = require('ioredis')
const fs = require('fs')
const path = require('path')
const { performance } = require('perf_hooks')

class RedisClusterTester {
  constructor() {
    this.cluster = null
    this.testResults = {
      connectionTest: null,
      performanceTest: null,
      failoverTest: null,
      dataConsistencyTest: null,
      loadTest: null,
      memoryTest: null
    }
    this.config = {
      nodes: [
        'redis-master-1:6379',
        'redis-master-2:6379', 
        'redis-master-3:6379'
      ],
      password: process.env.REDIS_PASSWORD || 'mukulah_redis_cluster_2025'
    }
  }

  async initialize() {
    console.log('🔧 Initializing Redis Cluster Connection...')
    
    this.cluster = new Redis.Cluster(this.config.nodes, {
      redisOptions: {
        password: this.config.password,
        maxRetriesPerRequest: 3,
        retryDelayOnFailover: 100,
        enableReadyCheck: true,
        lazyConnect: true
      },
      enableOfflineQueue: false,
      maxRedirections: 16,
      scaleReads: 'slave',
      slotsRefreshTimeout: 10000,
      slotsRefreshInterval: 5000
    })

    return new Promise((resolve, reject) => {
      this.cluster.on('ready', () => {
        console.log('✅ Redis Cluster Ready')
        resolve()
      })

      this.cluster.on('error', (error) => {
        console.error('❌ Redis Cluster Error:', error.message)
        reject(error)
      })

      setTimeout(() => {
        reject(new Error('Connection timeout after 30 seconds'))
      }, 30000)
    })
  }

  async testConnection() {
    console.log('\n🔍 Testing Cluster Connection...')
    
    try {
      const start = performance.now()
      
      // Test basic connectivity
      const pong = await this.cluster.ping()
      const pingTime = performance.now() - start
      
      // Get cluster info
      const clusterInfo = await this.cluster.cluster('info')
      const clusterNodes = await this.cluster.cluster('nodes')
      
      // Parse cluster state
      const clusterState = clusterInfo.split('\r\n').find(line => 
        line.startsWith('cluster_state:')
      )?.split(':')[1]
      
      const nodeCount = clusterNodes.split('\n').filter(line => 
        line.trim() && !line.includes('fail')
      ).length

      this.testResults.connectionTest = {
        success: pong === 'PONG',
        pingTime: Math.round(pingTime * 100) / 100,
        clusterState,
        activeNodes: nodeCount,
        timestamp: new Date().toISOString()
      }

      console.log(`✅ Connection Test: ${pong}`)
      console.log(`⚡ Ping Time: ${this.testResults.connectionTest.pingTime}ms`)
      console.log(`🏛️ Cluster State: ${clusterState}`)
      console.log(`🖥️ Active Nodes: ${nodeCount}`)
      
      return this.testResults.connectionTest
    } catch (error) {
      console.error('❌ Connection test failed:', error.message)
      this.testResults.connectionTest = {
        success: false,
        error: error.message,
        timestamp: new Date().toISOString()
      }
      return this.testResults.connectionTest
    }
  }

  async testPerformance() {
    console.log('\n⚡ Running Performance Benchmarks...')
    
    const operations = ['set', 'get', 'mset', 'mget', 'del']
    const results = {}
    
    try {
      // SET Operations
      console.log('  📝 Testing SET operations...')
      const setStart = performance.now()
      const setPromises = []
      
      for (let i = 0; i < 1000; i++) {
        setPromises.push(
          this.cluster.set(`perf:set:${i}`, `value_${i}`, 'EX', 300)
        )
      }
      
      await Promise.all(setPromises)
      const setTime = performance.now() - setStart
      results.set = {
        operations: 1000,
        totalTime: Math.round(setTime),
        opsPerSecond: Math.round(1000 / (setTime / 1000)),
        avgLatency: Math.round(setTime / 1000 * 100) / 100
      }

      // GET Operations
      console.log('  📖 Testing GET operations...')
      const getStart = performance.now()
      const getPromises = []
      
      for (let i = 0; i < 1000; i++) {
        getPromises.push(this.cluster.get(`perf:set:${i}`))
      }
      
      const getResults = await Promise.all(getPromises)
      const getTime = performance.now() - getStart
      const getSuccesses = getResults.filter(r => r !== null).length
      
      results.get = {
        operations: 1000,
        successes: getSuccesses,
        totalTime: Math.round(getTime),
        opsPerSecond: Math.round(1000 / (getTime / 1000)),
        avgLatency: Math.round(getTime / 1000 * 100) / 100
      }

      // MSET Operations
      console.log('  📝 Testing MSET operations...')
      const msetStart = performance.now()
      const msetBatches = []
      
      for (let batch = 0; batch < 10; batch++) {
        const batchData = []
        for (let i = 0; i < 100; i++) {
          const key = `perf:mset:${batch}:${i}`
          const value = `batch_value_${batch}_${i}`
          batchData.push(key, value)
        }
        msetBatches.push(this.cluster.mset(...batchData))
      }
      
      await Promise.all(msetBatches)
      const msetTime = performance.now() - msetStart
      results.mset = {
        operations: 1000,
        batches: 10,
        totalTime: Math.round(msetTime),
        opsPerSecond: Math.round(1000 / (msetTime / 1000)),
        avgLatency: Math.round(msetTime / 10 * 100) / 100
      }

      // MGET Operations
      console.log('  📖 Testing MGET operations...')
      const mgetStart = performance.now()
      const mgetBatches = []
      
      for (let batch = 0; batch < 10; batch++) {
        const keys = []
        for (let i = 0; i < 100; i++) {
          keys.push(`perf:mset:${batch}:${i}`)
        }
        mgetBatches.push(this.cluster.mget(...keys))
      }
      
      const mgetResults = await Promise.all(mgetBatches)
      const mgetTime = performance.now() - mgetStart
      const mgetSuccesses = mgetResults.flat().filter(r => r !== null).length
      
      results.mget = {
        operations: 1000,
        successes: mgetSuccesses,
        batches: 10,
        totalTime: Math.round(mgetTime),
        opsPerSecond: Math.round(1000 / (mgetTime / 1000)),
        avgLatency: Math.round(mgetTime / 10 * 100) / 100
      }

      // DELETE Operations
      console.log('  🗑️ Testing DELETE operations...')
      const delStart = performance.now()
      const delPromises = []
      
      // Delete SET test keys
      for (let i = 0; i < 1000; i++) {
        delPromises.push(this.cluster.del(`perf:set:${i}`))
      }
      
      // Delete MSET test keys
      for (let batch = 0; batch < 10; batch++) {
        for (let i = 0; i < 100; i++) {
          delPromises.push(this.cluster.del(`perf:mset:${batch}:${i}`))
        }
      }
      
      const delResults = await Promise.all(delPromises)
      const delTime = performance.now() - delStart
      const deletedCount = delResults.reduce((sum, result) => sum + result, 0)
      
      results.del = {
        operations: 2000,
        deleted: deletedCount,
        totalTime: Math.round(delTime),
        opsPerSecond: Math.round(2000 / (delTime / 1000)),
        avgLatency: Math.round(delTime / 2000 * 100) / 100
      }

      this.testResults.performanceTest = {
        success: true,
        results,
        summary: {
          totalOperations: 5000,
          totalTime: Math.round(setTime + getTime + msetTime + mgetTime + delTime),
          overallOpsPerSecond: Math.round(5000 / ((setTime + getTime + msetTime + mgetTime + delTime) / 1000))
        },
        timestamp: new Date().toISOString()
      }

      console.log('\n📊 Performance Test Results:')
      console.log(`   SET: ${results.set.opsPerSecond} ops/sec (${results.set.avgLatency}ms avg)`)
      console.log(`   GET: ${results.get.opsPerSecond} ops/sec (${results.get.avgLatency}ms avg, ${results.get.successes}/1000 hits)`)
      console.log(`   MSET: ${results.mset.opsPerSecond} ops/sec (${results.mset.avgLatency}ms avg per batch)`)
      console.log(`   MGET: ${results.mget.opsPerSecond} ops/sec (${results.mget.avgLatency}ms avg per batch, ${results.mget.successes}/1000 hits)`)
      console.log(`   DEL: ${results.del.opsPerSecond} ops/sec (${results.del.avgLatency}ms avg, ${results.del.deleted}/2000 deleted)`)
      console.log(`🎯 Overall: ${this.testResults.performanceTest.summary.overallOpsPerSecond} ops/sec`)
      
      return this.testResults.performanceTest
    } catch (error) {
      console.error('❌ Performance test failed:', error.message)
      this.testResults.performanceTest = {
        success: false,
        error: error.message,
        timestamp: new Date().toISOString()
      }
      return this.testResults.performanceTest
    }
  }

  async testDataConsistency() {
    console.log('\n🔍 Testing Data Consistency...')
    
    try {
      const testKey = 'consistency_test'
      const testValue = `test_value_${Date.now()}`
      
      // Write to cluster
      await this.cluster.set(testKey, testValue, 'EX', 300)
      
      // Wait for replication
      await new Promise(resolve => setTimeout(resolve, 100))
      
      // Read from all possible nodes
      const reads = []
      for (let i = 0; i < 10; i++) {
        reads.push(this.cluster.get(testKey))
      }
      
      const results = await Promise.all(reads)
      const consistentReads = results.filter(r => r === testValue).length
      const nullReads = results.filter(r => r === null).length
      const inconsistentReads = results.filter(r => r !== testValue && r !== null).length
      
      // Test with complex data
      const complexData = {
        id: 'test_123',
        data: { nested: { value: 'complex', array: [1, 2, 3] } },
        timestamp: Date.now()
      }
      
      await this.cluster.set('complex_test', JSON.stringify(complexData), 'EX', 300)
      await new Promise(resolve => setTimeout(resolve, 100))
      
      const complexResults = []
      for (let i = 0; i < 5; i++) {
        const result = await this.cluster.get('complex_test')
        complexResults.push(result ? JSON.parse(result) : null)
      }
      
      const complexConsistent = complexResults.filter(r => 
        r && r.id === complexData.id && r.timestamp === complexData.timestamp
      ).length

      // Cleanup
      await this.cluster.del(testKey)
      await this.cluster.del('complex_test')

      this.testResults.dataConsistencyTest = {
        success: true,
        simpleTest: {
          totalReads: 10,
          consistentReads,
          nullReads,
          inconsistentReads,
          consistencyRate: (consistentReads / 10) * 100
        },
        complexTest: {
          totalReads: 5,
          consistentReads: complexConsistent,
          consistencyRate: (complexConsistent / 5) * 100
        },
        timestamp: new Date().toISOString()
      }

      console.log(`✅ Simple Data Consistency: ${consistentReads}/10 reads consistent (${Math.round((consistentReads/10)*100)}%)`)
      console.log(`✅ Complex Data Consistency: ${complexConsistent}/5 reads consistent (${Math.round((complexConsistent/5)*100)}%)`)
      
      return this.testResults.dataConsistencyTest
    } catch (error) {
      console.error('❌ Data consistency test failed:', error.message)
      this.testResults.dataConsistencyTest = {
        success: false,
        error: error.message,
        timestamp: new Date().toISOString()
      }
      return this.testResults.dataConsistencyTest
    }
  }

  async testMemoryUsage() {
    console.log('\n💾 Testing Memory Usage...')
    
    try {
      // Get memory info from all nodes
      const nodes = this.cluster.nodes()
      const memoryInfo = []
      
      for (const node of nodes) {
        try {
          const info = await node.info('memory')
          const stats = this.parseRedisInfo(info)
          memoryInfo.push({
            host: `${node.options.host}:${node.options.port}`,
            role: node.options.role || 'unknown',
            usedMemory: stats.used_memory || 0,
            usedMemoryHuman: stats.used_memory_human || 'unknown',
            usedMemoryRss: stats.used_memory_rss || 0,
            usedMemoryPeak: stats.used_memory_peak || 0,
            memFragmentationRatio: stats.mem_fragmentation_ratio || 0
          })
        } catch (nodeError) {
          memoryInfo.push({
            host: `${node.options.host}:${node.options.port}`,
            error: nodeError.message
          })
        }
      }

      // Calculate totals
      const totalUsedMemory = memoryInfo
        .filter(info => !info.error)
        .reduce((sum, info) => sum + (info.usedMemory || 0), 0)
      
      const avgFragmentation = memoryInfo
        .filter(info => !info.error && info.memFragmentationRatio)
        .reduce((sum, info, _, arr) => sum + info.memFragmentationRatio / arr.length, 0)

      this.testResults.memoryTest = {
        success: true,
        nodeMemory: memoryInfo,
        summary: {
          totalUsedMemory,
          totalUsedMemoryMB: Math.round(totalUsedMemory / 1024 / 1024 * 100) / 100,
          avgFragmentationRatio: Math.round(avgFragmentation * 100) / 100,
          healthyNodes: memoryInfo.filter(info => !info.error).length,
          totalNodes: memoryInfo.length
        },
        timestamp: new Date().toISOString()
      }

      console.log(`💾 Total Cluster Memory: ${this.testResults.memoryTest.summary.totalUsedMemoryMB} MB`)
      console.log(`📊 Avg Fragmentation Ratio: ${this.testResults.memoryTest.summary.avgFragmentationRatio}`)
      console.log(`🖥️ Healthy Nodes: ${this.testResults.memoryTest.summary.healthyNodes}/${this.testResults.memoryTest.summary.totalNodes}`)
      
      return this.testResults.memoryTest
    } catch (error) {
      console.error('❌ Memory test failed:', error.message)
      this.testResults.memoryTest = {
        success: false,
        error: error.message,
        timestamp: new Date().toISOString()
      }
      return this.testResults.memoryTest
    }
  }

  parseRedisInfo(info) {
    const lines = info.split('\r\n')
    const result = {}
    
    for (const line of lines) {
      if (line.includes(':')) {
        const [key, value] = line.split(':')
        result[key] = isNaN(Number(value)) ? value : Number(value)
      }
    }
    
    return result
  }

  async runAllTests() {
    console.log('🚀 Starting Redis Cluster Test Suite...')
    console.log('=' .repeat(60))
    
    try {
      await this.initialize()
      
      await this.testConnection()
      await this.testPerformance()
      await this.testDataConsistency()
      await this.testMemoryUsage()
      
      // Generate test report
      const report = this.generateReport()
      
      console.log('\n📋 Test Suite Complete!')
      console.log('=' .repeat(60))
      
      return report
    } catch (error) {
      console.error('💥 Test suite failed:', error.message)
      return {
        success: false,
        error: error.message,
        results: this.testResults
      }
    } finally {
      if (this.cluster) {
        await this.cluster.quit()
      }
    }
  }

  generateReport() {
    const report = {
      testSuite: 'Redis Cluster Performance & Reliability Tests',
      executedAt: new Date().toISOString(),
      environment: {
        nodes: this.config.nodes,
        nodeJs: process.version,
        platform: process.platform
      },
      results: this.testResults,
      summary: {
        totalTests: Object.keys(this.testResults).length,
        passedTests: Object.values(this.testResults).filter(r => r && r.success).length,
        failedTests: Object.values(this.testResults).filter(r => r && !r.success).length
      }
    }

    // Calculate overall score
    const scores = []
    
    if (this.testResults.connectionTest?.success) scores.push(100)
    if (this.testResults.performanceTest?.success) {
      const avgOps = this.testResults.performanceTest.summary.overallOpsPerSecond
      scores.push(Math.min(100, (avgOps / 1000) * 100)) // 1000 ops/sec = 100%
    }
    if (this.testResults.dataConsistencyTest?.success) {
      const consistency = this.testResults.dataConsistencyTest.simpleTest.consistencyRate
      scores.push(consistency)
    }
    if (this.testResults.memoryTest?.success) {
      const fragmentation = this.testResults.memoryTest.summary.avgFragmentationRatio
      scores.push(Math.max(0, 100 - (fragmentation - 1) * 100)) // Lower fragmentation = higher score
    }

    report.overallScore = scores.length > 0 ? 
      Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length) : 0

    // Save report to file
    const reportPath = path.join(__dirname, `cluster-test-report-${Date.now()}.json`)
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2))
    
    console.log(`📊 Overall Score: ${report.overallScore}/100`)
    console.log(`💾 Report saved to: ${reportPath}`)
    
    return report
  }
}

// CLI interface
if (require.main === module) {
  const tester = new RedisClusterTester()
  
  tester.runAllTests()
    .then(report => {
      if (report.success !== false && report.overallScore >= 80) {
        console.log('🎉 Cluster tests passed! Ready for production.')
        process.exit(0)
      } else {
        console.log('⚠️ Cluster tests failed or performance below threshold.')
        process.exit(1)
      }
    })
    .catch(error => {
      console.error('💥 Test execution failed:', error)
      process.exit(1)
    })
}

module.exports = RedisClusterTester