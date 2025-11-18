#!/bin/bash

################################################################################
# KMarket 前端部署脚本
# 用途：自动化 Next.js 应用在 Linux 服务器上的部署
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
APP_NAME="kmarket-frontend"
APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
NODE_VERSION="18"
PM2_INSTANCES="max"  # 使用所有 CPU 核心
ENVIRONMENT="${1:-production}"  # 默认生产环境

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

    # 检查 Node.js
    if ! command -v node &> /dev/null; then
        log_error "未安装 Node.js，请先安装 Node.js $NODE_VERSION+"
        exit 1
    fi

    local node_ver=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
    if [ "$node_ver" -lt "$NODE_VERSION" ]; then
        log_error "Node.js 版本过低 (当前: v$node_ver)，需要 v$NODE_VERSION+"
        exit 1
    fi
    log_success "Node.js 版本: $(node -v)"

    # 检查 npm
    if ! command -v npm &> /dev/null; then
        log_error "未安装 npm"
        exit 1
    fi
    log_success "npm 版本: $(npm -v)"

    # 检查 PM2
    if ! command -v pm2 &> /dev/null; then
        log_warning "未安装 PM2，正在安装..."
        sudo npm install -g pm2
    fi
    log_success "PM2 版本: $(pm2 -v)"
}

# 检查环境变量文件
check_env_file() {
    log_info "检查环境变量配置..."

    if [ "$ENVIRONMENT" = "production" ]; then
        ENV_FILE="$APP_DIR/.env.production"
    else
        ENV_FILE="$APP_DIR/.env.development"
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
}

# 备份当前构建（如果存在）
backup_build() {
    if [ -d "$APP_DIR/.next" ]; then
        log_info "备份当前构建..."
        BACKUP_DIR="$APP_DIR/.next.backup.$(date +%Y%m%d_%H%M%S)"
        mv "$APP_DIR/.next" "$BACKUP_DIR"
        log_success "备份到: $BACKUP_DIR"
    fi
}

# 安装依赖
install_dependencies() {
    log_info "安装依赖包..."
    cd "$APP_DIR"

    # 清理缓存（可选）
    # npm cache clean --force

    if [ "$ENVIRONMENT" = "production" ]; then
        npm ci --production=false
    else
        npm install
    fi

    log_success "依赖安装完成"
}

# 构建应用
build_app() {
    log_info "构建 Next.js 应用 ($ENVIRONMENT)..."
    cd "$APP_DIR"

    # 设置环境变量
    export NODE_ENV=$ENVIRONMENT

    # 清理旧构建
    rm -rf .next

    # 构建
    npm run build

    if [ $? -eq 0 ]; then
        log_success "构建完成"
    else
        log_error "构建失败"

        # 恢复备份（如果存在）
        if [ -d "$BACKUP_DIR" ]; then
            log_info "恢复备份..."
            rm -rf "$APP_DIR/.next"
            mv "$BACKUP_DIR" "$APP_DIR/.next"
        fi
        exit 1
    fi
}

# 检查构建结果
check_build() {
    log_info "检查构建输出..."

    if [ ! -d "$APP_DIR/.next" ]; then
        log_error "构建目录不存在"
        exit 1
    fi

    # 检查关键文件
    if [ ! -f "$APP_DIR/.next/BUILD_ID" ]; then
        log_error "构建 ID 文件不存在"
        exit 1
    fi

    BUILD_ID=$(cat "$APP_DIR/.next/BUILD_ID")
    log_success "构建 ID: $BUILD_ID"

    # 显示构建大小
    BUILD_SIZE=$(du -sh "$APP_DIR/.next" | cut -f1)
    log_info "构建大小: $BUILD_SIZE"
}

# 启动应用（使用 PM2）
start_with_pm2() {
    log_info "使用 PM2 启动应用..."
    cd "$APP_DIR"

    # 检查是否已运行
    if pm2 list | grep -q "$APP_NAME"; then
        log_info "应用已在运行，正在重启..."
        pm2 reload "$APP_NAME"
    else
        log_info "首次启动应用..."

        if [ "$ENVIRONMENT" = "production" ]; then
            # 生产环境：集群模式
            pm2 start npm --name "$APP_NAME" -i "$PM2_INSTANCES" -- start
        else
            # 开发环境：单实例
            pm2 start npm --name "$APP_NAME" -- run dev
        fi
    fi

    # 保存 PM2 配置
    pm2 save

    log_success "应用已启动"
}

# 设置 PM2 开机自启
setup_pm2_startup() {
    log_info "配置 PM2 开机自启..."

    # 检查是否已配置
    if pm2 startup | grep -q "already"; then
        log_info "PM2 开机自启已配置"
    else
        log_info "设置 PM2 开机自启..."
        sudo env PATH=$PATH:$(which node) pm2 startup systemd -u $USER --hp $HOME
        pm2 save
        log_success "PM2 开机自启已配置"
    fi
}

# 显示应用状态
show_status() {
    log_info "应用状态："
    pm2 status "$APP_NAME"

    log_info "应用日志（最后 10 行）："
    pm2 logs "$APP_NAME" --lines 10 --nostream

    log_info "应用访问地址："
    echo -e "${GREEN}  http://localhost:3000${NC}"
    echo -e "${GREEN}  http://$(hostname -I | awk '{print $1}'):3000${NC}"
}

# 健康检查
health_check() {
    log_info "执行健康检查..."

    sleep 5  # 等待应用启动

    if curl -f http://localhost:3000 > /dev/null 2>&1; then
        log_success "健康检查通过"
    else
        log_error "健康检查失败 - 应用可能未正常启动"
        log_info "查看日志："
        pm2 logs "$APP_NAME" --lines 30 --nostream
        exit 1
    fi
}

# 清理旧备份（保留最近 3 个）
cleanup_backups() {
    log_info "清理旧备份..."
    cd "$APP_DIR"

    BACKUP_COUNT=$(ls -d .next.backup.* 2>/dev/null | wc -l)
    if [ "$BACKUP_COUNT" -gt 3 ]; then
        ls -dt .next.backup.* | tail -n +4 | xargs rm -rf
        log_success "已清理旧备份（保留最近 3 个）"
    fi
}

# 主函数
main() {
    echo "================================"
    echo "  KMarket 前端部署脚本"
    echo "  环境: $ENVIRONMENT"
    echo "================================"
    echo ""

    # 执行部署流程
    check_environment
    check_env_file
    backup_build
    install_dependencies
    build_app
    check_build
    start_with_pm2
    setup_pm2_startup
    cleanup_backups
    health_check
    show_status

    echo ""
    echo "================================"
    log_success "部署完成！"
    echo "================================"
    echo ""
    echo "常用命令："
    echo "  查看状态: pm2 status $APP_NAME"
    echo "  查看日志: pm2 logs $APP_NAME"
    echo "  重启应用: pm2 restart $APP_NAME"
    echo "  停止应用: pm2 stop $APP_NAME"
    echo "  监控应用: pm2 monit"
    echo ""
}

# 运行主函数
main
