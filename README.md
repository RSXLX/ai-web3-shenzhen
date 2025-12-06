# KMarket - 去中心化预测市场平台

> 基于 BSC (Binance Smart Chain) 的去中心化预测市场平台
>
> **作者**: Sue
> **GitHub**: https://github.com/Im-Sue/
> **TG**: @Sue_muyu

---

## 📋 目录

- [项目简介](#项目简介)
- [用户旅程图](#用户旅程图)
- [架构说明](#架构说明)
- [开源依赖](#开源依赖)
- [部署说明](#部署说明)
- [快速开始](#快速开始)
- [功能特性](#功能特性)
- [技术栈](#技术栈)
- [项目结构](#项目结构)
- [贡献指南](#贡献指南)
- [许可证](#许可证)

---

## 🎯 项目简介

KMarket 是一个基于 BSC 的去中心化预测市场平台,允许用户对各种事件进行预测和交易。平台采用前后端分离架构,使用智能合约管理市场逻辑,提供安全、透明、高效的预测市场体验。

### 核心特性

- ✅ **去中心化治理**: 基于智能合约的市场管理
- ✅ **安全可靠**: 管理员私钥后端隔离,多重安全保障
- ✅ **高性能**: Rust 后端 + Next.js 前端,优化的网络架构
- ✅ **用户友好**: 直观的 UI/UX,支持主流钱包连接
- ✅ **多链支持**: 当前支持 BSC,架构可扩展至其他链

---

## 🗺️ 用户旅程图

### 普通用户流程

```
┌─────────────────────────────────────────────────────────────────┐
│                       普通用户旅程                                │
└─────────────────────────────────────────────────────────────────┘

  1. 访问平台                2. 连接钱包              3. 浏览市场
     │                          │                        │
     ├─> 打开网站              ├─> MetaMask            ├─> 查看活跃市场
     └─> 浏览首页              ├─> WalletConnect       ├─> 筛选分类
                               └─> 其他钱包            └─> 查看详情
                                    │
                                    ↓
  4. 参与预测                5. 下注操作              6. 查看结果
     │                          │                        │
     ├─> 选择预测选项          ├─> 输入金额            ├─> 等待结算
     ├─> 查看赔率              ├─> 钱包签名            ├─> 查看收益
     └─> 确认下注              └─> 交易确认            └─> 领取奖励
                                    │
                                    ↓
  7. 个人中心                8. 交易历史              9. 资产管理
     │                          │                        │
     ├─> 查看持仓              ├─> 查看记录            ├─> 查看余额
     ├─> 管理订单              ├─> 下载报表            ├─> 提现资金
     └─> 个人统计              └─> 分析收益            └─> 管理钱包
```

### 管理员流程

```
┌─────────────────────────────────────────────────────────────────┐
│                       管理员旅程                                  │
└─────────────────────────────────────────────────────────────────┘

  1. 登录系统                2. 创建市场              3. 市场管理
     │                          │                        │
     ├─> 管理员登录            ├─> 填写市场信息        ├─> 查看市场列表
     ├─> JWT 认证              ├─> 设置预测选项        ├─> 修改市场状态
     └─> 访问控制台            ├─> 配置时间参数        └─> 管理市场参数
                               └─> 后端签名部署
                                    │
                                    ↓
  4. 结算市场                5. 数据分析              6. 系统维护
     │                          │                        │
     ├─> 选择市场              ├─> 交易统计            ├─> 系统配置
     ├─> 确认结果              ├─> 用户分析            ├─> 日志查看
     ├─> 后端执行结算          ├─> 财务报表            └─> 性能监控
     └─> 分配奖励              └─> 数据导出
```

### 技术交互流程

```
┌─────────────────────────────────────────────────────────────────┐
│                    系统交互流程                                   │
└─────────────────────────────────────────────────────────────────┘

用户下注流程 (C端):
  浏览器 → 前端 → 用户钱包签名 → BSC 智能合约 → 链上存储
     │                                              │
     └──────── 查询余额 ←──────────────────────────┘

管理员创建市场流程 (B端):
  浏览器 → 前端 → 后端 API (JWT) → 后端私钥签名 → BSC 智能合约
                    ↓
              数据库存储元数据

市场结算流程:
  管理员触发 → 后端 API → 后端签名 → 智能合约结算 → 奖励分配
                  ↓
            更新数据库状态
```

---

## 🏗️ 架构说明

### 系统架构图

```
┌──────────────────────────────────────────────────────────────────┐
│                         系统架构                                   │
└──────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│                        浏览器客户端                               │
├──────────────────────┬──────────────────────────────────────────┤
│   C端用户界面        │        B端管理界面                         │
│   ├─ 市场列表        │        ├─ 市场管理                         │
│   ├─ 下注 (钱包)     │        ├─ 创建市场 (后端)                  │
│   └─ 领取奖励        │        └─ 结算市场 (后端)                  │
└──────┬───────────────┴──────────────┬───────────────────────────┘
       │                              │
       │ WebSocket/HTTP               │ HTTP + JWT
       │                              │
┌──────▼──────────────────────────────▼───────────────────────────┐
│                   Next.js 前端应用 (3000)                         │
├─────────────────────────────────────────────────────────────────┤
│  ├─ React 18 组件                                                │
│  ├─ TailwindCSS 样式                                             │
│  ├─ Web3 集成 (wagmi + viem)                                    │
│  ├─ API 客户端                                                   │
│  └─ 状态管理 (React Query)                                       │
└──────┬──────────────────────────────────────────────────────────┘
       │
       │ HTTP API Calls
       │
┌──────▼──────────────────────────────────────────────────────────┐
│                   Rust 后端服务 (8080)                            │
├─────────────────────────────────────────────────────────────────┤
│  ├─ Actix-web Web 框架                                          │
│  ├─ JWT 认证中间件                                               │
│  ├─ CORS 安全配置                                                │
│  ├─ Public API (无需认证)                                        │
│  │   └─ /api/v1/markets (查询市场)                              │
│  └─ Admin API (需要 JWT)                                         │
│      ├─ /api/v1/admin/onchain/markets/create                   │
│      ├─ /api/v1/admin/onchain/markets/{id}/settle              │
│      └─ 其他管理端点                                             │
└──────┬────────────────────────┬─────────────────────────────────┘
       │                        │
       │ PostgreSQL             │ Ethers.rs
       │                        │
┌──────▼────────────┐   ┌───────▼─────────────────────────────────┐
│   PostgreSQL      │   │       BSC 区块链                         │
│   数据库          │   ├──────────────────────────────────────────┤
├───────────────────┤   │  智能合约层                              │
│ ├─ 市场元数据     │   │  ├─ KMARKToken.sol (BEP-20)             │
│ ├─ 用户数据       │   │  │   └─ 平台代币合约                     │
│ ├─ 订单记录       │   │  └─ PredictionMarket.sol                │
│ └─ 统计数据       │   │      ├─ 市场创建/管理                    │
│                   │   │      ├─ 下注逻辑                         │
│                   │   │      ├─ 结算分配                         │
│                   │   │      └─ 手续费管理                       │
└───────────────────┘   └─────────────────────────────────────────┘
```

### 架构设计原则

#### 1. 前后端分离

**设计理念**:
- ✅ 前端 = 纯 UI 展示层,无业务逻辑
- ✅ 后端 = 业务逻辑 + 合约交互 + 数据管理
- ✅ 智能合约 = 核心资产和状态管理

**优势**:
- 清晰的职责划分
- 独立的开发和部署
- 更好的可维护性
- 提升安全性

#### 2. 私钥隔离

**安全架构**:
```
管理员操作:
  前端界面 → 后端 API (JWT 认证) → 后端使用私钥签名 → 链上执行
  ✅ 私钥仅存在于后端服务器
  ✅ 前端无法接触敏感私钥

用户操作:
  前端界面 → 用户钱包 → 用户私钥签名 → 链上执行
  ✅ 用户完全控制自己的资产
  ✅ 平台无法触及用户私钥
```

**关键特性**:
- 管理员私钥 (`ADMIN_PRIVATE_KEY`) 仅配置在后端 `.env`
- 前端代码中无任何私钥或敏感信息
- JWT token 认证确保管理端 API 安全
- CORS 配置限制前端域名访问

#### 3. 高性能优化

**网络优化**:
```
优化前 (有代理):
  浏览器 → Next.js API Route → Rust Backend
  延迟: ~50-100ms (多一跳)

优化后 (直连):
  浏览器 → Rust Backend (CORS)
  延迟: ~20-30ms
```

**性能指标**:
- API 响应时间: < 50ms (P95)
- 页面加载时间: < 2s (首屏)
- 数据库查询: < 10ms (索引优化)
- 链上交易确认: ~3s (BSC 出块时间)

#### 4. 可扩展性设计

**水平扩展**:
- 后端无状态设计,支持多实例部署
- 数据库读写分离,支持主从复制
- 前端静态资源 CDN 加速

**垂直扩展**:
- 数据库连接池优化
- Redis 缓存热点数据
- 异步任务队列处理

---

## 📦 开源依赖

### 智能合约依赖

| 依赖 | 版本 | 用途 | 许可证 |
|------|------|------|--------|
| **OpenZeppelin Contracts** | ^5.0.0 | ERC20 标准实现、访问控制、安全工具 | MIT |
| **Hardhat** | ^2.19.0 | 智能合约开发框架、测试、部署 | MIT |
| **Hardhat Toolbox** | ^4.0.0 | Hardhat 插件集合 | MIT |
| **Hardhat Upgrades** | ^3.0.0 | 合约升级插件 | MIT |

### 后端依赖 (Rust)

| 依赖 | 版本 | 用途 | 许可证 |
|------|------|------|--------|
| **actix-web** | 4.4 | Web 框架 | MIT/Apache-2.0 |
| **actix-cors** | 0.7 | CORS 中间件 | MIT/Apache-2.0 |
| **tokio** | 1.35 | 异步运行时 | MIT |
| **sqlx** | 0.7 | PostgreSQL 数据库驱动 | MIT/Apache-2.0 |
| **serde** | 1.0 | 序列化/反序列化 | MIT/Apache-2.0 |
| **ethers** | 2.0 | 以太坊交互库 | MIT/Apache-2.0 |
| **jsonwebtoken** | 9 | JWT 认证 | MIT |
| **argon2** | 0.5 | 密码哈希 | MIT/Apache-2.0 |
| **tracing** | 0.1 | 日志追踪 | MIT |
| **chrono** | 0.4 | 时间处理 | MIT/Apache-2.0 |
| **uuid** | 1.6 | UUID 生成 | MIT/Apache-2.0 |
| **reqwest** | 0.11 | HTTP 客户端 | MIT/Apache-2.0 |
| **dotenv** | 0.15 | 环境变量管理 | MIT |

### 前端依赖 (Next.js)

| 依赖 | 版本 | 用途 | 许可证 |
|------|------|------|--------|
| **next** | ^14.2.32 | React 全栈框架 | MIT |
| **react** | ^18.3.1 | UI 框架 | MIT |
| **wagmi** | ^2.19.4 | Web3 React Hooks | MIT |
| **viem** | ^2.38.6 | 以太坊工具库 | MIT |
| **@tanstack/react-query** | ^5.8.4 | 数据获取和状态管理 | MIT |
| **tailwindcss** | ^3.3.6 | CSS 框架 | MIT |
| **axios** | ^1.6.2 | HTTP 客户端 | MIT |
| **framer-motion** | ^10.16.16 | 动画库 | MIT |
| **recharts** | ^3.3.0 | 图表库 | MIT |
| **lucide-react** | ^0.294.0 | 图标库 | ISC |
| **date-fns** | ^2.30.0 | 日期处理 | MIT |
| **react-hot-toast** | ^2.6.0 | 消息提示 | MIT |
| **next-auth** | ^4.24.13 | 认证 | ISC |
| **antd** | ^5.28.1 | UI 组件库 | MIT |
| **@radix-ui/*** | 各版本 | 无障碍组件库 | MIT |

### 开发工具依赖

| 工具 | 版本 | 用途 | 许可证 |
|------|------|------|--------|
| **TypeScript** | ^5.3.2 | 类型安全 | Apache-2.0 |
| **ESLint** | ^8.55.0 | 代码检查 | MIT |
| **Playwright** | ^1.56.1 | E2E 测试 | Apache-2.0 |
| **Vitest** | ^4.0.8 | 单元测试 | MIT |
| **Storybook** | ^8.6.14 | 组件开发 | MIT |
| **PM2** | latest | 进程管理 | AGPL-3.0 |

### 完整依赖列表

详细的依赖配置请参考:
- 智能合约: [`contracts/package.json`](contracts/package.json)
- 后端: [`KM-main/kmarket-backend/Cargo.toml`](KM-main/kmarket-backend/Cargo.toml)
- 前端: [`KM-main/fronted/package.json`](KM-main/fronted/package.json)

---

## 🚀 部署说明

### 环境要求

#### 系统要求
- **操作系统**: Ubuntu 20.04+ / Debian 11+ / CentOS 8+ / Windows 10+ (WSL)
- **内存**: 最少 2GB RAM (推荐 4GB+)
- **磁盘**: 最少 5GB 可用空间
- **网络**: 稳定的互联网连接

#### 软件依赖
- **Node.js**: 18.0.0 或更高版本
- **Rust**: 1.70.0 或更高版本
- **PostgreSQL**: 12.0 或更高版本
- **Git**: 2.x 或更高版本
- **PM2**: 最新版本 (可选,用于进程管理)

### 部署步骤

#### 1. 克隆代码仓库

```bash
# 克隆项目
git clone https://github.com/your-repo/KMarket.git
cd KMarket

# 切换到生产分支 (如果使用重构分支)
git checkout refactor/frontend-backend-separation
```

#### 2. 部署智能合约

```bash
# 进入合约目录
cd contracts

# 安装依赖
npm install

# 配置环境变量
cp .env.example .env
nano .env
# 配置以下参数:
# - BSC_TESTNET_RPC_URL: BSC 测试网 RPC URL
# - BSC_MAINNET_RPC_URL: BSC 主网 RPC URL
# - PRIVATE_KEY: 部署者私钥
# - BSCSCAN_API_KEY: BSCScan API Key (用于验证合约)

# 编译合约
npm run compile

# 运行测试
npm run test

# 部署到 BSC 测试网
npm run deploy:testnet

# 验证合约
npm run verify:testnet

# 记录合约地址
# - KMARKToken 地址: 0x...
# - PredictionMarket 地址: 0x...
```

#### 3. 配置并部署后端

```bash
# 进入后端目录
cd ../KM-main/kmarket-backend

# 安装 Rust (如果未安装)
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source $HOME/.cargo/env

# 安装 sqlx-cli
cargo install sqlx-cli --no-default-features --features postgres

# 配置数据库
# 创建 PostgreSQL 数据库和用户
sudo -u postgres psql
CREATE DATABASE kmarket;
CREATE USER kmarket_user WITH PASSWORD 'your_secure_password';
GRANT ALL PRIVILEGES ON DATABASE kmarket TO kmarket_user;
\q

# 配置环境变量
cp .env.example .env
nano .env
# 配置以下参数:
# - DATABASE_URL: PostgreSQL 连接字符串
# - SERVER_ADDR: 0.0.0.0:8080
# - ADMIN_PRIVATE_KEY: 管理员私钥 (⚠️ 重要)
# - RPC_URL: BSC RPC URL
# - CHAIN_ID: 97 (测试网) 或 56 (主网)
# - FRONTEND_URL: 前端域名 (生产环境)

# 运行数据库迁移
sqlx migrate run

# 编译 Release 版本
cargo build --release

# 启动服务 (使用 PM2)
pm2 start target/release/kmarket-backend --name kmarket-backend

# 验证服务
curl http://localhost:8080/health
# 预期响应: {"status":"ok"}
```

#### 4. 配置并部署前端

```bash
# 进入前端目录
cd ../fronted

# 安装依赖
npm install

# 配置环境变量
nano .env.local
# 配置以下参数:
# - NEXT_PUBLIC_API_BASE_URL: 后端 API 地址 (http://localhost:8080/api/v1)
# - NEXT_PUBLIC_BSC_MARKET_ADDRESS: PredictionMarket 合约地址
# - NEXT_PUBLIC_BSC_TOKEN_ADDRESS: KMARKToken 合约地址
# - NEXT_PUBLIC_EVM_NETWORK: bsctestnet 或 bscmainnet

# 构建生产版本
npm run build

# 启动服务 (使用 PM2)
pm2 start npm --name kmarket-frontend -- start

# 保存 PM2 配置
pm2 save
pm2 startup
```

#### 5. 配置 Nginx 反向代理 (可选)

```bash
# 安装 Nginx
sudo apt install nginx

# 创建配置文件
sudo nano /etc/nginx/sites-available/kmarket

# 配置内容:
server {
    listen 80;
    server_name your-domain.com;

    # 前端
    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }

    # 后端 API
    location /api/ {
        proxy_pass http://localhost:8080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}

# 启用配置
sudo ln -s /etc/nginx/sites-available/kmarket /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx

# 配置 SSL (可选)
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d your-domain.com
```

#### 6. 验证部署

```bash
# 检查服务状态
pm2 status

# 检查后端健康
curl http://localhost:8080/health

# 检查前端
curl http://localhost:3000

# 查看日志
pm2 logs kmarket-backend
pm2 logs kmarket-frontend

# 测试管理端 API (需要 JWT token)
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

### 部署检查清单

#### 智能合约部署 ✅
- [ ] 合约编译成功
- [ ] 测试网部署成功
- [ ] 合约验证成功
- [ ] 记录合约地址

#### 后端服务部署 ✅
- [ ] 数据库创建成功
- [ ] 数据库迁移完成
- [ ] 环境变量配置正确
- [ ] 后端编译成功
- [ ] 服务启动成功 (监听 8080)
- [ ] 健康检查通过
- [ ] 管理员私钥已配置

#### 前端部署 ✅
- [ ] 依赖安装成功
- [ ] 环境变量配置正确
- [ ] 构建成功
- [ ] 服务启动成功 (监听 3000)
- [ ] API 连接正常
- [ ] 无 CORS 错误

#### 安全检查 ✅
- [ ] 前端代码无私钥泄露
- [ ] 后端 .env 权限正确 (600)
- [ ] .gitignore 保护生效
- [ ] CORS 配置正确
- [ ] JWT 认证正常

#### 功能测试 ✅
- [ ] 管理员登录成功
- [ ] 创建市场功能正常
- [ ] 用户下注功能正常
- [ ] 市场结算功能正常
- [ ] 数据显示正确

### 故障排查

详细的故障排查指南请参考: [`SERVER-DEPLOYMENT-GUIDE.md`](SERVER-DEPLOYMENT-GUIDE.md)

常见问题:
- **后端连接数据库失败**: 检查 `DATABASE_URL` 配置和数据库状态
- **CORS 错误**: 检查后端 `FRONTEND_URL` 配置
- **合约交互失败**: 检查 `RPC_URL` 和合约地址配置
- **服务启动失败**: 查看日志 `pm2 logs`

---

## 🚦 快速开始

### 本地开发环境搭建

#### 1. 启动本地区块链 (可选)

```bash
# 使用 Hardhat 本地节点
cd contracts
npx hardhat node
# 保持终端运行
```

#### 2. 启动后端服务

```bash
# 新终端
cd KM-main/kmarket-backend

# 配置开发环境
cp .env.example .env
# 编辑 .env,配置本地数据库

# 运行数据库迁移
sqlx migrate run

# 启动开发服务器
cargo run
# 监听: http://localhost:8080
```

#### 3. 启动前端服务

```bash
# 新终端
cd KM-main/fronted

# 配置开发环境
cp .env.example .env.local
# 编辑 .env.local,配置后端地址

# 安装依赖
npm install

# 启动开发服务器
npm run dev
# 访问: http://localhost:3000
```

#### 4. 访问应用

- **前端首页**: http://localhost:3000
- **管理后台**: http://localhost:3000/admin
- **后端 API**: http://localhost:8080/api/v1
- **API 文档**: http://localhost:8080/docs (如果启用)

---

## ✨ 功能特性

### 用户端功能

- ✅ **钱包连接**: 支持 MetaMask、WalletConnect 等主流钱包
- ✅ **市场浏览**: 查看活跃市场、历史市场、热门市场
- ✅ **市场筛选**: 按类别、状态、时间筛选市场
- ✅ **实时赔率**: 动态显示当前赔率和流动性
- ✅ **下注操作**: 选择预测选项,输入金额,钱包签名
- ✅ **订单管理**: 查看持仓、历史订单、收益统计
- ✅ **奖励领取**: 市场结算后自动计算和领取奖励
- ✅ **个人中心**: 资产管理、交易历史、个人统计

### 管理端功能

- ✅ **市场创建**: 填写市场信息,后端签名部署到链上
- ✅ **市场管理**: 查看所有市场,修改状态,管理参数
- ✅ **市场结算**: 确认结果,后端执行结算,分配奖励
- ✅ **数据分析**: 交易统计、用户分析、财务报表
- ✅ **系统配置**: 平台参数配置、手续费设置
- ✅ **日志查看**: 操作日志、系统日志、错误日志
- ✅ **用户管理**: 用户列表、权限管理、黑名单

### 智能合约功能

- ✅ **代币管理**: BEP-20 标准代币,铸造、销毁、转账
- ✅ **市场创建**: 创建预测市场,设置参数
- ✅ **下注逻辑**: 用户下注,记录仓位
- ✅ **结算分配**: 市场结算,计算奖励,分配收益
- ✅ **手续费管理**: 收取手续费,提现手续费
- ✅ **访问控制**: 基于角色的权限管理
- ✅ **安全机制**: 重入保护、溢出保护、暂停机制

---

## 💻 技术栈

### 区块链层
- **Solidity**: ^0.8.19
- **OpenZeppelin**: ^5.0.0
- **Hardhat**: ^2.19.0
- **BSC**: Binance Smart Chain

### 后端层
- **Rust**: 1.70+
- **Actix-web**: 4.4 (Web 框架)
- **SQLx**: 0.7 (PostgreSQL 驱动)
- **Ethers.rs**: 2.0 (区块链交互)
- **PostgreSQL**: 12+ (数据库)

### 前端层
- **Next.js**: 14.2+ (React 框架)
- **React**: 18.3+
- **TypeScript**: 5.3+
- **TailwindCSS**: 3.3+ (样式)
- **wagmi + viem**: Web3 集成
- **React Query**: 数据获取和状态管理

### 开发工具
- **PM2**: 进程管理
- **Nginx**: 反向代理
- **Git**: 版本控制
- **ESLint**: 代码检查
- **Playwright**: E2E 测试

---

## 📁 项目结构

```
KMarket/
├── contracts/                      # 智能合约子项目
│   ├── KMARKToken.sol             # BEP-20 代币合约
│   ├── PredictionMarket.sol       # 预测市场核心合约
│   ├── hardhat.config.js          # Hardhat 配置
│   ├── scripts/                   # 部署脚本
│   │   ├── deploy.js
│   │   ├── verify.js
│   │   └── mint.js
│   ├── test/                      # 合约测试
│   └── docs/                      # 合约文档
│
├── KM-main/
│   ├── kmarket-backend/           # Rust 后端子项目
│   │   ├── src/
│   │   │   ├── main.rs           # 主入口
│   │   │   ├── lib.rs            # 库入口
│   │   │   ├── routes/           # API 路由
│   │   │   ├── handlers/         # 请求处理器
│   │   │   ├── models/           # 数据模型
│   │   │   ├── onchain/          # 区块链交互
│   │   │   │   └── eth.rs       # 以太坊交互模块
│   │   │   └── utils/            # 工具函数
│   │   ├── Cargo.toml            # Rust 依赖配置
│   │   ├── migrations/           # 数据库迁移
│   │   └── .env.example          # 环境变量模板
│   │
│   └── fronted/                   # Next.js 前端子项目
│       ├── app/                   # Next.js App Router
│       │   ├── page.tsx          # 首页
│       │   ├── markets/          # 市场页面
│       │   ├── admin/            # 管理后台
│       │   └── api/              # API Routes (仅保留必要)
│       ├── components/            # React 组件
│       ├── lib/                   # 工具库
│       │   ├── api/              # API 客户端
│       │   ├── contracts/        # 合约 ABI
│       │   └── utils/            # 工具函数
│       ├── hooks/                 # React Hooks
│       ├── styles/                # 样式文件
│       ├── public/                # 静态资源
│       └── package.json           # 前端依赖配置
│
├── docs/                          # 项目文档
│   ├── ARCHITECTURE.md           # 架构文档
│   ├── API.md                    # API 文档
│   └── DEPLOYMENT.md             # 部署文档
│
├── nginx-config/                  # Nginx 配置
├── SERVER-DEPLOYMENT-GUIDE.md    # 服务器部署指南
├── REFACTOR-SUMMARY.md           # 重构总结
└── README.md                      # 本文件
```

---

## 🤝 贡献指南

我们欢迎所有形式的贡献!

### 如何贡献

1. **Fork 本仓库**
2. **创建功能分支**: `git checkout -b feature/AmazingFeature`
3. **提交更改**: `git commit -m 'Add some AmazingFeature'`
4. **推送到分支**: `git push origin feature/AmazingFeature`
5. **提交 Pull Request**

### 代码规范

- **Rust**: 遵循 `rustfmt` 和 `clippy` 规范
- **TypeScript**: 遵循 ESLint 配置
- **Solidity**: 遵循 Solidity Style Guide
- **提交信息**: 使用语义化提交信息 (Conventional Commits)

### 开发流程

1. 创建 Issue 描述问题或功能
2. 讨论技术方案
3. 开发并编写测试
4. 提交 PR 并等待 Review
5. 合并到主分支

---

## 📄 许可证

本项目采用 MIT 许可证 - 详见 [LICENSE](LICENSE) 文件

---

## 📞 联系方式

- **作者**: Sue
- **GitHub**: https://github.com/Im-Sue/
- **Telegram**: @Sue_muyu
- **项目主页**: https://github.com/Im-Sue/KMarket

---

## 🙏 致谢

感谢以下开源项目和工具:

- [OpenZeppelin](https://openzeppelin.com/) - 智能合约安全库
- [Hardhat](https://hardhat.org/) - 智能合约开发框架
- [Actix-web](https://actix.rs/) - Rust Web 框架
- [Next.js](https://nextjs.org/) - React 全栈框架
- [wagmi](https://wagmi.sh/) - Web3 React Hooks
- [BSC](https://www.bnbchain.org/) - Binance Smart Chain

---

## 📊 项目状态

- ✅ **智能合约**: 开发完成,测试中
- ✅ **后端服务**: Phase 1+2+3 完成,生产就绪
- ✅ **前端应用**: 核心功能完成,持续优化
- 🚧 **测试网部署**: 进行中
- 🚧 **主网部署**: 计划中

---

## 🗺️ 路线图

### Phase 1: 智能合约 (已完成 ✅)
- [x] KMARKToken 代币合约
- [x] PredictionMarket 市场合约
- [x] 单元测试
- [x] 测试网部署

### Phase 2: 后端服务 (已完成 ✅)
- [x] 后端合约 API 完善
- [x] JWT 认证
- [x] CORS 配置
- [x] 数据库设计
- [x] API 开发

### Phase 3: 前端应用 (已完成 ✅)
- [x] 前端 API 清理
- [x] 环境变量迁移
- [x] UI/UX 设计
- [x] Web3 集成
- [x] 功能开发

### Phase 4: 测试验证 (进行中 🚧)
- [x] 功能测试
- [x] 安全审计
- [ ] 性能测试
- [ ] E2E 测试

### Phase 5: 生产部署 (计划中 📅)
- [ ] 主网部署
- [ ] 监控系统
- [ ] 备份方案
- [ ] 运维文档

### 未来计划
- [ ] 多链支持 (以太坊、Polygon)
- [ ] 移动端应用
- [ ] 社交功能
- [ ] 高级分析工具
- [ ] DAO 治理

---

**最后更新**: 2025-12-06
**作者**: Sue
**版本**: 1.0.0
