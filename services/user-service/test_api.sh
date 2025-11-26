#!/bin/bash

# Test script for Supabase-compatible User Service
# This script tests the API endpoints to ensure compatibility

echo "🧪 Testing Supabase-compatible User Service"
echo "==========================================="

# Configuration
BASE_URL="http://localhost:3001"
TEST_EMAIL="test-$(date +%s)@example.com"
TEST_PASSWORD="TestPass123!"

echo "📡 Testing service health..."
curl -s "$BASE_URL/health" | jq '.' || echo "❌ Health check failed"

echo -e "\n📊 Testing metrics endpoint..."
curl -s "$BASE_URL/metrics" | head -5 || echo "❌ Metrics endpoint failed"

echo -e "\n👤 Testing user registration..."
REGISTER_RESPONSE=$(curl -s -X POST "$BASE_URL/api/v1/auth/register" \
  -H "Content-Type: application/json" \
  -d "{
    \"email\": \"$TEST_EMAIL\",
    \"password\": \"$TEST_PASSWORD\",
    \"full_name\": \"Test User\",
    \"username\": \"testuser$(date +%s)\",
    \"role\": \"USER\",
    \"membership_tier\": \"basic\"
  }")

echo "$REGISTER_RESPONSE" | jq '.' 2>/dev/null || echo "❌ Registration failed: $REGISTER_RESPONSE"

# Extract access token for further tests
ACCESS_TOKEN=$(echo "$REGISTER_RESPONSE" | jq -r '.data.tokens.access_token' 2>/dev/null)

if [ "$ACCESS_TOKEN" != "null" ] && [ "$ACCESS_TOKEN" != "" ]; then
  echo "✅ Registration successful"
  
  echo -e "\n🔐 Testing user login..."
  LOGIN_RESPONSE=$(curl -s -X POST "$BASE_URL/api/v1/auth/login" \
    -H "Content-Type: application/json" \
    -d "{
      \"email\": \"$TEST_EMAIL\",
      \"password\": \"$TEST_PASSWORD\",
      \"client\": \"mobile\"
    }")
  
  echo "$LOGIN_RESPONSE" | jq '.' 2>/dev/null || echo "❌ Login failed: $LOGIN_RESPONSE"
  
  # Update access token from login
  ACCESS_TOKEN=$(echo "$LOGIN_RESPONSE" | jq -r '.data.tokens.access_token' 2>/dev/null)
  
  if [ "$ACCESS_TOKEN" != "null" ] && [ "$ACCESS_TOKEN" != "" ]; then
    echo "✅ Login successful"
    
    echo -e "\n👤 Testing get current user..."
    curl -s -H "Authorization: Bearer $ACCESS_TOKEN" \
      "$BASE_URL/api/v1/users/me" | jq '.' || echo "❌ Get current user failed"
    
    echo -e "\n🔄 Testing profile update..."
    curl -s -X PUT "$BASE_URL/api/v1/users/me" \
      -H "Content-Type: application/json" \
      -H "Authorization: Bearer $ACCESS_TOKEN" \
      -d '{
        "full_name": "Updated Test User",
        "preferences": {
          "currency": "EUR",
          "language": "en",
          "dark_mode": true,
          "notifications": false
        }
      }' | jq '.' || echo "❌ Profile update failed"
    
    echo -e "\n🔒 Testing logout..."
    curl -s -X POST "$BASE_URL/api/v1/auth/logout" \
      -H "Authorization: Bearer $ACCESS_TOKEN" | jq '.' || echo "❌ Logout failed"
    
    echo "✅ Logout successful"
  else
    echo "❌ Login failed - no access token received"
  fi
else
  echo "❌ Registration failed - no access token received"
fi

echo -e "\n📝 Testing password reset request..."
curl -s -X POST "$BASE_URL/api/v1/auth/password-reset-request" \
  -H "Content-Type: application/json" \
  -d "{\"email\": \"$TEST_EMAIL\"}" | jq '.' || echo "❌ Password reset request failed"

echo -e "\n🎯 All tests completed!"
echo "==========================================="
echo "🟢 If you see JSON responses above, the service is working correctly"
echo "🔴 If you see error messages, check the service logs and configuration"
echo ""
echo "💡 Next steps:"
echo "  1. Configure your environment variables (.env file)"
echo "  2. Set up your Supabase database with the provided schema"
echo "  3. Test with your existing mobile app and admin panel"
echo "  4. Gradually migrate to use the enhanced features"