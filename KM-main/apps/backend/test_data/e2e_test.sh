#!/bin/bash
# BSC测试链端到端测试脚本

API="http://localhost:8080/api/v1"

echo "=== Step 0: Login ==="
LOGIN_RESP=$(curl -s -X POST "$API/admin/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@kmarket.local","password":"admin123"}')
echo "$LOGIN_RESP"
TOKEN=$(echo $LOGIN_RESP | grep -o '"token":"[^"]*' | cut -d'"' -f4)
echo "Token: $TOKEN"

echo ""
echo "=== Step 1: Create Market ==="
MARKET_RESP=$(curl -s -X POST "$API/admin/markets" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "market_id": 9001,
    "title": "NBA: Lakers vs Celtics Test",
    "description": "End-to-end test market",
    "option_a": "Lakers Win",
    "option_b": "Celtics Win",
    "start_time": "2026-01-08T21:00:00Z",
    "end_time": "2026-01-09T00:00:00Z",
    "status": "pending",
    "odds_home_bps": 185,
    "odds_away_bps": 195,
    "home_name": "Lakers",
    "away_name": "Celtics"
  }')
echo "$MARKET_RESP"
MARKET_ID=$(echo $MARKET_RESP | grep -o '"id":[0-9]*' | head -1 | cut -d':' -f2)
echo "Created Market ID: $MARKET_ID"

echo ""
echo "=== Step 2: Activate Market (DB only) ==="
curl -s -X PUT "$API/admin/markets/$MARKET_ID" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"status": "active"}'

echo ""
echo "=== Step 3: Check Market Status ==="
curl -s "$API/admin/markets?limit=5" \
  -H "Authorization: Bearer $TOKEN"

echo ""
echo "=== Done ==="
