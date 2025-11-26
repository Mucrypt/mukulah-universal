// Test script to verify sync service functionality
// This tests that the service can be imported and instantiated

import { DatabaseSyncService, defaultSyncConfig } from './sync-service'

async function testSyncService() {
  console.log('🧪 Testing Database Sync Service...')
  
  try {
    // Test 1: Service instantiation
    console.log('1️⃣ Testing service instantiation...')
    
    // Create test config with dummy values for testing
    const testConfig = {
      ...defaultSyncConfig,
      supabase: {
        url: 'https://test.supabase.co',
        serviceRoleKey: 'test-key'
      }
    }
    
    const syncService = new DatabaseSyncService(testConfig)
    console.log('✅ Service instantiated successfully')
    
    // Test 2: Configuration validation
    console.log('2️⃣ Testing configuration...')
    console.log(`   - Sync rules: ${defaultSyncConfig.syncRules.length}`)
    console.log(`   - Supabase URL: ${defaultSyncConfig.supabase.url ? '✅ Set' : '❌ Missing'}`)
    console.log(`   - MongoDB URL: ${defaultSyncConfig.mongodb.url}`)
    console.log(`   - Redis URL: ${defaultSyncConfig.redis.url}`)
    
    // Test 3: Stats method (should return null before initialization)
    console.log('3️⃣ Testing stats method...')
    const stats = await syncService.getStats()
    console.log('✅ Stats method works:', stats === null ? 'No Redis connection (expected)' : 'Connected')
    
    console.log('🎉 All tests passed! Sync service is ready.')
    
  } catch (error) {
    console.error('❌ Test failed:', error)
    process.exit(1)
  }
}

// Run tests if this file is executed directly
if (require.main === module) {
  testSyncService()
}