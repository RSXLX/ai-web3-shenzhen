# 🚀 KMarket 前端 Linux 部署完整指南

## 📋 目录

- [部署方案对比](#部署方案对比)
- [方案 1: PM2 部署（推荐）](#方案-1-pm2-部署推荐)
- [方案 2: Systemd 服务部署](#方案-2-systemd-服务部署)
- [方案 3: Docker 容器部署](#方案-3-docker-容器部署)
- [环境配置](#环境配置)
- [性能优化](#性能优化)
- [监控和维护](#监控和维护)
- [故障排查](#故障排查)

---

## 部署方案对比

| 方案 | 优点 | 缺点 | 适用场景 |
|------|------|------|----------|
| **PM2** | 零配置、进程管理、负载均衡、热重载 | 依赖 Node.js 环境 | ✅ 推荐，开发/生产环境 |
| **Systemd** | 系统原生、启动快、资源控制好 | 配置复杂、手动管理 | 企业级生产环境 |
| **Docker** | 环境隔离、便于迁移、版本控制 | 资源占用较高、学习成本 | 容器化环境、微服务 |

---

## 方案 1: PM2 部署（推荐）

### ✨ 特点

- ✅ **零停机重启**: 热重载不中断服务
- ✅ **负载均衡**: 自动利用多核 CPU
- ✅ **进程监控**: 崩溃自动重启
- ✅ **日志管理**: 统一日志收集
- ✅ **简单易用**: 一键部署和管理

### 📦 安装 Node.js 和 PM2

```bash
# 1. 安装 Node.js 18
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt install nodejs -y

# 验证安装
node -v  # 应该 >= v18.0.0
npm -v

# 2. 安装 PM2
sudo npm install -g pm2

# 验证安装
pm2 -v
```

### 🚀 快速部署（使用自动脚本）

```bash
# 1. 进入前端目录
cd /path/to/KM-main/fronted

# 2. 给脚本执行权限
chmod +x deploy.sh

# 3. 运行部署脚本（生产环境）
./deploy.sh production

# 或开发环境
./deploy.sh development
```

**脚本会自动完成**：
- ✅ 检查 Node.js/PM2 环境
- ✅ 安装依赖包
- ✅ 构建 Next.js 应用
- ✅ 使用 PM2 启动应用
- ✅ 配置开机自启
- ✅ 健康检查

### 📝 手动部署步骤

如果不使用脚本，可以手动执行以下步骤：

#### 步骤 1: 准备环境变量

```bash
cd /path/to/KM-main/fronted

# 复制环境变量文件
cp .env.example .env.production

# 编辑环境变量
nano .env.production
```

**重要配置项**：

```env
# API 地址（指向后端）
NEXT_PUBLIC_API_BASE_URL=https://your-domain.com/api/v1

# 区块链网络配置
NEXT_PUBLIC_SOLANA_NETWORK=mainnet-beta
NEXT_PUBLIC_SOLANA_RPC_URL=https://api.mainnet-beta.solana.com

# 数据库配置
DATABASE_URL=postgresql://kmarket_user:password@localhost:5432/kmarket

# 环境
NODE_ENV=production
```

#### 步骤 2: 安装依赖和构建

```bash
# 安装依赖
npm ci --production=false

# 构建生产版本
NEXT_PUBLIC_API_BASE_URL=http://a.kmarket.xyz/api/v1 npm run build

# 验证构建
ls -la .next/
```

#### 步骤 3: 使用 PM2 启动

**方法 A: 使用 ecosystem.config.js（推荐）**

```bash
# 生产环境
pm2 start ecosystem.config.js --env production

# 开发环境
pm2 start ecosystem.config.js --env development
```

**方法 B: 直接启动**

```bash
# 集群模式（利用所有 CPU 核心）
pm2 start npm --name "kmarket-frontend" -i max -- start

# 单实例模式
pm2 start npm --name "kmarket-frontend" -- start
```

#### 步骤 4: 配置开机自启

```bash
# 生成启动脚本
pm2 startup

# 复制输出的命令并执行（类似下面的格式）
# sudo env PATH=$PATH:/usr/bin pm2 startup systemd -u your-user --hp /home/your-user

# 保存 PM2 进程列表
pm2 save
```

### 🎛️ PM2 常用命令

```bash
# 查看所有进程
pm2 list

# 查看详细状态
pm2 status kmarket-frontend

# 实时监控
pm2 monit

# 查看日志
pm2 logs kmarket-frontend
pm2 logs kmarket-frontend --lines 100

# 重启应用
pm2 restart kmarket-frontend

# 重载应用（零停机）
pm2 reload kmarket-frontend

# 停止应用
pm2 stop kmarket-frontend

# 删除应用
pm2 delete kmarket-frontend

# 清空日志
pm2 flush
```

### 📊 PM2 监控和管理

```bash
# 实时监控 CPU、内存
pm2 monit

# 查看详细信息
pm2 show kmarket-frontend

# 查看进程资源使用
pm2 describe kmarket-frontend

# PM2 Web 界面（可选）
pm2-runtime install pm2-server-monit
```

---

## 方案 2: Systemd 服务部署

### 📄 创建 Systemd 服务

```bash
# 1. 创建日志目录
sudo mkdir -p /var/log/kmarket-frontend
sudo chown www-data:www-data /var/log/kmarket-frontend

# 2. 复制服务文件
sudo cp kmarket-frontend.service /etc/systemd/system/

# 3. 编辑服务文件（修改路径）
sudo nano /etc/systemd/system/kmarket-frontend.service
```

**修改以下路径**：
- `WorkingDirectory`: 实际的前端目录路径
- `EnvironmentFile`: .env 文件路径

```bash
# 4. 重新加载 systemd
sudo systemctl daemon-reload

# 5. 启用服务
sudo systemctl enable kmarket-frontend

# 6. 启动服务
sudo systemctl start kmarket-frontend

# 7. 检查状态
sudo systemctl status kmarket-frontend
```

### 🎛️ Systemd 服务管理

```bash
# 启动服务
sudo systemctl start kmarket-frontend

# 停止服务
sudo systemctl stop kmarket-frontend

# 重启服务
sudo systemctl restart kmarket-frontend

# 重新加载配置
sudo systemctl reload kmarket-frontend

# 查看状态
sudo systemctl status kmarket-frontend

# 查看日志
sudo journalctl -u kmarket-frontend -f

# 查看最近 100 行日志
sudo journalctl -u kmarket-frontend -n 100

# 禁用服务
sudo systemctl disable kmarket-frontend
```

---

## 方案 3: Docker 容器部署

### 📦 创建 Dockerfile

```dockerfile
# Dockerfile
FROM node:18-alpine AS base

# 依赖安装阶段
FROM base AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

# 构建阶段
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

ENV NEXT_TELEMETRY_DISABLED 1
RUN npm run build

# 生产运行阶段
FROM base AS runner
WORKDIR /app

ENV NODE_ENV production
ENV NEXT_TELEMETRY_DISABLED 1

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs

EXPOSE 3000

ENV PORT 3000

CMD ["node", "server.js"]
```

### 🐳 Docker Compose 配置

```yaml
# docker-compose.yml
version: '3.8'

services:
  frontend:
    build:
      context: .
      dockerfile: Dockerfile
    container_name: kmarket-frontend
    restart: unless-stopped
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
      - NEXT_PUBLIC_API_BASE_URL=http://backend:8080/api/v1
    env_file:
      - .env.production
    volumes:
      - ./logs:/app/logs
    networks:
      - kmarket-network
    depends_on:
      - backend

  backend:
    # 后端配置...
    networks:
      - kmarket-network

networks:
  kmarket-network:
    driver: bridge
```

### 🚀 Docker 部署命令

```bash
# 构建镜像
docker build -t kmarket-frontend .

# 运行容器
docker run -d \
  --name kmarket-frontend \
  -p 3000:3000 \
  --env-file .env.production \
  --restart unless-stopped \
  kmarket-frontend

# 使用 Docker Compose
docker-compose up -d

# 查看日志
docker logs -f kmarket-frontend

# 停止容器
docker stop kmarket-frontend

# 重启容器
docker restart kmarket-frontend

# 删除容器
docker rm kmarket-frontend
```

---

## 环境配置

### 📝 生产环境配置 (.env.production)

```env
# ==================== 核心配置 ====================

# 环境
NODE_ENV=production

# API 配置
NEXT_PUBLIC_API_BASE_URL=https://your-domain.com/api/v1
NEXT_PUBLIC_API_DEBUG=false

# ==================== 区块链配置 ====================

# Solana 网络
NEXT_PUBLIC_SOLANA_NETWORK=mainnet-beta
NEXT_PUBLIC_SOLANA_RPC_URL=https://api.mainnet-beta.solana.com

# EVM 网络
NEXT_PUBLIC_EVM_NETWORK=bsc
NEXT_PUBLIC_BSC_MARKET_ADDR=0x...
NEXT_PUBLIC_KMARK_ADDR=0x...

# Wallet Connect
NEXT_PUBLIC_WC_PROJECT_ID=your_walletconnect_project_id

# ==================== 数据库配置 ====================

DATABASE_URL=postgresql://kmarket_user:secure_password@localhost:5432/kmarket

# Redis（可选）
REDIS_URL=redis://localhost:6379

# ==================== 日志配置 ====================

LOG_LEVEL=info
LOG_FILE_PATH=./logs/app.log

# ==================== 安全配置 ====================

API_SECRET_KEY=your-very-secure-secret-key-here
CORS_ORIGINS=https://your-domain.com

# ==================== 功能开关 ====================

EVENT_LISTENER_ENABLED=true
NEXT_PUBLIC_DISABLE_LEDGER=false

# ==================== 第三方服务 ====================

NEXT_PUBLIC_ALCHEMY_API_KEY=your_alchemy_api_key
CRAWLER_API_KEY=your_crawler_api_key
```

### 🔒 环境变量安全建议

```bash
# 1. 设置文件权限
chmod 600 .env.production

# 2. 不要提交到 Git
echo ".env.production" >> .gitignore

# 3. 使用环境变量管理工具（可选）
# - dotenv-vault
# - AWS Secrets Manager
# - HashiCorp Vault
```

---

## 性能优化

### ⚡ Next.js 构建优化

#### 1. 启用 standalone 输出

```javascript
// next.config.js
module.exports = {
  output: 'standalone',  // 减少生产构建大小

  // 图片优化
  images: {
    domains: ['your-cdn-domain.com'],
    minimumCacheTTL: 60,
  },

  // 压缩
  compress: true,

  // 生产环境优化
  swcMinify: true,

  // 实验性功能
  experimental: {
    optimizeCss: true,
    optimizePackageImports: ['lodash', 'date-fns'],
  },
};
```

#### 2. 代码分割和懒加载

```javascript
// 动态导入组件
import dynamic from 'next/dynamic';

const HeavyComponent = dynamic(() => import('@/components/HeavyComponent'), {
  loading: () => <p>Loading...</p>,
  ssr: false,  // 禁用服务端渲染（如果不需要）
});
```

#### 3. 静态资源优化

```bash
# 使用 CDN 加速静态资源
# Nginx 配置
location /_next/static/ {
    proxy_cache_valid 200 1y;
    add_header Cache-Control "public, immutable";
}
```

### 📊 PM2 集群优化

```javascript
// ecosystem.config.js
module.exports = {
  apps: [{
    name: 'kmarket-frontend',
    script: 'npm',
    args: 'start',

    // 使用所有 CPU 核心
    instances: 'max',
    exec_mode: 'cluster',

    // 内存限制
    max_memory_restart: '1G',

    // 优雅关闭
    kill_timeout: 5000,
    wait_ready: true,
  }]
};
```

### 🗜️ Gzip/Brotli 压缩

**Nginx 配置**：

```nginx
# /etc/nginx/sites-available/kmarket

# Gzip 压缩
gzip on;
gzip_vary on;
gzip_proxied any;
gzip_comp_level 6;
gzip_types
    text/plain
    text/css
    text/xml
    text/javascript
    application/json
    application/javascript
    application/xml+rss
    application/rss+xml
    font/truetype
    font/opentype
    application/vnd.ms-fontobject
    image/svg+xml;

# Brotli 压缩（需要安装 nginx-module-brotli）
# brotli on;
# brotli_comp_level 6;
# brotli_types text/plain text/css application/json application/javascript text/xml application/xml;
```

---

## 监控和维护

### 📈 应用监控

#### 1. PM2 监控

```bash
# 实时监控
pm2 monit

# 安装 PM2 Plus（高级监控）
pm2 install pm2-logrotate
pm2 set pm2-logrotate:max_size 10M
pm2 set pm2-logrotate:retain 30
```

#### 2. 日志管理

```bash
# 创建日志目录
mkdir -p logs

# 日志轮转配置
cat > /etc/logrotate.d/kmarket-frontend << EOF
/var/www/kmarket/KM-main/fronted/logs/*.log {
    daily
    missingok
    rotate 30
    compress
    delaycompress
    notifempty
    create 0640 www-data www-data
    sharedscripts
    postrotate
        pm2 reloadLogs
    endscript
}
EOF
```

#### 3. 健康检查

```bash
# 创建健康检查脚本
cat > ~/health-check.sh << 'EOF'
#!/bin/bash

URL="http://localhost:3000"
RESPONSE=$(curl -s -o /dev/null -w "%{http_code}" $URL)

if [ $RESPONSE -eq 200 ]; then
    echo "✅ Frontend is healthy (HTTP $RESPONSE)"
    exit 0
else
    echo "❌ Frontend is down (HTTP $RESPONSE)"
    # 自动重启
    pm2 restart kmarket-frontend
    exit 1
fi
EOF

chmod +x ~/health-check.sh

# 添加到 cron（每 5 分钟检查一次）
(crontab -l 2>/dev/null; echo "*/5 * * * * ~/health-check.sh >> /var/log/health-check.log 2>&1") | crontab -
```

### 📊 性能监控

```bash
# 安装 Clinic.js（Node.js 性能分析）
npm install -g clinic

# 性能分析
clinic doctor -- npm start

# 火焰图分析
clinic flame -- npm start

# 气泡图分析
clinic bubbleprof -- npm start
```

---

## 故障排查

### ⚠️ 常见问题

#### 1. 端口被占用

```bash
# 检查 3000 端口
sudo lsof -i :3000

# 或者
sudo netstat -tulpn | grep :3000

# 杀死进程
sudo kill -9 <PID>
```

#### 2. 构建失败

```bash
# 清理缓存
npm cache clean --force
rm -rf node_modules package-lock.json .next

# 重新安装和构建
npm install
npm run build
```

#### 3. 内存不足

```bash
# 增加 Node.js 内存限制
NODE_OPTIONS="--max-old-space-size=4096" npm run build

# PM2 内存限制
pm2 restart kmarket-frontend --max-memory-restart 2G
```

#### 4. PM2 进程崩溃

```bash
# 查看错误日志
pm2 logs kmarket-frontend --err

# 重置进程
pm2 delete kmarket-frontend
pm2 start ecosystem.config.js --env production

# 检查错误次数
pm2 describe kmarket-frontend
```

#### 5. 环境变量未生效

```bash
# 检查环境变量
pm2 env 0  # 0 是进程 ID

# 重新加载环境变量
pm2 restart kmarket-frontend --update-env
```

### 🔍 调试模式

```bash
# 开启 Next.js 调试
DEBUG=* npm run dev

# 开启 PM2 调试
pm2 start npm --name "kmarket-frontend" -- start --node-args="--inspect"

# Chrome DevTools 连接
chrome://inspect
```

---

## 🔄 更新和回滚

### 更新应用

```bash
# 1. 拉取最新代码
cd /var/www/kmarket/KM-main/fronted
git pull origin main

# 2. 安装新依赖
npm install

# 3. 构建新版本
npm run build

# 4. 零停机重启
pm2 reload kmarket-frontend

# 或使用部署脚本
./deploy.sh production
```

### 快速回滚

```bash
# PM2 会自动备份 .next 目录
# 如果部署失败，脚本会自动恢复备份

# 手动回滚到上一个 Git 版本
git log --oneline -5
git checkout <commit-hash>
npm install
npm run build
pm2 reload kmarket-frontend
```

---

## 📝 部署检查清单

### 部署前

- [ ] Node.js >= 18 已安装
- [ ] PM2 已安装和配置
- [ ] 环境变量文件已配置
- [ ] 数据库连接已测试
- [ ] 防火墙规则已设置
- [ ] Nginx 反向代理已配置
- [ ] SSL 证书已安装（生产环境）

### 部署后

- [ ] 应用成功启动（`pm2 status`）
- [ ] 健康检查通过（`curl localhost:3000`）
- [ ] 日志正常（`pm2 logs`）
- [ ] API 连接正常
- [ ] 区块链连接正常
- [ ] 前端页面可访问
- [ ] 开机自启已配置（`pm2 startup`）

---

## 🔗 相关资源

- [Next.js 部署文档](https://nextjs.org/docs/deployment)
- [PM2 官方文档](https://pm2.keymetrics.io/docs)
- [Node.js 最佳实践](https://github.com/goldbergyoni/nodebestpractices)
- [Nginx 配置指南](https://nginx.org/en/docs/)

---

## 💡 最佳实践

1. ✅ **使用 PM2 集群模式** - 充分利用多核 CPU
2. ✅ **配置健康检查** - 自动检测和恢复故障
3. ✅ **日志轮转** - 防止日志文件过大
4. ✅ **监控内存使用** - 设置内存限制和自动重启
5. ✅ **零停机部署** - 使用 `pm2 reload` 而不是 `restart`
6. ✅ **环境变量管理** - 使用 `.env` 文件管理配置
7. ✅ **定期备份** - 备份代码、数据库和配置
8. ✅ **性能优化** - 启用压缩、缓存、CDN
9. ✅ **安全加固** - 更新依赖、限制权限、使用 HTTPS
10. ✅ **文档维护** - 记录配置和部署流程

---

## 🚀 快速开始

```bash
# 完整部署流程（5 分钟）
cd /var/www/kmarket/KM-main/fronted
chmod +x deploy.sh
./deploy.sh production

# 就这么简单！🎉
```
