#!/bin/bash

################################################################################
# KMarket 数据库手动迁移脚本
# 用途：绕过 sqlx 工具，直接执行 SQL 迁移文件
# 使用：chmod +x manual-migrate.sh && ./manual-migrate.sh
################################################################################

set -e

# 颜色输出
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

log_info() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

log_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# 加载环境变量
if [ -f .env ]; then
    set -a
    source .env
    set +a
    log_success "已加载环境变量"
else
    log_error "未找到 .env 文件"
    exit 1
fi

if [ -z "$DATABASE_URL" ]; then
    log_error "DATABASE_URL 未设置"
    exit 1
fi

log_info "数据库连接: $DATABASE_URL"

# 进入迁移目录
cd migrations || exit 1

log_info "开始执行数据库迁移..."
echo "================================"

# 按顺序执行迁移文件
for file in $(ls -1 *.sql | sort); do
    log_info "执行: $file"

    if psql "$DATABASE_URL" -f "$file" -q; then
        log_success "✓ $file 执行成功"
    else
        log_error "✗ $file 执行失败"
        echo ""
        log_info "是否继续执行剩余迁移? (y/n)"
        read -r answer
        if [ "$answer" != "y" ]; then
            exit 1
        fi
    fi
done

echo "================================"
log_success "数据库迁移完成！"

# 验证表结构
log_info "验证数据库表..."
psql "$DATABASE_URL" -c "\dt" | head -20

log_success "迁移验证完成"
