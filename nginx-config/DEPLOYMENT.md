# KMarket 部署指南

## 📋 部署架构

```
用户请求
    ↓
Nginx (80/443)
    ↓
    ├── /api/*     → Backend (Rust Actix-web) :8080
    └── /*         → Frontend (Next.js) :3000
```

## 🔧 前置准备

### 1. 系统要求
- Ubuntu 20.04+ / Debian 11+
- Nginx 1.18+
- Node.js 18+ & npm
- Rust 1.70+
- PostgreSQL 14+
- Redis (可选)

### 2. 安装依赖

```bash
# 更新系统
sudo apt update && sudo apt upgrade -y

# 安装 Nginx
sudo apt install nginx -y

# 安装 Node.js 18
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt install nodejs -y

# 安装 Rust
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source $HOME/.cargo/env

# 安装 PostgreSQL
sudo apt install postgresql postgresql-contrib -y

# 安装 Redis (可选)
sudo apt install redis-server -y
```

## 📦 后端部署

### 1. 配置后端环境

```bash
cd KM-main/kmarket-backend

# 创建 .env 文件
cp .env.example .env

# 编辑配置（重要：修改端口为 8080）
nano .env
```

**.env 配置**:
```env
DATABASE_URL=postgresql://postgres:your_password@localhost:5432/kmarket
SERVER_ADDR=0.0.0.0:8080
```

### 2. 数据库初始化

```bash
# 创建数据库
sudo -u postgres psql
CREATE DATABASE kmarket;
CREATE USER kmarket_user WITH PASSWORD 'your_secure_password';
GRANT ALL PRIVILEGES ON DATABASE kmarket TO kmarket_user;
\q

# 运行数据库迁移
cd KM-main/kmarket-backend
cargo install sqlx-cli --no-default-features --features postgres
sqlx migrate run
```

### 3. 构建和运行后端

```bash
# 构建生产版本
cargo build --release

# 创建 systemd 服务
sudo nano /etc/systemd/system/kmarket-backend.service
```

**kmarket-backend.service**:
```ini
[Unit]
Description=KMarket Backend Service
After=network.target postgresql.service

[Service]
Type=simple
User=www-data
WorkingDirectory=/path/to/KM-main/kmarket-backend
Environment="DATABASE_URL=postgresql://kmarket_user:your_password@localhost:5432/kmarket"
Environment="SERVER_ADDR=0.0.0.0:8080"
ExecStart=/path/to/KM-main/kmarket-backend/target/release/kmarket-backend
Restart=on-failure
RestartSec=5s

[Install]
WantedBy=multi-user.target
```

```bash
# 启动后端服务
sudo systemctl daemon-reload
sudo systemctl enable kmarket-backend
sudo systemctl start kmarket-backend
sudo systemctl status kmarket-backend
```

## 🎨 前端部署

### 1. 配置前端环境

```bash
cd KM-main/fronted

# 安装依赖
npm install

# 创建 .env.production 文件
cp .env.example .env.production

# 编辑生产环境配置
nano .env.production
```

**.env.production 关键配置**:
```env
# API 配置 - 指向本地后端
NEXT_PUBLIC_API_BASE_URL=http://localhost:8080/api/v1

# 或者使用域名（配置 Nginx 后）
# NEXT_PUBLIC_API_BASE_URL=https://kmarket.example.com/api/v1

# 其他配置保持不变...
NEXT_PUBLIC_SOLANA_NETWORK=devnet
NEXT_PUBLIC_SOLANA_RPC_URL=https://devnet.helius-rpc.com/?api-key=your_key
DATABASE_URL=postgresql://kmarket_user:your_password@localhost:5432/kmarket
```

### 2. 构建前端

```bash
# 构建生产版本
npm run build

# 使用 PM2 管理前端进程
sudo npm install -g pm2

# 启动前端
pm2 start npm --name "kmarket-frontend" -- start

# 设置开机自启
pm2 startup
pm2 save
```

## 🌐 Nginx 配置

### 1. 部署 Nginx 配置文件

```bash
# 复制配置文件到 Nginx 目录
sudo cp /path/to/nginx-config/kmarket /etc/nginx/sites-available/kmarket

# 编辑配置文件（修改域名）
sudo nano /etc/nginx/sites-available/kmarket

# 修改这行：
# server_name kmarket.example.com www.kmarket.example.com;
# 改为你的实际域名或服务器 IP

# 创建软链接
sudo ln -s /etc/nginx/sites-available/kmarket /etc/nginx/sites-enabled/

# 删除默认配置（可选）
sudo rm /etc/nginx/sites-enabled/default
```

### 2. 测试和重启 Nginx

```bash
# 测试配置文件
sudo nginx -t

# 重启 Nginx
sudo systemctl restart nginx

# 检查状态
sudo systemctl status nginx
```

## 🔐 HTTPS 配置 (Let's Encrypt)

### 1. 安装 Certbot

```bash
sudo apt install certbot python3-certbot-nginx -y
```

### 2. 获取 SSL 证书

```bash
# 自动配置 HTTPS
sudo certbot --nginx -d kmarket.example.com -d www.kmarket.example.com

# 或手动获取证书
sudo certbot certonly --nginx -d kmarket.example.com -d www.kmarket.example.com
```

### 3. 启用 Nginx 配置中的 HTTPS 部分

```bash
sudo nano /etc/nginx/sites-available/kmarket

# 取消 HTTPS server 块的注释
# 取消 HTTP 重定向的注释

# 重启 Nginx
sudo nginx -t
sudo systemctl reload nginx
```

### 4. 自动续期

```bash
# 测试续期
sudo certbot renew --dry-run

# Certbot 会自动添加 cron 任务，无需手动配置
```

## ✅ 验证部署

### 1. 检查服务状态

```bash
# 检查后端
sudo systemctl status kmarket-backend
curl http://localhost:8080/health

# 检查前端
pm2 status
curl http://localhost:3000

# 检查 Nginx
sudo systemctl status nginx
```

### 2. 测试端点

```bash
# 测试健康检查
curl http://your-domain.com/health

# 测试 API（替换为实际的 API 端点）
curl http://your-domain.com/api/v1/status

# 测试前端
curl http://your-domain.com
```

### 3. 浏览器测试

打开浏览器访问：
- `http://your-domain.com` - 前端页面
- `http://your-domain.com/api/v1/...` - API 端点

## 📊 日志管理

### 查看日志

```bash
# Nginx 日志
sudo tail -f /var/log/nginx/kmarket-access.log
sudo tail -f /var/log/nginx/kmarket-error.log

# 后端日志
sudo journalctl -u kmarket-backend -f

# 前端日志
pm2 logs kmarket-frontend
```

## 🔧 常见问题排查

### 1. 502 Bad Gateway

```bash
# 检查后端是否运行
sudo systemctl status kmarket-backend

# 检查端口占用
sudo netstat -tulpn | grep 8080
sudo netstat -tulpn | grep 3000

# 检查防火墙
sudo ufw status
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
```

### 2. CORS 错误

确保后端 CORS 配置正确：
- 检查 `kmarket-backend` 的 CORS 配置
- 确保允许的源包含你的域名

### 3. 静态资源加载失败

```bash
# 检查 Next.js 构建输出
ls -la KM-main/fronted/.next/

# 重新构建
cd KM-main/fronted
npm run build
pm2 restart kmarket-frontend
```

### 4. 数据库连接失败

```bash
# 检查 PostgreSQL 状态
sudo systemctl status postgresql

# 测试数据库连接
psql -U kmarket_user -d kmarket -h localhost

# 检查连接字符串
echo $DATABASE_URL
```

## 🚀 性能优化

### 1. Nginx 缓存配置

编辑 [/etc/nginx/sites-available/kmarket](kmarket:1-200) 添加缓存：

```nginx
# 在 http 块中添加
proxy_cache_path /var/cache/nginx levels=1:2 keys_zone=api_cache:10m max_size=100m inactive=60m;

# 在 location /api/ 中添加
proxy_cache api_cache;
proxy_cache_valid 200 5m;
proxy_cache_key "$scheme$request_method$host$request_uri";
```

### 2. Gzip 压缩

```nginx
# 在 server 块中添加
gzip on;
gzip_vary on;
gzip_proxied any;
gzip_comp_level 6;
gzip_types text/plain text/css text/xml text/javascript application/json application/javascript application/xml+rss;
```

### 3. PM2 集群模式

```bash
# 使用多进程
pm2 start npm --name "kmarket-frontend" -i max -- start
pm2 save
```

## 🔄 更新部署

### 更新后端

```bash
cd KM-main/kmarket-backend
git pull
cargo build --release
sudo systemctl restart kmarket-backend
```

### 更新前端

```bash
cd KM-main/fronted
git pull
npm install
npm run build
pm2 restart kmarket-frontend
```

## 🛡️ 安全建议

1. **修改默认密码**: 所有数据库和服务密码
2. **启用防火墙**: 只开放必要端口 (80, 443)
3. **定期更新**: 系统和依赖包
4. **备份数据**: 定期备份数据库
5. **监控日志**: 使用日志监控工具
6. **限流配置**: Nginx 限流防止 DDoS

```nginx
# Nginx 限流配置
limit_req_zone $binary_remote_addr zone=api_limit:10m rate=10r/s;

location /api/ {
    limit_req zone=api_limit burst=20 nodelay;
    # ... 其他配置
}
```

## 📞 支持

如遇问题，请检查：
1. 服务日志 (Nginx, Backend, Frontend)
2. 系统资源使用情况 (`htop`, `df -h`)
3. 网络连接 (`netstat`, `ss`)
4. 防火墙规则 (`ufw status`)
