#!/bin/bash

# KMARKToken Mint 快速示例脚本
# 这个脚本展示了几种常见的 mint 使用场景

echo "============================================"
echo "KMARKToken Mint 示例脚本"
echo "============================================"
echo ""

# 配置颜色输出
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# 示例 1: 交互式 mint
example_interactive() {
    echo -e "${GREEN}示例 1: 交互式 mint (推荐)${NC}"
    echo "运行后会提示你输入接收地址和数量"
    echo ""
    echo "命令:"
    echo "  npm run mint:testnet"
    echo ""
    echo "或者:"
    echo "  npx hardhat run scripts/mint.js --network bscTestnet"
    echo ""
    echo "============================================"
    echo ""
}

# 示例 2: 通过环境变量 mint
example_env() {
    echo -e "${GREEN}示例 2: 通过环境变量 mint${NC}"
    echo "一行命令完成 mint 操作"
    echo ""
    echo "命令:"
    echo "  RECIPIENT=0x30aeDa79cB31ec7B01d5D1B9C44660A6DaeE8610 AMOUNT=1000 npm run mint:testnet"
    echo ""
    echo "说明:"
    echo "  - RECIPIENT: 接收地址"
    echo "  - AMOUNT: mint 数量 (不含精度,1000 表示 1000 KMARK)"
    echo ""
    echo "============================================"
    echo ""
}

# 示例 3: 批量 mint
example_batch() {
    echo -e "${GREEN}示例 3: 批量 mint${NC}"
    echo "一次性 mint 到多个地址"
    echo ""
    echo "步骤:"
    echo "  1. 编辑 scripts/mint.js 文件"
    echo "  2. 找到 BATCH_RECIPIENTS 数组"
    echo "  3. 添加你的地址和数量:"
    echo ""
    echo "     const BATCH_RECIPIENTS = ["
    echo "       { address: \"0x1111...\", amount: \"1000\" },"
    echo "       { address: \"0x2222...\", amount: \"2000\" },"
    echo "       { address: \"0x3333...\", amount: \"3000\" },"
    echo "     ];"
    echo ""
    echo "  4. 运行批量 mint:"
    echo "     npm run mint:batch:testnet"
    echo ""
    echo "============================================"
    echo ""
}

# 示例 4: 常见用例
example_usecases() {
    echo -e "${GREEN}示例 4: 常见用例${NC}"
    echo ""

    echo "A. 空投给早期用户 (1000 KMARK)"
    echo "   RECIPIENT=0x1111111111111111111111111111111111111111 AMOUNT=1000 npm run mint:testnet"
    echo ""

    echo "B. 奖励给社区贡献者 (5000 KMARK)"
    echo "   RECIPIENT=0x2222222222222222222222222222222222222222 AMOUNT=5000 npm run mint:testnet"
    echo ""

    echo "C. 团队预留 (100000 KMARK)"
    echo "   RECIPIENT=0x3333333333333333333333333333333333333333 AMOUNT=100000 npm run mint:testnet"
    echo ""

    echo "D. 流动性激励池 (1000000 KMARK)"
    echo "   RECIPIENT=0x4444444444444444444444444444444444444444 AMOUNT=1000000 npm run mint:testnet"
    echo ""

    echo "============================================"
    echo ""
}

# 重要提示
important_notes() {
    echo -e "${YELLOW}⚠️  重要提示${NC}"
    echo ""
    echo "1. 权限要求:"
    echo "   - 只有合约 owner 才能执行 mint"
    echo "   - 确保 .env 中配置的是 owner 账户私钥"
    echo ""
    echo "2. 供应限制:"
    echo "   - 最大供应: 10,000,000,000 KMARK (100亿)"
    echo "   - 当前供应: 可通过脚本查看"
    echo "   - mint 后不能超过最大供应"
    echo ""
    echo "3. 网络选择:"
    echo "   - 测试网: mint:testnet"
    echo "   - 主网: mint:mainnet (⚠️ 谨慎使用)"
    echo ""
    echo "4. Gas 费用:"
    echo "   - 确保账户有足够的 BNB 支付 Gas"
    echo "   - 单次 mint 约消耗 ~50,000 Gas"
    echo ""
    echo "5. 安全建议:"
    echo "   - 先在测试网测试"
    echo "   - 确认地址和数量无误"
    echo "   - 不要泄露私钥"
    echo ""
    echo "============================================"
    echo ""
}

# 显示当前合约信息
show_contract_info() {
    echo -e "${GREEN}当前合约信息${NC}"
    echo ""
    echo "从最新的部署文件读取..."
    echo ""

    # 查找最新的部署文件
    LATEST_DEPLOYMENT=$(ls -t deployments/*.json 2>/dev/null | head -1)

    if [ -z "$LATEST_DEPLOYMENT" ]; then
        echo -e "${RED}未找到部署文件${NC}"
        echo "请先部署合约"
        return
    fi

    echo "部署文件: $(basename $LATEST_DEPLOYMENT)"
    echo ""

    # 使用 node 读取 JSON 文件
    node -e "
        const fs = require('fs');
        const data = JSON.parse(fs.readFileSync('$LATEST_DEPLOYMENT', 'utf-8'));
        console.log('网络:', data.network);
        console.log('Chain ID:', data.chainId);
        console.log('合约地址:', data.contracts.KMARKToken.address);
        console.log('部署者:', data.deployer);
        console.log('代币符号:', data.contracts.KMARKToken.symbol);
        console.log('初始供应:', data.contracts.KMARKToken.initialSupply, 'KMARK');
        console.log('最大供应:', data.contracts.KMARKToken.maxSupply, 'KMARK');
    " 2>/dev/null

    echo ""
    echo "============================================"
    echo ""
}

# 主菜单
main_menu() {
    echo -e "${YELLOW}请选择操作:${NC}"
    echo ""
    echo "1. 查看合约信息"
    echo "2. 交互式 mint 示例"
    echo "3. 环境变量 mint 示例"
    echo "4. 批量 mint 示例"
    echo "5. 常见用例示例"
    echo "6. 查看重要提示"
    echo "7. 退出"
    echo ""
    read -p "请输入选项 (1-7): " choice

    case $choice in
        1)
            show_contract_info
            ;;
        2)
            example_interactive
            ;;
        3)
            example_env
            ;;
        4)
            example_batch
            ;;
        5)
            example_usecases
            ;;
        6)
            important_notes
            ;;
        7)
            echo "退出"
            exit 0
            ;;
        *)
            echo -e "${RED}无效选项${NC}"
            ;;
    esac

    # 继续显示菜单
    echo ""
    read -p "按 Enter 继续..."
    clear
    main_menu
}

# 启动
clear
show_contract_info
important_notes
main_menu
