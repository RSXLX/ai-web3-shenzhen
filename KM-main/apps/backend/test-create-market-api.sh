#!/bin/bash
# 测试创建市场 API

echo "========================================="
echo "测试创建市场 API"
echo "========================================="
echo ""

# 配置
API_BASE="https://a.kmarket.xyz/api/v1"
ADMIN_JWT="YOUR_ADMIN_JWT_TOKEN_HERE"  # 需要替换为实际的管理员 JWT

# 准备测试数据
CURRENT_TIME=$(date +%s)
START_TIME=$((CURRENT_TIME + 3600))    # 1小时后开始
END_TIME=$((CURRENT_TIME + 86400))     # 24小时后结束

echo "📝 测试参数:"
echo "  标题: Test Market $(date +%H:%M:%S)"
echo "  开始时间: $START_TIME ($(date -d @$START_TIME '+%Y-%m-%d %H:%M:%S' 2>/dev/null || date -r $START_TIME '+%Y-%m-%d %H:%M:%S'))"
echo "  结束时间: $END_TIME ($(date -d @$END_TIME '+%Y-%m-%d %H:%M:%S' 2>/dev/null || date -r $END_TIME '+%Y-%m-%d %H:%M:%S'))"
echo ""

# 如果没有提供 JWT,尝试从环境变量获取
if [ "$ADMIN_JWT" == "YOUR_ADMIN_JWT_TOKEN_HERE" ]; then
  echo "⚠️  请提供管理员 JWT Token"
  echo "   方式1: export ADMIN_JWT='your_token_here'"
  echo "   方式2: 编辑此脚本,修改 ADMIN_JWT 变量"
  echo ""
  read -p "请输入管理员 JWT Token: " ADMIN_JWT
  if [ -z "$ADMIN_JWT" ]; then
    echo "❌ 未提供 JWT Token, 无法继续"
    exit 1
  fi
fi

echo "🚀 发送请求到: $API_BASE/admin/onchain/markets/create"
echo ""

# 发送请求并保存响应
RESPONSE=$(curl -v -X POST "$API_BASE/admin/onchain/markets/create" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $ADMIN_JWT" \
  -d "{
    \"title\": \"Test Market $(date +%H:%M:%S)\",
    \"description\": \"测试市场创建 - 后端签名\",
    \"option_a\": \"选项A\",
    \"option_b\": \"选项B\",
    \"start_time\": $START_TIME,
    \"end_time\": $END_TIME
  }" 2>&1)

echo ""
echo "========================================="
echo "响应结果:"
echo "========================================="
echo "$RESPONSE" | grep -A 100 "^< HTTP"

echo ""
echo "========================================="
echo "响应 Body:"
echo "========================================="
echo "$RESPONSE" | sed -n '/^{/,/^}/p' | jq '.' 2>/dev/null || echo "$RESPONSE" | sed -n '/^{/,/^}/p'

echo ""
echo "========================================="
echo "后端日志 (最近 20 行):"
echo "========================================="
pm2 logs kmarket-backend --lines 20 --nostream 2>/dev/null || journalctl -u kmarket-backend -n 20 --no-pager

echo ""
echo "完成!"
