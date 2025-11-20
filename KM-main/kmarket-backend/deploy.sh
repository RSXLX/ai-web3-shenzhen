#!/bin/bash

################################################################################
# KMarket 后端部署脚本 (Rust Actix-web)
# 用途：自动化 Rust 应用在 Linux 服务器上的部署
# 使用：chmod +x deploy.sh && ./deploy.sh [production|development]
################################################################################

set -e  # 遇到错误立即退出

# 颜色输出
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# 配置变量
APP_NAME="kmarket-backend"
APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RUST_VERSION="1.70"
ENVIRONMENT="${1:-production}"  # 默认生产环境
SERVICE_NAME="kmarket-backend"

# 日志函数
log_info() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

log_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

log_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# 检查运行环境
check_environment() {
    log_info "检查运行环境..."

    # 检查 Rust
    if ! command -v cargo &> /dev/null; then
        log_error "未安装 Rust，正在安装..."
        curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
        source $HOME/.cargo/env
    fi

    local rust_ver=$(rustc --version | awk '{print $2}')
    log_success "Rust 版本: $rust_ver"

    # 检查 PostgreSQL 客户端
    if ! command -v psql &> /dev/null; then
        log_warning "未安装 PostgreSQL 客户端"
        log_info "建议安装: sudo apt install postgresql-client"
    fi

    # 检查 sqlx-cli
    if ! command -v sqlx &> /dev/null; then
        log_warning "未安装 sqlx-cli，正在安装..."
        cargo install sqlx-cli --no-default-features --features postgres
    fi
}

# 检查环境变量文件
check_env_file() {
    log_info "检查环境变量配置..."

    if [ "$ENVIRONMENT" = "production" ]; then
        ENV_FILE="$APP_DIR/.env.production"
    else
        ENV_FILE="$APP_DIR/.env"
    fi

    if [ ! -f "$ENV_FILE" ]; then
        log_warning "环境变量文件不存在: $ENV_FILE"
        log_info "从 .env.example 创建..."

        if [ -f "$APP_DIR/.env.example" ]; then
            cp "$APP_DIR/.env.example" "$ENV_FILE"
            log_warning "请编辑 $ENV_FILE 配置正确的环境变量"
            log_info "按 Enter 继续，或 Ctrl+C 取消..."
            read
        else
            log_error "未找到 .env.example 文件"
            exit 1
        fi
    fi

    log_success "环境变量文件: $ENV_FILE"

    # 加载环境变量
    set -a
    source "$ENV_FILE"
    set +a
}

# 检查数据库连接
check_database() {
    log_info "检查数据库连接..."

    if [ -z "$DATABASE_URL" ]; then
        log_error "DATABASE_URL 环境变量未设置"
        exit 1
    fi

    # 尝试连接数据库
    if psql "$DATABASE_URL" -c "SELECT 1" > /dev/null 2>&1; then
        log_success "数据库连接成功"
    else
        log_error "数据库连接失败"
        log_info "请检查 DATABASE_URL 配置和 PostgreSQL 服务状态"
        exit 1
    fi
}

# 运行数据库迁移
run_migrations() {
    log_info "运行数据库迁移..."
    cd "$APP_DIR"

    if [ -d "migrations" ]; then
        sqlx migrate run
        log_success "数据库迁移完成"
    else
        log_warning "未找到 migrations 目录，跳过迁移"
    fi
}

# 备份当前二进制文件（如果存在）
backup_binary() {
    BINARY_PATH="$APP_DIR/target/release/$APP_NAME"

    if [ -f "$BINARY_PATH" ]; then
        log_info "备份当前二进制文件..."
        BACKUP_PATH="$BINARY_PATH.backup.$(date +%Y%m%d_%H%M%S)"
        cp "$BINARY_PATH" "$BACKUP_PATH"
        log_success "备份到: $BACKUP_PATH"
    fi
}

# 构建应用
build_app() {
    log_info "构建 Rust 应用 ($ENVIRONMENT)..."
    cd "$APP_DIR"

    # 清理旧构建（可选）
    # cargo clean

    if [ "$ENVIRONMENT" = "production" ]; then
        # 生产环境：Release 构建
        log_info "执行 Release 构建（优化级别高，耗时较长）..."
        cargo build --release
    else
        # 开发环境：Debug 构建
        log_info "执行 Debug 构建..."
        cargo build
    fi

    if [ $? -eq 0 ]; then
        log_success "构建完成"
    else
        log_error "构建失败"

        # 恢复备份（如果存在）
        if [ -f "$BACKUP_PATH" ]; then
            log_info "恢复备份..."
            cp "$BACKUP_PATH" "$BINARY_PATH"
        fi
        exit 1
    fi
}

# 检查构建结果
check_build() {
    log_info "检查构建输出..."

    if [ "$ENVIRONMENT" = "production" ]; then
        BINARY_PATH="$APP_DIR/target/release/$APP_NAME"
    else
        BINARY_PATH="$APP_DIR/target/debug/$APP_NAME"
    fi

    if [ ! -f "$BINARY_PATH" ]; then
        log_error "二进制文件不存在: $BINARY_PATH"
        exit 1
    fi

    log_success "二进制文件: $BINARY_PATH"

    # 显示二进制文件大小
    BINARY_SIZE=$(du -sh "$BINARY_PATH" | cut -f1)
    log_info "二进制文件大小: $BINARY_SIZE"

    # 设置执行权限
    chmod +x "$BINARY_PATH"
}

# 停止现有服务
stop_service() {
    log_info "停止现有服务..."

    # 尝试通过 systemd 停止
    if systemctl is-active --quiet "$SERVICE_NAME" 2>/dev/null; then
        sudo systemctl stop "$SERVICE_NAME"
        log_success "Systemd 服务已停止"
    else
        # 通过进程名停止
        if pgrep -x "$APP_NAME" > /dev/null; then
            log_info "通过进程名停止应用..."
            pkill -9 "$APP_NAME"
            sleep 2
        fi
    fi
}

# 启动服务
start_service() {
    log_info "启动服务..."

    # 优先使用 systemd 服务
    if [ -f "/etc/systemd/system/$SERVICE_NAME.service" ]; then
        log_info "使用 Systemd 启动服务..."
        sudo systemctl daemon-reload
        sudo systemctl start "$SERVICE_NAME"
        sudo systemctl enable "$SERVICE_NAME"

        sleep 3

        if systemctl is-active --quiet "$SERVICE_NAME"; then
            log_success "Systemd 服务启动成功"
        else
            log_error "Systemd 服务启动失败"
            sudo journalctl -u "$SERVICE_NAME" -n 50 --no-pager
            exit 1
        fi
    else
        log_warning "未找到 Systemd 服务配置，手动启动..."

        # 手动启动（后台运行）
        if [ "$ENVIRONMENT" = "production" ]; then
            BINARY_PATH="$APP_DIR/target/release/$APP_NAME"
        else
            BINARY_PATH="$APP_DIR/target/debug/$APP_NAME"
        fi

        # 加载环境变量
        set -a
        source "$ENV_FILE"
        set +a

        # 后台启动
        nohup "$BINARY_PATH" > "$APP_DIR/logs/output.log" 2>&1 &

        log_success "应用已后台启动"
        log_info "日志文件: $APP_DIR/logs/output.log"
    fi
}

# 健康检查
health_check() {
    log_info "执行健康检查..."

    # 从环境变量获取服务器地址
    SERVER_ADDR=${SERVER_ADDR:-"0.0.0.0:8080"}
    # 提取端口
    PORT=$(echo "$SERVER_ADDR" | cut -d':' -f2)

    sleep 5  # 等待应用启动

    # 检查端口是否监听
    if netstat -tuln | grep -q ":$PORT "; then
        log_success "端口 $PORT 正在监听"
    else
        log_error "端口 $PORT 未监听"
        exit 1
    fi

    # HTTP 健康检查（如果有健康检查端点）
    if curl -f "http://localhost:$PORT/api/v1/markets" > /dev/null 2>&1; then
        log_success "HTTP 健康检查通过"
    else
        log_warning "HTTP 健康检查失败（可能是正常的，如果端点需要认证）"
    fi
}

# 显示应用状态
show_status() {
    log_info "应用状态："

    if systemctl is-active --quiet "$SERVICE_NAME" 2>/dev/null; then
        sudo systemctl status "$SERVICE_NAME" --no-pager
    else
        ps aux | grep "$APP_NAME" | grep -v grep
    fi

    log_info "应用访问地址："
    SERVER_ADDR=${SERVER_ADDR:-"0.0.0.0:8080"}
    PORT=$(echo "$SERVER_ADDR" | cut -d':' -f2)
    echo -e "${GREEN}  http://localhost:$PORT${NC}"
    echo -e "${GREEN}  http://$(hostname -I | awk '{print $1}'):$PORT${NC}"
}

# 清理旧备份（保留最近 3 个）
cleanup_backups() {
    log_info "清理旧备份..."
    cd "$APP_DIR/target/release" 2>/dev/null || return

    BACKUP_COUNT=$(ls -1 $APP_NAME.backup.* 2>/dev/null | wc -l)
    if [ "$BACKUP_COUNT" -gt 3 ]; then
        ls -t $APP_NAME.backup.* | tail -n +4 | xargs rm -f
        log_success "已清理旧备份（保留最近 3 个）"
    fi
}

# 创建日志目录
create_log_dir() {
    mkdir -p "$APP_DIR/logs"
    chmod 755 "$APP_DIR/logs"
}

# 主函数
main() {
    echo "================================"
    echo "  KMarket 后端部署脚本"
    echo "  环境: $ENVIRONMENT"
    echo "================================"
    echo ""

    # 执行部署流程
    create_log_dir
    check_environment
    check_env_file
    check_database
    # run_migrations
    backup_binary
    build_app
    check_build
    stop_service
    start_service
    cleanup_backups
    health_check
    show_status

    echo ""
    echo "================================"
    log_success "部署完成！"
    echo "================================"
    echo ""
    echo "常用命令："
    echo "  查看状态: sudo systemctl status $SERVICE_NAME"
    echo "  查看日志: sudo journalctl -u $SERVICE_NAME -f"
    echo "  重启服务: sudo systemctl restart $SERVICE_NAME"
    echo "  停止服务: sudo systemctl stop $SERVICE_NAME"
    echo ""
}

# 运行主函数
main
