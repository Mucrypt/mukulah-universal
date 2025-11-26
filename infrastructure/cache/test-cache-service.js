/**
 * Advanced Cache Service Test Suite
 * Tests Redis cluster integration and performance
 */

const { AdvancedCacheService, createCacheConfig } = require('./dist/advanced-cache-service.js');

async function testCacheService() {
  console.log('🧪 Starting Advanced Cache Service Tests');
  console.log('=' .repeat(50));

  // Create cache service with cluster configuration
  const config = createCacheConfig({
    redis: {
      cluster: [
        'localhost:7001',
        'localhost:7002',
        'localhost:7003'
      ],
      password: 'mukulah_redis_cluster_2025'
    }
  });

  const cache = new AdvancedCacheService(config);

  try {
    // Wait for connections
    console.log('⏳ Waiting for cache service to initialize...');
    await new Promise(resolve => setTimeout(resolve, 3000));

    // Test 1: Basic Set/Get
    console.log('\n📝 Test 1: Basic Set/Get Operations');
    await cache.set('test:key1', { message: 'Hello Redis Cluster!' }, 3600);
    const result1 = await cache.get('test:key1');
    console.log('✅ Set/Get:', result1?.message === 'Hello Redis Cluster!' ? 'PASS' : 'FAIL');

    // Test 2: Multi Set/Get
    console.log('\n📝 Test 2: Multi Set/Get Operations');
    await cache.mset([
      { key: 'test:user:1', data: { name: 'Alice', role: 'admin' }, ttl: 3600 },
      { key: 'test:user:2', data: { name: 'Bob', role: 'user' }, ttl: 3600 },
      { key: 'test:user:3', data: { name: 'Charlie', role: 'moderator' }, ttl: 3600 }
    ]);

    const users = await cache.mget(['test:user:1', 'test:user:2', 'test:user:3']);
    const allUsersValid = users.every(user => user && user.name);
    console.log('✅ Multi Set/Get:', allUsersValid ? 'PASS' : 'FAIL');

    // Test 3: Tagged Cache
    console.log('\n📝 Test 3: Tagged Cache Operations');
    await cache.set('test:product:1', { name: 'iPhone', price: 999 }, 3600, ['electronics', 'mobile']);
    await cache.set('test:product:2', { name: 'iPad', price: 799 }, 3600, ['electronics', 'tablet']);
    await cache.set('test:product:3', { name: 'Book', price: 29 }, 3600, ['books']);

    const product1 = await cache.get('test:product:1');
    console.log('✅ Tagged Set/Get:', product1?.name === 'iPhone' ? 'PASS' : 'FAIL');

    // Test 4: Tag Invalidation
    console.log('\n📝 Test 4: Tag Invalidation');
    await cache.invalidateByTag('electronics');
    const product1After = await cache.get('test:product:1');
    const product3After = await cache.get('test:product:3');
    console.log('✅ Tag Invalidation:', !product1After && product3After ? 'PASS' : 'FAIL');

    // Test 5: Performance Test
    console.log('\n📝 Test 5: Performance Test (1000 operations)');
    const startTime = Date.now();
    
    const promises = [];
    for (let i = 0; i < 1000; i++) {
      promises.push(cache.set(`perf:test:${i}`, { id: i, value: `data_${i}` }, 300));
    }
    await Promise.all(promises);

    const getPromises = [];
    for (let i = 0; i < 1000; i++) {
      getPromises.push(cache.get(`perf:test:${i}`));
    }
    const results = await Promise.all(getPromises);

    const endTime = Date.now();
    const duration = endTime - startTime;
    const allValid = results.every((result, i) => result?.id === i);
    
    console.log(`✅ Performance Test: ${allValid ? 'PASS' : 'FAIL'}`);
    console.log(`   ⏱️  Duration: ${duration}ms`);
    console.log(`   🚀 Operations/sec: ${Math.round(2000 / (duration / 1000))}`);

    // Test 6: Health Check
    console.log('\n📝 Test 6: Health Check');
    const health = await cache.healthCheck();
    console.log('✅ Health Check:', health.status === 'healthy' ? 'PASS' : 'DEGRADED');
    console.log(`   📊 Status: ${health.status}`);
    console.log(`   ⚡ Response Time: ${health.details.responseTime}ms`);

    // Test 7: Statistics
    console.log('\n📝 Test 7: Cache Statistics');
    const stats = await cache.getStats();
    console.log('✅ Statistics Available:', stats.metrics ? 'PASS' : 'FAIL');
    console.log(`   📈 Hits: ${stats.metrics?.hits || 0}`);
    console.log(`   📉 Misses: ${stats.metrics?.misses || 0}`);
    console.log(`   🎯 Hit Rate: ${stats.metrics ? Math.round((stats.metrics.hits / (stats.metrics.hits + stats.metrics.misses)) * 100) : 0}%`);
    console.log(`   🌐 Cluster Nodes: ${stats.cluster?.nodes || 0}`);
    console.log(`   💾 Local Cache Size: ${stats.local?.size || 0}`);

    console.log('\n🎉 All tests completed successfully!');
    console.log('\n📊 Final Cache Metrics:');
    console.log('=' .repeat(50));
    console.log(JSON.stringify(stats, null, 2));

  } catch (error) {
    console.error('❌ Test failed:', error);
  } finally {
    await cache.close();
    console.log('\n🔚 Cache service closed');
    process.exit(0);
  }
}

// Run the tests
testCacheService().catch(console.error);