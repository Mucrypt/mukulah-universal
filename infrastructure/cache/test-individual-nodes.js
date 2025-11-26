/**
 * Simple Redis Node Connection Test
 * Tests individual node connections before cluster
 */

const Redis = require('ioredis');

async function testIndividualNodes() {
  console.log('🔧 Testing Individual Redis Node Connections');
  console.log('=' .repeat(50));

  const nodes = [
    { name: 'Master-1', port: 7001 },
    { name: 'Master-2', port: 7002 },
    { name: 'Master-3', port: 7003 },
    { name: 'Slave-1', port: 7004 },
    { name: 'Slave-2', port: 7005 },
    { name: 'Slave-3', port: 7006 }
  ];

  for (const node of nodes) {
    try {
      console.log(`\n📡 Testing ${node.name} (port ${node.port})...`);
      
      const redis = new Redis({
        host: '127.0.0.1',
        port: node.port,
        password: 'mukulah_redis_cluster_2025',
        connectTimeout: 5000,
        lazyConnect: true
      });

      await redis.connect();
      const pong = await redis.ping();
      
      // Test basic operations
      await redis.set(`test:${node.name.toLowerCase()}`, `Hello from ${node.name}!`);
      const result = await redis.get(`test:${node.name.toLowerCase()}`);
      
      console.log(`  ✅ ${node.name}: Connection successful (${pong})`);
      console.log(`  📝 Set/Get test: ${result === `Hello from ${node.name}!` ? 'PASS' : 'FAIL'}`);
      
      await redis.quit();
    } catch (error) {
      console.log(`  ❌ ${node.name}: Connection failed - ${error.message}`);
    }
  }

  console.log('\n🎯 Now testing cluster connection with CLUSTER SLOTS...');
  
  try {
    const redis = new Redis({
      host: '127.0.0.1',
      port: 7001,
      password: 'mukulah_redis_cluster_2025'
    });

    const slots = await redis.call('CLUSTER', 'SLOTS');
    console.log('✅ Cluster slots retrieved successfully');
    console.log('📊 Slot distribution:');
    
    slots.forEach((slot, index) => {
      const [start, end, master] = slot;
      console.log(`  Slot ${start}-${end}: ${master[0]}:${master[1]}`);
    });

    await redis.quit();
  } catch (error) {
    console.log(`❌ Cluster slots test failed: ${error.message}`);
  }

  console.log('\n🏁 Individual node tests completed!');
}

// Run the test
testIndividualNodes().catch(console.error);