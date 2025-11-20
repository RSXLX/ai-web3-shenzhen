# 🚀 KMarket 服务器部署完整操作指南

> **版本**: Phase 1+2+3 前后端分离重构版
> **更新日期**: 2025-11-20
> **分支**: `refactor/frontend-backend-separation`

---

## 📋 目录

- [前置准备](#前置准备)
- [步骤1: 服务器拉取代码](#步骤1-服务器拉取代码)
- [步骤2: 配置后端环境变量](#步骤2-配置后端环境变量)
- [步骤3: 编译Rust后端](#步骤3-编译rust后端)
- [步骤4: 配置前端环境变量](#步骤4-配置前端环境变量)
- [步骤5: 编译Next.js前端](#步骤5-编译nextjs前端)
- [步骤6: 启动服务](#步骤6-启动服务)
- [步骤7: 验证部署](#步骤7-验证部署)
- [步骤8: 监控和排查](#步骤8-监控和排查)
- [步骤9: 安全检查清单](#步骤9-安全检查清单)
- [常见问题FAQ](#常见问题faq)
- [快速命令参考](#快速命令参考)

---

## 前置准备

### 本地推送代码到远程仓库

```bash
# 推送重构分支到远程
git push origin refactor/frontend-backend-separation

# 如果是第一次推送该分支
git push -u origin refactor/frontend-backend-separation
```

### 服务器环境要求

- **操作系统**: Ubuntu 20.04+ / Debian 11+ / CentOS 8+
- **内存**: 最少 2GB RAM (推荐 4GB+)
- **磁盘**: 最少 2GB 可用空间
- **软件**:
  - Rust 1.70+
  - PostgreSQL 12+
  - Node.js 18+
  - PM2 或 Systemd

---

## 步骤1: 服务器拉取代码

```bash
# SSH登录服务器
ssh user@your-server-ip

# 进入项目目录
cd /var/www/kmarket  # 根据实际路径修改

# 拉取最新代码
git fetch origin
git checkout refactor/frontend-backend-separation
git pull origin refactor/frontend-backend-separation

# 验证分支
git branch
git log --oneline -5
```

---

## 步骤2: 配置后端环境变量

```bash
# 进入后端目录
cd KM-main/kmarket-backend

# 创建生产环境配置文件
cp .env.example .env

# 编辑环境变量
nano .env
```

### ⚙️ 后端配置内容 (.env)

**⚠️ 重要配置说明**:

```env
# ==================== 数据库配置 ====================
# 格式: postgresql://<user>:<password>@<host>:<port>/<database>
DATABASE_URL=postgresql://kmarket_user:your_secure_password@localhost:5432/kmarket

# ==================== 服务器配置 ====================
# ⚠️ 注意: 后端使用8080端口,前端使用3000端口
SERVER_ADDR=0.0.0.0:8080

# ==================== 日志配置 ====================
# 生产环境使用 info,调试时使用 debug
RUST_LOG=info

# ==================== 区块链配置 (BSC Testnet) ====================

# 是否启用链上结算
ONCHAIN_ETH_ENABLED=true

# BSC Testnet RPC URL
# ⚠️ 替换为你自己的API Key
RPC_URL=https://bsc-testnet.nodereal.io/v1/YOUR_API_KEY_HERE

# BSC Testnet Chain ID
CHAIN_ID=97

# 管理员私钥（用于后端签名链上交易）
# ⚠️ 重要: 此私钥仅在后端使用,绝不暴露给前端
# Phase 1+2重构后,所有管理端合约操作使用此私钥在后端签名
ADMIN_PRIVATE_KEY=0xYOUR_REAL_PRIVATE_KEY_HERE

# 最大Gas价格 (wei)
MAX_GAS_PRICE=20000000000

# Gas限制
GAS_LIMIT=500000

# ==================== CORS配置 ====================

# 前端域名(生产环境必须设置,开发环境可注释)
# 开发环境: 不设置FRONTEND_URL,允许所有源
# 生产环境: 设置为前端域名
# FRONTEND_URL=https://your-frontend-domain.com

# ==================== 性能配置 ====================

# 数据库连接池大小（SQLx 默认10）
# DATABASE_MAX_CONNECTIONS=10
```

**配置检查清单**:
- [ ] `DATABASE_URL` 已修改为实际数据库连接
- [ ] `SERVER_ADDR` 设置为 `0.0.0.0:8080`
- [ ] `RPC_URL` 已替换为真实API Key
- [ ] `ADMIN_PRIVATE_KEY` 已配置真实私钥
- [ ] `FRONTEND_URL` 生产环境已设置

保存并退出 (Ctrl+X, Y, Enter)

### 🔒 设置文件权限

```bash
# 限制.env文件权限(仅所有者可读写)
chmod 600 .env

# 验证权限
ls -la .env
# 应该显示: -rw------- 1 user user
```

---

## 步骤3: 编译Rust后端

### 方式1: 使用一键部署脚本 (推荐)

```bash
# 确保在 kmarket-backend 目录
cd /var/www/kmarket/KM-main/kmarket-backend

# 给脚本执行权限
chmod +x deploy.sh

# 运行部署脚本
./deploy.sh production
```

**预期输出**:
```
✅ 检查 Rust 环境... OK
✅ 检查 PostgreSQL... OK
✅ 数据库连接测试... OK
✅ 运行数据库迁移... OK
✅ 构建 Release 版本... OK
✅ 服务启动... OK
✅ 健康检查... OK

🎉 部署成功!
后端服务运行在: http://0.0.0.0:8080
```

### 方式2: 手动编译

```bash
# 确保在 kmarket-backend 目录
cd /var/www/kmarket/KM-main/kmarket-backend

# 安装 sqlx-cli (首次部署需要)
cargo install sqlx-cli --no-default-features --features postgres

# 运行数据库迁移
sqlx migrate run

# 构建 Release 版本
cargo build --release

# 检查编译结果
ls -lh target/release/kmarket-backend
# 应该显示: -rwxr-xr-x 1 user user ~20M kmarket-backend
```

### 编译故障排查

**问题1: 数据库连接失败**
```bash
# 测试数据库连接
psql -U kmarket_user -d kmarket -h localhost

# 检查PostgreSQL状态
sudo systemctl status postgresql
```

**问题2: 编译依赖下载失败**
```bash
# 使用国内镜像源
mkdir -p ~/.cargo
cat > ~/.cargo/config.toml <<EOF
[source.crates-io]
replace-with = 'ustc'

[source.ustc]
registry = "https://mirrors.ustc.edu.cn/crates.io-index"
EOF

# 重新编译
cargo clean
cargo build --release
```

---

## 步骤4: 配置前端环境变量

```bash
# 进入前端目录
cd /var/www/kmarket/KM-main/fronted

# 创建生产环境配置
nano .env.local
```

### ⚙️ 前端配置内容 (.env.local)

```env
# ==================== Solana配置 ====================
NEXT_PUBLIC_USDC_MINT=AbojMKBTZg1kAXkHYTMzMG8AryZF4k4kTqVrEjKucmNi
NEXT_PUBLIC_USDC_DECIMALS=6
NEXT_PUBLIC_PLATFORM_SOL_ADDRESS=5nmgGVXJGGhTyzPUMBr2pbhAwkhPVTZggFZUTmZd12dp
NEXT_PUBLIC_SOLANA_NETWORK=devnet
NEXT_PUBLIC_SOLANA_RPC_URL=https://devnet.helius-rpc.com/?api-key=your_helius_key

# ==================== 后端API配置 ====================
# ⚠️ 重要: 指向后端服务地址
# 开发环境: http://localhost:8080/api/v1
# 生产环境: https://api.your-domain.com/api/v1
NEXT_PUBLIC_API_BASE_URL=http://localhost:8080/api/v1

# ==================== BSC Testnet配置 ====================
NEXT_PUBLIC_BET_USE_SOL_PRICE=true
NEXT_PUBLIC_REQUIRE_WALLET=true
NEXT_PUBLIC_SOL_FIXED_USD=150
NEXT_PUBLIC_EVM_NETWORK=bsctestnet
NEXT_PUBLIC_KMARK_ADDR=0x39b115f027e2A9Bc05f04a051Cc3D80F9C7B6516
NEXT_PUBLIC_BSC_MARKET_ADDR=0x7b2557bAb8d699916F44ceE1F7366a5481E5570b
NEXT_PUBLIC_BSC_MARKET_ADDRESS=0x7b2557bAb8d699916F44ceE1F7366a5481E5570b
NEXT_PUBLIC_BSC_TOKEN_ADDRESS=0x39b115f027e2A9Bc05f04a051Cc3D80F9C7B6516
```

**⚠️ 安全检查**:
- ✅ **只包含 `NEXT_PUBLIC_*` 前缀的环境变量**
- ❌ **不要配置任何私钥 (PRIVATE_KEY, SECRET等)**
- ❌ **不要配置数据库连接串 (DATABASE_URL)**

保存并退出

---

## 步骤5: 编译Next.js前端

```bash
# 确保在 fronted 目录
cd /var/www/kmarket/KM-main/fronted

# 安装依赖 (如果是首次部署或有新依赖)
npm install

# 构建生产版本
npm run build
```

**预期输出**:
```
✓ Compiled successfully
✓ Linting and checking validity of types
✓ Generating static pages (25/25)
✓ Finalizing page optimization

Route (app)                              Size     First Load JS
┌ ƒ /                                    2 kB            182 kB
├ ƒ /admin/markets                       8.99 kB         454 kB
...
✓ All static pages generated successfully
```

### 检查构建结果

```bash
# 检查.next目录
ls -lh .next

# 验证静态资源
ls -lh .next/static

# 检查服务器端代码
ls -lh .next/server
```

---

## 步骤6: 启动服务

### 方式A: 使用PM2 (推荐)

#### 安装PM2 (首次部署)

```bash
# 全局安装PM2
npm install -g pm2

# 验证安装
pm2 --version
```

#### 启动后端服务

```bash
cd /var/www/kmarket/KM-main/kmarket-backend

# 启动Rust后端
pm2 start target/release/kmarket-backend --name kmarket-backend

# 查看日志
pm2 logs kmarket-backend --lines 20

# 确认监听端口
# 日志应显示: listening on: 0.0.0.0:8080
```

#### 启动前端服务

```bash
cd /var/www/kmarket/KM-main/fronted

# 启动Next.js
pm2 start npm --name kmarket-frontend -- start

# 查看日志
pm2 logs kmarket-frontend --lines 20
```

#### 保存PM2配置

```bash
# 保存当前PM2进程列表
pm2 save

# 设置开机自启
pm2 startup
# 执行输出的命令 (通常是sudo开头)

# 验证服务状态
pm2 list
```

**预期输出**:
```
┌─────┬────────────────────┬─────────┬─────────┬─────────┬──────────┐
│ id  │ name               │ status  │ restart │ uptime  │ cpu      │
├─────┼────────────────────┼─────────┼─────────┼─────────┼──────────┤
│ 0   │ kmarket-backend    │ online  │ 0       │ 5s      │ 0%       │
│ 1   │ kmarket-frontend   │ online  │ 0       │ 3s      │ 0%       │
└─────┴────────────────────┴─────────┴─────────┴─────────┴──────────┘
```

#### PM2常用命令

```bash
# 查看所有进程
pm2 list

# 查看实时日志
pm2 logs

# 查看特定服务日志
pm2 logs kmarket-backend
pm2 logs kmarket-frontend

# 重启服务
pm2 restart kmarket-backend
pm2 restart kmarket-frontend
pm2 restart all

# 停止服务
pm2 stop kmarket-backend
pm2 stop all

# 删除服务
pm2 delete kmarket-backend
pm2 delete all

# 监控面板
pm2 monit

# 查看详细信息
pm2 show kmarket-backend
```

---

### 方式B: 使用Systemd

#### 后端Systemd服务

```bash
# 创建systemd服务文件
sudo nano /etc/systemd/system/kmarket-backend.service
```

**服务配置内容**:
```ini
[Unit]
Description=KMarket Rust Backend API Server
After=network.target postgresql.service

[Service]
Type=simple
User=www-data
Group=www-data
WorkingDirectory=/var/www/kmarket/KM-main/kmarket-backend
EnvironmentFile=/var/www/kmarket/KM-main/kmarket-backend/.env
ExecStart=/var/www/kmarket/KM-main/kmarket-backend/target/release/kmarket-backend
Restart=always
RestartSec=10
StandardOutput=append:/var/log/kmarket-backend/stdout.log
StandardError=append:/var/log/kmarket-backend/stderr.log

[Install]
WantedBy=multi-user.target
```

**启动后端服务**:
```bash
# 创建日志目录
sudo mkdir -p /var/log/kmarket-backend
sudo chown www-data:www-data /var/log/kmarket-backend

# 重新加载systemd配置
sudo systemctl daemon-reload

# 启用服务(开机自启)
sudo systemctl enable kmarket-backend

# 启动服务
sudo systemctl start kmarket-backend

# 检查状态
sudo systemctl status kmarket-backend
```

#### 前端Systemd服务

```bash
# 创建服务文件
sudo nano /etc/systemd/system/kmarket-frontend.service
```

**服务配置内容**:
```ini
[Unit]
Description=KMarket Next.js Frontend
After=network.target

[Service]
Type=simple
User=www-data
Group=www-data
WorkingDirectory=/var/www/kmarket/KM-main/fronted
ExecStart=/usr/bin/npm start
Restart=always
RestartSec=10
StandardOutput=append:/var/log/kmarket-frontend/stdout.log
StandardError=append:/var/log/kmarket-frontend/stderr.log

[Install]
WantedBy=multi-user.target
```

**启动前端服务**:
```bash
# 创建日志目录
sudo mkdir -p /var/log/kmarket-frontend
sudo chown www-data:www-data /var/log/kmarket-frontend

# 启动服务
sudo systemctl daemon-reload
sudo systemctl enable kmarket-frontend
sudo systemctl start kmarket-frontend
sudo systemctl status kmarket-frontend
```

#### Systemd常用命令

```bash
# 启动服务
sudo systemctl start kmarket-backend
sudo systemctl start kmarket-frontend

# 停止服务
sudo systemctl stop kmarket-backend
sudo systemctl stop kmarket-frontend

# 重启服务
sudo systemctl restart kmarket-backend
sudo systemctl restart kmarket-frontend

# 重新加载配置(不重启)
sudo systemctl reload kmarket-backend

# 查看状态
sudo systemctl status kmarket-backend
sudo systemctl status kmarket-frontend

# 查看日志
sudo journalctl -u kmarket-backend -f
sudo journalctl -u kmarket-backend -n 100

# 禁用服务
sudo systemctl disable kmarket-backend
```

---

## 步骤7: 验证部署

### 🔍 后端健康检查

```bash
# 检查后端服务是否运行
curl http://localhost:8080/health

# 预期响应:
# {"status":"ok"} 或类似的健康检查响应

# 检查后端API端点
curl http://localhost:8080/api/v1/markets

# 测试管理端API (需要JWT token)
curl -X POST http://localhost:8080/api/v1/admin/onchain/markets/create \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "测试市场",
    "option_a": "选项A",
    "option_b": "选项B",
    "start_time": 1735660800,
    "end_time": 1767196800
  }'
```

### 🌐 前端验证

```bash
# 检查前端是否运行
curl http://localhost:3000

# 预期响应:
# HTML内容 (Next.js页面)

# 检查前端静态资源
curl -I http://localhost:3000/_next/static/...
```

### 🎯 功能测试清单

1. **管理员功能测试**:
   - [ ] 访问 `http://your-domain/admin/login`
   - [ ] 使用管理员账号登录
   - [ ] 访问 `http://your-domain/admin/markets`
   - [ ] 测试"创建链上市场"功能 (应该使用后端API,不需要MetaMask签名)
   - [ ] 检查浏览器Network面板,请求应发往后端8080端口
   - [ ] 验证创建成功后市场数据正确

2. **C端用户功能测试**:
   - [ ] 访问 `http://your-domain/markets`
   - [ ] 连接MetaMask钱包
   - [ ] 测试下注功能 (仍然使用用户钱包签名)
   - [ ] 验证交易成功

3. **CORS测试**:
   - [ ] 打开浏览器控制台
   - [ ] 检查无CORS错误
   - [ ] 检查API请求成功到达后端

4. **日志检查**:
   ```bash
   # 后端日志
   pm2 logs kmarket-backend --lines 50

   # 前端日志
   pm2 logs kmarket-frontend --lines 50

   # 检查是否有错误
   pm2 logs kmarket-backend | grep -i error
   ```

---

## 步骤8: 监控和排查

### 📊 查看服务状态

**使用PM2**:
```bash
# 查看所有进程状态
pm2 status

# 实时监控
pm2 monit

# 查看详细信息
pm2 show kmarket-backend

# 查看进程资源使用
pm2 list --watch
```

**使用Systemd**:
```bash
# 查看服务状态
sudo systemctl status kmarket-backend
sudo systemctl status kmarket-frontend

# 查看所有相关服务
systemctl list-units | grep kmarket
```

### 📝 查看日志

**PM2日志**:
```bash
# 查看所有日志
pm2 logs

# 查看特定服务日志
pm2 logs kmarket-backend --lines 100
pm2 logs kmarket-frontend --lines 100

# 实时跟踪日志
pm2 logs kmarket-backend --lines 0

# 查看错误日志
pm2 logs kmarket-backend --err

# 清空日志
pm2 flush
```

**Systemd日志**:
```bash
# 查看实时日志
sudo journalctl -u kmarket-backend -f

# 查看最近100行
sudo journalctl -u kmarket-backend -n 100

# 查看今天的日志
sudo journalctl -u kmarket-backend --since today

# 查看特定时间范围
sudo journalctl -u kmarket-backend --since "2025-11-20 10:00" --until "2025-11-20 11:00"

# 查看错误级别日志
sudo journalctl -u kmarket-backend -p err
```

### 🔧 常见问题排查

#### 问题1: 后端连接数据库失败

```bash
# 测试数据库连接
psql -U kmarket_user -d kmarket -h localhost

# 检查PostgreSQL状态
sudo systemctl status postgresql

# 检查数据库是否存在
sudo -u postgres psql -c "\l" | grep kmarket

# 检查用户权限
sudo -u postgres psql -c "SELECT * FROM pg_user WHERE usename='kmarket_user';"

# 查看后端错误日志
pm2 logs kmarket-backend --err --lines 50
```

#### 问题2: 前端无法连接后端

```bash
# 检查后端端口是否监听
netstat -tlnp | grep 8080
# 或
ss -tlnp | grep 8080

# 测试后端连接
curl http://localhost:8080/health

# 检查防火墙
sudo ufw status
sudo firewall-cmd --list-all

# 检查CORS配置
# 查看后端日志中的CORS相关信息
pm2 logs kmarket-backend | grep -i cors
```

#### 问题3: 服务启动后立即退出

```bash
# 查看崩溃日志
pm2 logs kmarket-backend --err --lines 100

# 检查环境变量
cat /var/www/kmarket/KM-main/kmarket-backend/.env

# 手动运行测试
cd /var/www/kmarket/KM-main/kmarket-backend
./target/release/kmarket-backend

# 检查端口占用
netstat -tlnp | grep 8080
```

#### 问题4: 编译错误

```bash
# 查看完整编译日志
cd /var/www/kmarket/KM-main/kmarket-backend
cargo build --release 2>&1 | tee build.log

# 清理后重新编译
cargo clean
cargo build --release

# 更新Rust工具链
rustup update

# 检查依赖
cargo tree
```

---

## 步骤9: 安全检查清单

### 🔐 私钥隔离验证

```bash
# 1. 验证前端无私钥
cd /var/www/kmarket/KM-main/fronted
grep -r "PRIVATE_KEY\|private.*key" --include="*.ts" --include="*.tsx" . | grep -v node_modules
# 应该只有注释,没有实际私钥

# 2. 验证后端私钥存在
cd /var/www/kmarket/KM-main/kmarket-backend
grep "ADMIN_PRIVATE_KEY" .env
# 应该显示配置的私钥

# 3. 验证.env文件权限
ls -la .env
# 应该是 -rw------- (600) 或 -rw-r----- (640)

# 4. 验证.env不在git仓库中
git status .env
# 应该显示: Untracked 或不显示(被.gitignore忽略)

# 5. 验证.gitignore保护
cat ../../.gitignore | grep "\.env"
# 应该包含: .env, .env.local, .env.*.local
```

### 🛡️ 网络安全配置

```bash
# 1. 检查防火墙规则
sudo ufw status verbose
# 确保只开放必要端口: 22(SSH), 80(HTTP), 443(HTTPS), 8080(后端API)

# 2. 检查CORS配置
# 查看后端CORS设置
grep "FRONTEND_URL" /var/www/kmarket/KM-main/kmarket-backend/.env

# 3. 检查Nginx反向代理(如果使用)
sudo nginx -t
cat /etc/nginx/sites-available/kmarket

# 4. 检查SSL证书(如果使用HTTPS)
sudo certbot certificates
```

### 📋 环境变量检查

```bash
# 后端环境变量检查
cd /var/www/kmarket/KM-main/kmarket-backend
cat .env | grep -E "DATABASE_URL|SERVER_ADDR|ADMIN_PRIVATE_KEY|CHAIN_ID"

# 前端环境变量检查
cd /var/www/kmarket/KM-main/fronted
cat .env.local | grep -E "NEXT_PUBLIC_API_BASE_URL|NEXT_PUBLIC_BSC"

# 确认没有硬编码私钥
grep -r "0x[0-9a-fA-F]{64}" --include="*.ts" --include="*.tsx" . | grep -v node_modules
```

---

## 常见问题FAQ

### Q1: 后端监听3000端口而非8080?

**问题**: 日志显示 `listening on: 0.0.0.0:3000`
**原因**: `.env`文件中 `SERVER_ADDR=0.0.0.0:3000` 配置错误
**解决**:
```bash
# 修改配置
nano /var/www/kmarket/KM-main/kmarket-backend/.env
# 将 SERVER_ADDR=0.0.0.0:3000 改为 SERVER_ADDR=0.0.0.0:8080

# 重启服务
pm2 restart kmarket-backend

# 验证
pm2 logs kmarket-backend | grep listening
```

### Q2: CORS错误

**问题**: 浏览器控制台显示CORS错误
**原因**: 后端未配置允许前端域名
**解决**:
```bash
# 开发环境: 注释或删除FRONTEND_URL
nano /var/www/kmarket/KM-main/kmarket-backend/.env
# FRONTEND_URL=http://localhost:3000

# 生产环境: 设置为前端域名
FRONTEND_URL=https://your-frontend-domain.com

# 重启后端
pm2 restart kmarket-backend
```

### Q3: 数据库迁移失败

**问题**: `sqlx migrate run` 报错
**原因**: 数据库连接配置错误或数据库不存在
**解决**:
```bash
# 创建数据库
sudo -u postgres psql
CREATE DATABASE kmarket;
CREATE USER kmarket_user WITH PASSWORD 'your_password';
GRANT ALL PRIVILEGES ON DATABASE kmarket TO kmarket_user;
\q

# 重新运行迁移
cd /var/www/kmarket/KM-main/kmarket-backend
sqlx migrate run
```

### Q4: 前端打包失败

**问题**: `npm run build` 失败
**原因**: 依赖未安装或版本冲突
**解决**:
```bash
# 清理并重新安装
rm -rf node_modules package-lock.json
npm install

# 如果仍失败,尝试legacy peer deps
npm install --legacy-peer-deps
npm run build
```

### Q5: PM2进程频繁重启

**问题**: `pm2 list` 显示restart次数很高
**原因**: 服务崩溃或配置错误
**解决**:
```bash
# 查看错误日志
pm2 logs kmarket-backend --err --lines 100

# 停止服务并手动运行测试
pm2 stop kmarket-backend
cd /var/www/kmarket/KM-main/kmarket-backend
./target/release/kmarket-backend

# 检查环境变量
cat .env

# 修复后重新启动
pm2 start kmarket-backend
```

---

## 快速命令参考

### 🚀 一键部署

```bash
# 后端一键部署
cd /var/www/kmarket/KM-main/kmarket-backend && ./deploy.sh production

# 前端快速构建
cd /var/www/kmarket/KM-main/fronted && npm run build && pm2 restart kmarket-frontend
```

### 🔄 重启服务

```bash
# 重启所有服务
pm2 restart all

# 重启后端
pm2 restart kmarket-backend

# 重启前端
pm2 restart kmarket-frontend

# Systemd方式
sudo systemctl restart kmarket-backend
sudo systemctl restart kmarket-frontend
```

### 📝 查看日志

```bash
# 查看所有日志
pm2 logs

# 实时跟踪后端日志
pm2 logs kmarket-backend --lines 0

# 查看最近50行
pm2 logs kmarket-backend --lines 50

# 只看错误
pm2 logs kmarket-backend --err
```

### 🔍 健康检查

```bash
# 后端健康检查
curl http://localhost:8080/health

# 前端检查
curl http://localhost:3000

# 端口检查
netstat -tlnp | grep -E "8080|3000"

# 服务状态
pm2 status
```

### 🔧 故障排查

```bash
# 查看进程
pm2 list

# 查看详细信息
pm2 show kmarket-backend

# 监控面板
pm2 monit

# 重置重启计数
pm2 reset kmarket-backend

# 删除并重新启动
pm2 delete kmarket-backend
pm2 start /var/www/kmarket/KM-main/kmarket-backend/target/release/kmarket-backend --name kmarket-backend
```

### 📦 更新部署

```bash
# 拉取最新代码
cd /var/www/kmarket
git pull origin refactor/frontend-backend-separation

# 重新编译后端
cd KM-main/kmarket-backend
cargo build --release
pm2 restart kmarket-backend

# 重新构建前端
cd ../fronted
npm run build
pm2 restart kmarket-frontend

# 验证
pm2 logs --lines 20
```

### 🗑️ 回滚部署

```bash
# 查看git历史
git log --oneline -10

# 回滚到上一个提交
git checkout main
# 或回滚到特定commit
git checkout <commit-hash>

# 重新部署
pm2 restart all

# 验证
curl http://localhost:8080/health
```

---

## 📋 部署后验收清单

### 服务运行检查
- [ ] 后端服务状态: `pm2 list` 显示 `kmarket-backend: online`
- [ ] 前端服务状态: `pm2 list` 显示 `kmarket-frontend: online`
- [ ] 后端监听端口: `8080` (不是3000)
- [ ] 前端监听端口: `3000`
- [ ] PM2自动重启: `pm2 startup` 已配置

### 数据库连接检查
- [ ] 数据库连接成功: 后端日志无连接错误
- [ ] 数据库迁移完成: `sqlx migrate run` 成功
- [ ] 数据库用户权限正确

### API功能检查
- [ ] 后端健康检查: `curl http://localhost:8080/health` 返回成功
- [ ] 管理端API可访问: `/api/v1/admin/*` 端点可用
- [ ] 前端API调用成功: 浏览器Network无404错误

### 前端功能检查
- [ ] 前端页面可访问: `curl http://localhost:3000` 返回HTML
- [ ] 管理员登录成功
- [ ] 创建市场功能正常 (使用后端API,不需要MetaMask签名)
- [ ] C端用户下注正常 (使用用户钱包签名)

### CORS和网络检查
- [ ] 浏览器控制台无CORS错误
- [ ] 浏览器控制台无API 404错误
- [ ] API请求正确发往后端8080端口
- [ ] 响应头包含正确的CORS headers

### 安全检查
- [ ] 前端代码无私钥泄露: `grep -r PRIVATE_KEY` 无结果
- [ ] 后端.env配置正确: `ADMIN_PRIVATE_KEY` 已设置
- [ ] .env文件权限正确: `ls -la .env` 显示 `-rw-------`
- [ ] .env不在git仓库: `git status .env` 显示忽略
- [ ] .gitignore保护生效: `.env` 在 `.gitignore` 中

### 日志和监控检查
- [ ] 日志正常记录: `pm2 logs` 有输出
- [ ] 无频繁重启: `pm2 list` restart次数为0或很低
- [ ] 无错误日志: `pm2 logs --err` 无严重错误
- [ ] 监控面板正常: `pm2 monit` 显示正常指标

---

## 📞 技术支持

### 文档资源
- **后端部署文档**: [BACKEND-DEPLOYMENT.md](KM-main/kmarket-backend/BACKEND-DEPLOYMENT.md)
- **重构计划**: [REFACTOR-SUMMARY.md](REFACTOR-SUMMARY.md)
- **Phase 1完成报告**: [PHASE1-COMPLETED.md](PHASE1-COMPLETED.md)

### 日志位置
- **PM2日志**: `~/.pm2/logs/`
- **Systemd日志**: `/var/log/kmarket-*`
- **应用日志**: 查看各服务的日志配置

### 故障排查流程
1. 查看服务状态: `pm2 status` 或 `systemctl status`
2. 查看错误日志: `pm2 logs --err`
3. 检查端口占用: `netstat -tlnp`
4. 验证配置文件: 检查 `.env` 和 `.env.local`
5. 测试网络连接: `curl` 各端点
6. 如无法解决,收集日志并寻求支持

---

**最后更新**: 2025-11-20
**版本**: Phase 1+2+3 完成版
**维护者**: KMarket Team
