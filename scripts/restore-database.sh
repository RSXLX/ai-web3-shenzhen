#!/bin/bash

# KMarket Database Restore Script
# 用途: 在服务器上创建数据库并导入备份

set -e  # 错误时退出

# 颜色输出
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# 配置变量 (根据实际情况修改)
DB_NAME="kmarket"
DB_USER="kmarket"
DB_PASSWORD="your_password_here"  # 修改为实际密码
DB_HOST="localhost"
DB_PORT="5432"
BACKUP_FILE="../server-config/kmarket.backup"

# 函数: 打印信息
print_info() {
    echo -e "${GREEN}[INFO]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARN]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# 检查 PostgreSQL 是否运行
check_postgres() {
    print_info "检查 PostgreSQL 服务状态..."
    if ! pg_isready -h "$DB_HOST" -p "$DB_PORT" > /dev/null 2>&1; then
        print_error "PostgreSQL 服务未运行或无法连接"
        print_info "请先启动 PostgreSQL 服务:"
        echo "  - Linux: sudo systemctl start postgresql"
        echo "  - macOS: brew services start postgresql"
        echo "  - Docker: docker-compose up -d postgres"
        exit 1
    fi
    print_info "PostgreSQL 服务运行正常"
}

# 检查备份文件
check_backup_file() {
    print_info "检查备份文件..."
    if [ ! -f "$BACKUP_FILE" ]; then
        print_error "备份文件不存在: $BACKUP_FILE"
        exit 1
    fi
    print_info "备份文件: $BACKUP_FILE ($(du -h "$BACKUP_FILE" | cut -f1))"
}

# 删除旧数据库 (可选)
drop_database() {
    print_warning "检查是否存在旧数据库..."

    export PGPASSWORD="$DB_PASSWORD"
    if psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -lqt | cut -d \| -f 1 | grep -qw "$DB_NAME"; then
        read -p "数据库 '$DB_NAME' 已存在,是否删除? (y/N): " -n 1 -r
        echo
        if [[ $REPLY =~ ^[Yy]$ ]]; then
            print_info "删除数据库 $DB_NAME..."
            dropdb -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" "$DB_NAME"
            print_info "数据库已删除"
        else
            print_error "操作已取消 (数据库已存在)"
            exit 1
        fi
    fi
}

# 创建数据库
create_database() {
    print_info "创建数据库 $DB_NAME..."
    export PGPASSWORD="$DB_PASSWORD"
    createdb -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" "$DB_NAME"
    print_info "数据库创建成功"
}

# 导入备份
restore_backup() {
    print_info "开始导入备份..."
    export PGPASSWORD="$DB_PASSWORD"

    # 使用 pg_restore 导入自定义格式备份
    pg_restore -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -v "$BACKUP_FILE"

    if [ $? -eq 0 ]; then
        print_info "备份导入成功!"
    else
        print_error "备份导入失败"
        exit 1
    fi
}

# 验证导入
verify_restore() {
    print_info "验证数据库导入..."
    export PGPASSWORD="$DB_PASSWORD"

    # 检查表数量
    TABLE_COUNT=$(psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -t -c "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public';")
    print_info "导入的表数量: $TABLE_COUNT"

    # 列出所有表
    print_info "数据库表列表:"
    psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -c "\dt"
}

# 主流程
main() {
    echo "========================================"
    echo "  KMarket 数据库恢复工具"
    echo "========================================"
    echo ""

    check_postgres
    check_backup_file
    drop_database
    create_database
    restore_backup
    verify_restore

    echo ""
    print_info "✅ 数据库恢复完成!"
    echo ""
    print_info "下一步操作:"
    echo "  1. 更新 .env 文件中的数据库连接信息"
    echo "  2. 运行后端服务测试连接"
    echo ""
}

# 运行主程序
main
