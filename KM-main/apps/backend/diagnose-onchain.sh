#!/bin/bash
# 诊断链上交易问题脚本

echo "========================================="
echo "KMarket 链上交易诊断工具"
echo "========================================="
echo ""

# 1. 检查环境变量
echo "📋 1. 环境变量检查"
echo "----------------------------------------"
source .env 2>/dev/null || echo "⚠️  未找到 .env 文件"
echo "ONCHAIN_ETH_ENABLED: $ONCHAIN_ETH_ENABLED"
echo "RPC_URL: ${RPC_URL:0:50}..."
echo "CHAIN_ID: $CHAIN_ID"
echo "CONTRACT_ADDRESS: $CONTRACT_ADDRESS"
echo "ADMIN_PRIVATE_KEY: ${ADMIN_PRIVATE_KEY:0:10}...${ADMIN_PRIVATE_KEY: -4}"
echo "MAX_GAS_PRICE: $MAX_GAS_PRICE ($(echo "scale=2; $MAX_GAS_PRICE / 1000000000" | bc) Gwei)"
echo "GAS_LIMIT: $GAS_LIMIT"
echo ""

# 2. 测试 RPC 连接
echo "🌐 2. RPC 连接测试"
echo "----------------------------------------"
CHAIN_ID_HEX=$(curl -s -X POST $RPC_URL \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"eth_chainId","params":[],"id":1}' | jq -r '.result')
CHAIN_ID_DEC=$((16#${CHAIN_ID_HEX#0x}))
echo "RPC 返回 Chain ID: $CHAIN_ID_DEC (hex: $CHAIN_ID_HEX)"
if [ "$CHAIN_ID_DEC" == "$CHAIN_ID" ]; then
  echo "✅ Chain ID 匹配"
else
  echo "❌ Chain ID 不匹配! 预期: $CHAIN_ID, 实际: $CHAIN_ID_DEC"
fi
echo ""

# 3. 从私钥计算地址
echo "🔑 3. 管理员账户信息"
echo "----------------------------------------"
# 使用 Node.js 计算地址 (需要 ethers 库)
ADMIN_ADDRESS=$(node -e "
const { ethers } = require('ethers');
const wallet = new ethers.Wallet('$ADMIN_PRIVATE_KEY');
console.log(wallet.address);
" 2>/dev/null)

if [ -z "$ADMIN_ADDRESS" ]; then
  echo "⚠️  无法计算地址 (需要安装 npm install ethers)"
  echo "请手动查询私钥对应的地址"
else
  echo "管理员地址: $ADMIN_ADDRESS"

  # 4. 查询账户余额
  echo ""
  echo "💰 4. 账户余额查询"
  echo "----------------------------------------"
  BALANCE_HEX=$(curl -s -X POST $RPC_URL \
    -H "Content-Type: application/json" \
    -d "{\"jsonrpc\":\"2.0\",\"method\":\"eth_getBalance\",\"params\":[\"$ADMIN_ADDRESS\",\"latest\"],\"id\":1}" | jq -r '.result')

  if [ "$BALANCE_HEX" != "null" ] && [ -n "$BALANCE_HEX" ]; then
    # 转换为十进制
    BALANCE_WEI=$((16#${BALANCE_HEX#0x}))
    BALANCE_BNB=$(echo "scale=8; $BALANCE_WEI / 1000000000000000000" | bc)
    echo "BNB 余额: $BALANCE_BNB BNB ($BALANCE_WEI wei)"

    if (( $(echo "$BALANCE_BNB < 0.01" | bc -l) )); then
      echo "❌ 余额不足! 需要至少 0.01 BNB 用于 Gas"
      echo "   请从水龙头充值: https://testnet.bnbchain.org/faucet-smart"
    else
      echo "✅ 余额充足"
    fi
  else
    echo "❌ 无法查询余额"
  fi

  # 5. 查询交易 nonce
  echo ""
  echo "📊 5. 交易 Nonce"
  echo "----------------------------------------"
  NONCE_HEX=$(curl -s -X POST $RPC_URL \
    -H "Content-Type: application/json" \
    -d "{\"jsonrpc\":\"2.0\",\"method\":\"eth_getTransactionCount\",\"params\":[\"$ADMIN_ADDRESS\",\"latest\"],\"id\":1}" | jq -r '.result')
  NONCE_DEC=$((16#${NONCE_HEX#0x}))
  echo "当前 Nonce: $NONCE_DEC"
fi

# 6. 测试合约调用 (估算 Gas)
echo ""
echo "⚙️  6. 合约交互测试"
echo "----------------------------------------"
echo "合约地址: $CONTRACT_ADDRESS"

# 测试合约是否存在
CODE=$(curl -s -X POST $RPC_URL \
  -H "Content-Type: application/json" \
  -d "{\"jsonrpc\":\"2.0\",\"method\":\"eth_getCode\",\"params\":[\"$CONTRACT_ADDRESS\",\"latest\"],\"id\":1}" | jq -r '.result')

if [ "$CODE" == "0x" ] || [ -z "$CODE" ]; then
  echo "❌ 合约不存在或地址错误!"
  echo "   请检查 CONTRACT_ADDRESS 是否正确部署在 BSC Testnet"
else
  CODE_LENGTH=${#CODE}
  echo "✅ 合约存在 (代码长度: $CODE_LENGTH bytes)"
fi

# 7. 查看后端日志
echo ""
echo "📜 7. 后端日志 (最近错误)"
echo "----------------------------------------"
if command -v pm2 &> /dev/null; then
  pm2 logs kmarket-backend --lines 50 --nostream 2>/dev/null | grep -i -A 3 "error\|failed\|panic" | tail -20
else
  echo "⚠️  PM2 未安装,无法查看日志"
  echo "请手动查看日志: journalctl -u kmarket-backend -n 50"
fi

# 8. Gas Price 检查
echo ""
echo "⛽ 8. Gas Price 分析"
echo "----------------------------------------"
CURRENT_GAS_HEX=$(curl -s -X POST $RPC_URL \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"eth_gasPrice","params":[],"id":1}' | jq -r '.result')
CURRENT_GAS_DEC=$((16#${CURRENT_GAS_HEX#0x}))
CURRENT_GAS_GWEI=$(echo "scale=2; $CURRENT_GAS_DEC / 1000000000" | bc)
MAX_GAS_GWEI=$(echo "scale=2; $MAX_GAS_PRICE / 1000000000" | bc)

echo "当前网络 Gas Price: $CURRENT_GAS_GWEI Gwei"
echo "配置的 MAX_GAS_PRICE: $MAX_GAS_GWEI Gwei"

if (( $(echo "$CURRENT_GAS_DEC > $MAX_GAS_PRICE" | bc -l) )); then
  echo "⚠️  当前 Gas Price 超过配置上限!"
  echo "   建议调整 MAX_GAS_PRICE 为: $((CURRENT_GAS_DEC * 2))"
else
  echo "✅ Gas Price 配置正常"
fi

echo ""
echo "========================================="
echo "诊断完成!"
echo "========================================="
echo ""
echo "💡 常见问题解决方案:"
echo "1. 余额不足 → 访问水龙头: https://testnet.bnbchain.org/faucet-smart"
echo "2. 合约不存在 → 检查 CONTRACT_ADDRESS 是否正确"
echo "3. Gas Price 过高 → 增加 MAX_GAS_PRICE 值"
echo "4. RPC 限流 → 更换 RPC 或等待后重试"
echo ""
