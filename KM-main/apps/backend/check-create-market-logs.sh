#!/bin/bash
# 查看创建市场相关的详细日志

echo "========================================="
echo "查看创建市场 API 调用日志"
echo "========================================="
echo ""

echo "📜 1. 查找 'create_market' 相关日志"
echo "----------------------------------------"
pm2 logs kmarket-backend --lines 500 --nostream 2>/dev/null | grep -i "create.*market\|onchain\|failed.*send\|error.*market" | tail -50

echo ""
echo "📜 2. 查找最近的 ERROR 日志"
echo "----------------------------------------"
pm2 logs kmarket-backend --lines 500 --nostream 2>/dev/null | grep -i "ERROR\|WARN.*market\|failed.*tx" | tail -30

echo ""
echo "📜 3. 查找 admin_onchain 相关日志"
echo "----------------------------------------"
pm2 logs kmarket-backend --lines 500 --nostream 2>/dev/null | grep -i "admin.*onchain\|admin_onchain" | tail -20

echo ""
echo "📜 4. 查看最近 10 分钟的所有日志"
echo "----------------------------------------"
echo "提示: 现在请访问管理端尝试创建一个市场,"
echo "      然后按 Enter 查看实时日志..."
read -p "按 Enter 继续..."

echo ""
echo "实时日志 (Ctrl+C 停止):"
pm2 logs kmarket-backend --lines 50
