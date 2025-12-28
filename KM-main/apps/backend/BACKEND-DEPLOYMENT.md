# 🦀 KMarket 后端 Rust 部署完整指南

## 📋 目录

- [后端架构](#后端架构)
- [快速部署](#快速部署)
- [环境要求](#环境要求)
- [构建和启动方式](#构建和启动方式)
- [Systemd 服务部署](#systemd-服务部署)
- [数据库配置](#数据库配置)
- [环境变量配置](#环境变量配置)
- [性能优化](#性能优化)
- [监控和维护](#监控和维护)
- [故障排查](#故障排查)

---

## 后端架构

### 技术栈

- **框架**: Actix-web 4.4 (高性能异步 Web 框架)
- **数据库**: PostgreSQL (使用 SQLx ORM)
- **运行时**: Tokio (异步运行时)
- **日志**: tracing + tracing-subscriber
- **认证**: JWT (jsonwebtoken)

### 项目结构

```
kmarket-backend/
├── src/
│   ├── main.rs              # 应用入口
│   ├── lib.rs               # 库入口
│   ├── state.rs             # 应用状态管理
│   ├── risk_daemon.rs       # 风险守护进程
│   ├── models/              # 数据模型
│   ├── repository/          # 数据库操作
│   ├── routes/              # API 路由
│   └── utils/               # 工具函数
├── migrations/              # 数据库迁移文件
├── Cargo.toml               # 依赖配置
├── .env.example             # 环境变量示例
└── deploy.sh                # 部署脚本
```

### 端口配置

- **默认端口**: 8080
- **配置方式**: 通过 `SERVER_ADDR` 环境变量

---

## 快速部署

### 一键部署（推荐）

```bash
# 1. 进入后端目录
cd /var/www/kmarket/KM-main/kmarket-backend

# 2. 给脚本执行权限
chmod +x deploy.sh

# 3. 运行部署脚本（生产环境）
./deploy.sh production

# 或开发环境
./deploy.sh development
```

**脚本会自动完成**：
- ✅ 检查 Rust/PostgreSQL 环境
- ✅ 安装 sqlx-cli 工具
- ✅ 检查数据库连接
- ✅ 运行数据库迁移
- ✅ 构建 Release 版本
- ✅ 启动服务
- ✅ 健康检查

---

## 环境要求

### 系统要求

- Ubuntu 20.04+ / Debian 11+ / CentOS 8+
- 最少 2GB RAM（推荐 4GB+）
- 最少 2GB 磁盘空间

### 软件依赖

#### 1. 安装 Rust

```bash
# 安装 Rust
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh

# 选择 1) Proceed with installation (default)

# 加载环境变量
source $HOME/.cargo/env

# 验证安装
rustc --version
cargo --version

# 应该 >= 1.70.0
```

#### 2. 安装 PostgreSQL

```bash
# 安装 PostgreSQL 14+
sudo apt update
sudo apt install postgresql postgresql-contrib -y

# 启动服务
sudo systemctl start postgresql
sudo systemctl enable postgresql

# 验证安装
sudo -u postgres psql -c "SELECT version();"
```

#### 3. 安装 SQLx CLI

```bash
# 安装 sqlx-cli（用于数据库迁移）
cargo install sqlx-cli --no-default-features --features postgres

# 验证安装
sqlx --version
```

#### 4. 其他依赖

```bash
# 构建工具
sudo apt install build-essential pkg-config libssl-dev -y

# PostgreSQL 开发库
sudo apt install libpq-dev -y
```

---

## 构建和启动方式

### 方式 1: Cargo 直接运行

#### 开发环境

```bash
cd /path/to/kmarket-backend

# 创建 .env 文件
cp .env.example .env
nano .env  # 编辑配置

# 运行开发服务器（带热重载）
cargo watch -x run

# 或不带热重载
cargo run
```

#### 生产环境

```bash
# Release 构建（优化级别高）
cargo build --release

# 运行二进制文件
./target/release/kmarket-backend
```

### 方式 2: 手动构建和运行

```bash
# 1. 安装依赖
cd /path/to/kmarket-backend

# 2. 配置环境变量
cp .env.example .env.production
nano .env.production

# 3. 运行数据库迁移
sqlx migrate run

# 4. 构建 Release 版本
cargo build --release

# 5. 启动服务（前台运行）
./target/release/kmarket-backend

# 或后台运行
nohup ./target/release/kmarket-backend > logs/output.log 2>&1 &
```

### 方式 3: 使用 Systemd 服务

详见 [Systemd 服务部署](#systemd-服务部署) 章节。

---

## Systemd 服务部署

### 步骤 1: 创建服务配置

```bash
# 1. 创建日志目录
sudo mkdir -p /var/log/kmarket-backend
sudo chown www-data:www-data /var/log/kmarket-backend

# 2. 复制服务文件
sudo cp kmarket-backend.service /etc/systemd/system/

# 3. 编辑服务文件（修改路径和环境变量）
sudo nano /etc/systemd/system/kmarket-backend.service
```

**修改以下配置**：
- `WorkingDirectory`: 实际的后端目录路径
- `EnvironmentFile`: .env.production 文件路径
- `ExecStart`: 二进制文件路径
- `Environment`: 环境变量（或使用 EnvironmentFile）

### 步骤 2: 启动服务

```bash
# 重新加载 systemd
sudo systemctl daemon-reload

# 启用服务（开机自启）
sudo systemctl enable kmarket-backend

# 启动服务
sudo systemctl start kmarket-backend

# 检查状态
sudo systemctl status kmarket-backend
```

### Systemd 服务管理命令

```bash
# 启动服务
sudo systemctl start kmarket-backend

# 停止服务
sudo systemctl stop kmarket-backend

# 重启服务
sudo systemctl restart kmarket-backend

# 重新加载配置（不重启）
sudo systemctl reload kmarket-backend

# 查看状态
sudo systemctl status kmarket-backend

# 查看日志
sudo journalctl -u kmarket-backend -f

# 查看最近 100 行日志
sudo journalctl -u kmarket-backend -n 100

# 禁用服务
sudo systemctl disable kmarket-backend
```

---

## 数据库配置

### 创建数据库和用户

```bash
# 1. 切换到 postgres 用户
sudo -u postgres psql

# 2. 创建数据库
CREATE DATABASE kmarket;

# 3. 创建用户
CREATE USER kmarket_user WITH PASSWORD 'your_secure_password';

# 4. 授权
GRANT ALL PRIVILEGES ON DATABASE kmarket TO kmarket_user;

# 5. 退出
\q
```

### 运行数据库迁移

```bash
cd /path/to/kmarket-backend

# 设置 DATABASE_URL
export DATABASE_URL="postgresql://kmarket_user:password@localhost:5432/kmarket"

# 运行迁移
sqlx migrate run

# 检查迁移状态
sqlx migrate info

# 回滚最后一次迁移（如果需要）
sqlx migrate revert
```

### 数据库连接测试

```bash
# 测试连接
psql "postgresql://kmarket_user:password@localhost:5432/kmarket" -c "SELECT 1;"

# 查看表
psql "postgresql://kmarket_user:password@localhost:5432/kmarket" -c "\dt"
```

---

## 环境变量配置

### 生产环境配置 (.env.production)

```env
# ==================== 数据库配置 ====================

# PostgreSQL 连接字符串
DATABASE_URL=postgresql://kmarket_user:secure_password@localhost:5432/kmarket

# ==================== 服务器配置 ====================

# 服务器监听地址和端口
SERVER_ADDR=0.0.0.0:8080

# ==================== 日志配置 ====================

# 日志级别: trace, debug, info, warn, error
RUST_LOG=info

# 如果需要详细日志
# RUST_LOG=kmarket_backend=debug,actix_web=info,sqlx=debug

# ==================== CORS 配置 ====================

# 允许的源（在代码中配置）
# CORS_ALLOWED_ORIGINS=https://your-domain.com

# ==================== 静态资源 ====================

# 壁纸目录（可选，默认为 ../fronted/lib/wallpapaer）
WALLPAPER_DIR=../fronted/lib/wallpapaer

# ==================== 安全配置 ====================

# JWT 密钥（如果使用）
# JWT_SECRET=your-very-secure-jwt-secret-key-here

# ==================== 区块链配置 (BSC Testnet) ====================

# 是否启用链上结算
ONCHAIN_ETH_ENABLED=true

# BSC Testnet RPC URL (用于 PredictionMarket 合约交互)
RPC_URL=https://bsc-testnet.nodereal.io/v1/your_api_key

# BSC Testnet Chain ID
CHAIN_ID=97

# EVM RPC for wallet balance queries (应与合约部署链保持一致)
EVM_RPC_URL=https://bsc-testnet.nodereal.io/v1/your_api_key

# ==================== 合约地址配置 (BSC Testnet) ====================

# PredictionMarket 合约地址 (管理端创建市场、结算等操作)
CONTRACT_ADDRESS=0x7b2557bAb8d699916F44ceE1F7366a5481E5570b

# KMARKToken 合约地址 (用于查询钱包余额)
TOKEN_ADDRESS=0x39b115f027e2A9Bc05f04a051Cc3D80F9C7B6516

# ==================== 管理员私钥配置 ====================

# 管理员私钥（用于后端签名链上交易）
# ⚠️ 重要: 此私钥仅在后端使用,绝不暴露给前端
# Phase 1+2重构后,所有管理端合约操作使用此私钥在后端签名
ADMIN_PRIVATE_KEY=0xYOUR_ADMIN_PRIVATE_KEY_HERE

# 最大Gas价格 (wei)
MAX_GAS_PRICE=20000000000

# Gas限制
GAS_LIMIT=500000

# ==================== CORS配置 ====================

# 前端域名(生产环境必须设置)
# 开发环境: 不设置FRONTEND_URL,允许所有源
# 生产环境: 设置为前端域名
# FRONTEND_URL=https://your-frontend-domain.com

# ==================== 性能配置 ====================

# 数据库连接池大小（SQLx 默认）
# DATABASE_MAX_CONNECTIONS=10
```

### 开发环境配置 (.env)

```env
# 数据库连接
DATABASE_URL=postgresql://postgres:password@localhost:5432/kmarket

# 服务器地址
SERVER_ADDR=127.0.0.1:8080

# 日志级别
RUST_LOG=debug,actix_web=debug,sqlx=debug

# 区块链配置 (BSC Testnet)
ONCHAIN_ETH_ENABLED=true
RPC_URL=https://bsc-testnet.nodereal.io/v1/your_api_key
CHAIN_ID=97
ADMIN_PRIVATE_KEY=0xYOUR_ADMIN_PRIVATE_KEY_HERE
MAX_GAS_PRICE=20000000000
GAS_LIMIT=500000

# CORS (开发环境不设置FRONTEND_URL,允许所有源)
# FRONTEND_URL=http://localhost:3000
```

### 环境变量优先级

1. 系统环境变量
2. `.env.production` 文件（生产环境）
3. `.env` 文件（开发环境）
4. 代码中的默认值

---

## 性能优化

### 1. Release 构建优化

**Cargo.toml 优化配置**：

```toml
[profile.release]
opt-level = 3          # 最高优化级别
lto = true             # 链接时优化
codegen-units = 1      # 减少并行编译，提高运行性能
strip = true           # 去除调试符号
panic = 'abort'        # panic 时直接终止
```

### 2. 数据库连接池优化

```rust
// state.rs 中的配置
use sqlx::postgres::PgPoolOptions;

let pool = PgPoolOptions::new()
    .max_connections(10)        // 最大连接数
    .min_connections(2)         // 最小连接数
    .connect_timeout(Duration::from_secs(5))
    .idle_timeout(Duration::from_secs(600))
    .connect(&database_url)
    .await?;
```

### 3. Actix-web 优化

```rust
// main.rs 配置
HttpServer::new(move || {
    App::new()
        // 启用压缩
        .wrap(middleware::Compress::default())
        // ...
})
.workers(num_cpus::get())  // 使用所有 CPU 核心
.bind(&server_addr)?
.run()
.await
```

### 4. 二进制文件大小优化

```bash
# 使用 upx 压缩（可选）
sudo apt install upx-ucl
upx --best --lzma target/release/kmarket-backend

# 压缩后大小通常减少 50-70%
```

### 5. 系统调优

```bash
# 增加文件描述符限制
sudo nano /etc/security/limits.conf

# 添加：
* soft nofile 65536
* hard nofile 65536

# PostgreSQL 调优
sudo nano /etc/postgresql/14/main/postgresql.conf

# 修改：
max_connections = 200
shared_buffers = 256MB
effective_cache_size = 1GB
work_mem = 4MB
```

---

## 监控和维护

### 1. 日志管理

#### Systemd 日志

```bash
# 实时查看日志
sudo journalctl -u kmarket-backend -f

# 查看最近 100 行
sudo journalctl -u kmarket-backend -n 100

# 查看指定时间范围
sudo journalctl -u kmarket-backend --since "2024-01-01 00:00:00"

# 查看错误日志
sudo journalctl -u kmarket-backend -p err -n 50
```

#### 日志轮转

```bash
# 创建日志轮转配置
sudo nano /etc/logrotate.d/kmarket-backend

# 内容：
/var/log/kmarket-backend/*.log {
    daily
    missingok
    rotate 30
    compress
    delaycompress
    notifempty
    create 0640 www-data www-data
    sharedscripts
    postrotate
        systemctl reload kmarket-backend > /dev/null 2>&1 || true
    endscript
}
```

### 2. 健康检查

```bash
# 创建健康检查脚本
cat > ~/backend-health-check.sh << 'EOF'
#!/bin/bash

PORT=8080
RESPONSE=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:$PORT/api/v1/markets)

if [ $RESPONSE -eq 200 ]; then
    echo "✅ Backend is healthy (HTTP $RESPONSE)"
    exit 0
else
    echo "❌ Backend is down (HTTP $RESPONSE)"
    # 自动重启
    sudo systemctl restart kmarket-backend
    exit 1
fi
EOF

chmod +x ~/backend-health-check.sh

# 添加到 cron（每 5 分钟检查一次）
(crontab -l 2>/dev/null; echo "*/5 * * * * ~/backend-health-check.sh >> /var/log/backend-health-check.log 2>&1") | crontab -
```

### 3. 性能监控

```bash
# 使用 htop 监控资源
sudo apt install htop
htop

# 监控端口和连接
sudo netstat -tulpn | grep kmarket-backend
sudo ss -tulpn | grep 8080

# 监控数据库连接
psql "postgresql://kmarket_user:password@localhost:5432/kmarket" -c "SELECT COUNT(*) FROM pg_stat_activity WHERE datname='kmarket';"
```

---

## 故障排查

### 常见问题

#### 1. 构建失败

**错误**: `error: linker 'cc' not found`

**解决方案**:
```bash
sudo apt install build-essential pkg-config libssl-dev
```

**错误**: `cannot find -lpq`

**解决方案**:
```bash
sudo apt install libpq-dev
```

#### 2. 数据库连接失败

**错误**: `error connecting to database: password authentication failed`

**解决方案**:
```bash
# 检查 DATABASE_URL 配置
echo $DATABASE_URL

# 测试数据库连接
psql "$DATABASE_URL" -c "SELECT 1;"

# 检查 PostgreSQL 状态
sudo systemctl status postgresql

# 重置密码
sudo -u postgres psql -c "ALTER USER kmarket_user PASSWORD 'new_password';"
```

#### 3. 端口被占用

**错误**: `Address already in use (os error 98)`

**解决方案**:
```bash
# 查找占用端口的进程
sudo lsof -i :8080
sudo netstat -tulpn | grep :8080

# 杀死进程
sudo kill -9 <PID>

# 或修改 SERVER_ADDR 使用其他端口
```

#### 4. 服务启动失败

```bash
# 查看详细错误
sudo journalctl -u kmarket-backend -xe

# 检查服务配置
sudo systemctl cat kmarket-backend

# 检查文件权限
ls -la /var/www/kmarket/KM-main/kmarket-backend/target/release/kmarket-backend

# 手动运行测试
cd /var/www/kmarket/KM-main/kmarket-backend
./target/release/kmarket-backend
```

#### 5. 迁移失败

```bash
# 查看迁移状态
sqlx migrate info

# 强制重新运行
sqlx migrate run --force

# 回滚并重试
sqlx migrate revert
sqlx migrate run
```

### 调试模式

```bash
# 开启详细日志
export RUST_LOG=debug,actix_web=debug,sqlx=debug

# 运行应用
./target/release/kmarket-backend

# 或修改 systemd 服务
sudo nano /etc/systemd/system/kmarket-backend.service

# 修改：
Environment="RUST_LOG=debug"
```

---

## 更新和回滚

### 更新应用

```bash
# 1. 拉取最新代码
cd /var/www/kmarket/KM-main/kmarket-backend
git pull origin main

# 2. 运行迁移（如果有）
sqlx migrate run

# 3. 构建新版本
cargo build --release

# 4. 重启服务
sudo systemctl restart kmarket-backend

# 5. 检查状态
sudo systemctl status kmarket-backend

# 或使用部署脚本
./deploy.sh production
```

### 快速回滚

```bash
# deploy.sh 脚本会自动备份二进制文件

# 手动回滚
cd /var/www/kmarket/KM-main/kmarket-backend/target/release

# 查看备份
ls -lt kmarket-backend.backup.*

# 回滚到备份版本
cp kmarket-backend.backup.20240101_120000 kmarket-backend

# 重启服务
sudo systemctl restart kmarket-backend

# 或回滚 Git 版本
git log --oneline -5
git checkout <commit-hash>
cargo build --release
sudo systemctl restart kmarket-backend
```

---

## 部署检查清单

### 部署前

- [ ] Rust >= 1.70 已安装
- [ ] PostgreSQL 已安装和配置
- [ ] sqlx-cli 已安装
- [ ] 数据库已创建
- [ ] 环境变量文件已配置
- [ ] 数据库迁移已运行
- [ ] 防火墙规则已设置

### 部署后

- [ ] 服务成功启动（`systemctl status`）
- [ ] 健康检查通过（`curl localhost:8080`）
- [ ] 日志正常（`journalctl -u kmarket-backend`）
- [ ] 数据库连接正常
- [ ] API 端点可访问
- [ ] 开机自启已配置（`systemctl is-enabled`）
- [ ] Nginx 反向代理已配置

---

## 性能基准

### 预期性能指标

- **启动时间**: < 2 秒
- **内存占用**: 50-200 MB（取决于负载）
- **响应时间**: < 50ms（简单查询）
- **吞吐量**: > 10,000 req/s（单核）
- **并发连接**: > 10,000

### 压力测试

```bash
# 安装 wrk
sudo apt install wrk

# 测试 API 性能
wrk -t12 -c400 -d30s http://localhost:8080/api/v1/markets

# 输出示例：
# Running 30s test @ http://localhost:8080/api/v1/markets
#   12 threads and 400 connections
#   Thread Stats   Avg      Stdev     Max   +/- Stdev
#     Latency    15.23ms   10.45ms 200.00ms   75.32%
#     Req/Sec     2.23k   450.12     4.50k    68.45%
#   800000 requests in 30.00s, 1.20GB read
# Requests/sec:  26666.67
# Transfer/sec:    40.00MB
```

---

## Docker 部署（可选）

### Dockerfile

```dockerfile
# 构建阶段
FROM rust:1.75 AS builder

WORKDIR /app

# 复制 Cargo 文件
COPY Cargo.toml Cargo.lock ./

# 构建依赖（缓存层）
RUN mkdir src && \
    echo "fn main() {}" > src/main.rs && \
    cargo build --release && \
    rm -rf src

# 复制源码
COPY . .

# 构建应用
RUN cargo build --release

# 运行阶段
FROM debian:bookworm-slim

# 安装运行时依赖
RUN apt-get update && \
    apt-get install -y libpq5 ca-certificates && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /app

# 复制二进制文件
COPY --from=builder /app/target/release/kmarket-backend /app/kmarket-backend

# 设置权限
RUN chmod +x /app/kmarket-backend

# 暴露端口
EXPOSE 8080

# 运行应用
CMD ["/app/kmarket-backend"]
```

### Docker Compose

```yaml
version: '3.8'

services:
  backend:
    build:
      context: .
      dockerfile: Dockerfile
    container_name: kmarket-backend
    restart: unless-stopped
    ports:
      - "8080:8080"
    environment:
      - RUST_LOG=info
      - DATABASE_URL=postgresql://postgres:password@db:5432/kmarket
      - SERVER_ADDR=0.0.0.0:8080
    depends_on:
      - db
    networks:
      - kmarket-network

  db:
    image: postgres:14-alpine
    container_name: kmarket-db
    restart: unless-stopped
    environment:
      - POSTGRES_DB=kmarket
      - POSTGRES_USER=postgres
      - POSTGRES_PASSWORD=password
    volumes:
      - postgres-data:/var/lib/postgresql/data
    networks:
      - kmarket-network

networks:
  kmarket-network:
    driver: bridge

volumes:
  postgres-data:
```

---

## 最佳实践

1. ✅ **使用 Release 构建** - 生产环境必须使用 `--release`
2. ✅ **数据库连接池** - 合理配置连接池大小
3. ✅ **日志级别** - 生产环境使用 `info`，开发环境使用 `debug`
4. ✅ **健康检查** - 配置自动健康检查和重启
5. ✅ **数据库迁移** - 使用版本控制的迁移文件
6. ✅ **环境变量** - 敏感信息存储在 .env 文件
7. ✅ **备份策略** - 定期备份数据库和二进制文件
8. ✅ **监控告警** - 配置日志和性能监控
9. ✅ **安全加固** - 使用 HTTPS、限制 CORS、更新依赖
10. ✅ **文档维护** - 记录配置和部署流程

---

## 🔗 相关资源

- [Actix-web 文档](https://actix.rs/docs/)
- [SQLx 文档](https://github.com/launchbadge/sqlx)
- [Rust 性能优化](https://nnethercote.github.io/perf-book/)
- [PostgreSQL 文档](https://www.postgresql.org/docs/)

---

## 🚀 快速开始

```bash
# 完整部署流程（10 分钟）
cd /var/www/kmarket/KM-main/kmarket-backend
chmod +x deploy.sh
./deploy.sh production

# 就这么简单！🎉
```
