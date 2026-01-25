# KMarket 运行指南 (RUN.md)

> 本文档提供 KMarket 项目的本地开发与测试环境运行说明。

---

## 📋 目录

- [1. 项目结构](#1-项目结构)
- [2. 环境依赖](#2-环境依赖)
- [3. 安装与配置](#3-安装与配置)
- [4. 启动命令](#4-启动命令)
- [5. 运行验证](#5-运行验证)
- [6. 常见问题](#6-常见问题)

---

## 1. 项目结构

```
KM-main/
├── apps/
│   ├── contracts/       # 智能合约 (Solidity + Hardhat)
│   │   ├── contracts/   # 合约源码
│   │   ├── scripts/     # 部署脚本
│   │   ├── test/        # 测试用例
│   │   ├── hardhat.config.js
│   │   └── package.json
│   │
│   ├── backend/         # 后端服务 (Rust + Actix-web)
│   │   ├── src/
│   │   │   ├── main.rs           # 入口
│   │   │   ├── routes/           # API 路由
│   │   │   ├── models/           # 数据模型
│   │   │   ├── repository/       # 数据库操作
│   │   │   └── onchain/          # 链上交互
│   │   ├── migrations/           # 数据库迁移
│   │   ├── Cargo.toml
│   │   └── .env.example
│   │
│   ├── web/             # 前端应用 (Vue3 + Vite)
│   │   ├── src/
│   │   │   ├── views/            # 页面视图
│   │   │   ├── components/       # 组件库
│   │   │   ├── stores/           # Pinia 状态
│   │   │   └── api/              # 接口封装
│   │   ├── package.json
│   │   └── vite.config.ts
│   │
│   ├── nba-service/     # 数据服务 (Python + Flask)
│   │   ├── app.py                # 主服务
│   │   ├── sync_nba_live.py      # 赛事同步
│   │   └── requirements.txt
│   │
│   ├── web-admin/       # 管理后台 (Vue3)
│   │
│   └── code-showcase/   # 核心代码展示 (本目录)
│
└── docs/               # 项目文档
```

---

## 2. 环境依赖

### 2.1 系统要求

| 组件           | 最低版本                  | 推荐版本 | 用途        |
| -------------- | ------------------------- | -------- | ----------- |
| **操作系统**   | Windows 10 / Ubuntu 20.04 | -        | -           |
| **Node.js**    | 18.0                      | 20.x LTS | 前端 + 合约 |
| **Rust**       | 1.70                      | 1.75+    | 后端服务    |
| **Python**     | 3.10                      | 3.11+    | 数据服务    |
| **PostgreSQL** | 14                        | 16       | 数据库      |

### 2.2 安装指南

#### Node.js (前端 + 合约)

```bash
# Windows: 从 https://nodejs.org 下载安装
# Linux:
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# 验证安装
node -v   # >= 18.0
npm -v    # >= 9.0
```

#### Rust (后端)

```bash
# 安装 Rust
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source $HOME/.cargo/env

# 验证安装
rustc --version   # >= 1.70.0
cargo --version
```

#### Python (数据服务)

```bash
# Windows: 从 https://python.org 下载安装
# Linux:
sudo apt install python3.11 python3-pip python3-venv

# 验证安装
python3 --version   # >= 3.10
```

#### PostgreSQL

```bash
# Linux:
sudo apt install postgresql postgresql-contrib

# Windows: 从 https://www.postgresql.org/download/ 下载安装

# 启动服务
sudo systemctl start postgresql
sudo systemctl enable postgresql
```

---

## 3. 安装与配置

### 3.1 智能合约 (contracts)

```bash
cd apps/contracts

# 安装依赖
npm install

# 配置环境变量
cp .env.example .env
# 编辑 .env，填入:
# - PRIVATE_KEY: 用于部署的钱包私钥
# - BSCSCAN_API_KEY: BSCScan API 密钥

# 编译合约
npm run compile
```

#### .env.example (合约)

```env
# 部署私钥 (测试用，切勿暴露真实私钥!)
PRIVATE_KEY=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80

# BSC RPC
BSC_TESTNET_RPC=https://bsc-testnet.nodereal.io/v1/your_key
BSC_MAINNET_RPC=https://bsc-dataseed1.binance.org

# BSCScan 验证
BSCSCAN_API_KEY=your_api_key
```

---

### 3.2 后端服务 (backend)

```bash
cd apps/backend

# 配置环境变量
cp .env.example .env
# 编辑 .env，至少配置 DATABASE_URL

# 安装 SQLx CLI
cargo install sqlx-cli --no-default-features --features postgres

# 创建数据库
createdb kmarket

# 运行迁移
sqlx migrate run

# 构建
cargo build --release
```

#### .env.example (后端)

```env
# 数据库连接
DATABASE_URL=postgresql://postgres:password@localhost:5432/kmarket

# 服务地址
SERVER_ADDR=0.0.0.0:8080

# 链上配置 (可选)
ONCHAIN_ETH_ENABLED=false
RPC_URL=https://bsc-testnet.nodereal.io/v1/your_key
CHAIN_ID=97

# 合约地址 (BSC Testnet)
CONTRACT_ADDRESS=0x7b2557bAb8d699916F44ceE1F7366a5481E5570b
TOKEN_ADDRESS=0x39b115f027e2A9Bc05f04a051Cc3D80F9C7B6516

# 管理员私钥 (测试用)
ADMIN_PRIVATE_KEY=0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
```

---

### 3.3 前端应用 (web)

```bash
cd apps/web

# 安装依赖
npm install

# 配置环境变量
cp .env.example .env
# 编辑 .env，填入 WalletConnect 项目 ID
```

#### .env.example (前端)

```env
# WalletConnect 项目 ID
# 在 https://cloud.walletconnect.com 注册获取
VITE_WALLETCONNECT_PROJECT_ID=your_project_id

# 后端 API 地址 (开发环境由 Vite 代理)
# VITE_API_BASE_URL=http://localhost:8080
```

---

### 3.4 数据服务 (nba-service)

```bash
cd apps/nba-service

# 创建虚拟环境
python3 -m venv .venv
source .venv/bin/activate  # Linux
# .venv\Scripts\activate   # Windows

# 安装依赖
pip install -r requirements.txt

# 配置环境变量
cp .env.example .env
# 编辑 .env，配置 NBA API 密钥等
```

---

## 4. 启动命令

### 启动顺序：数据库 → 后端 → 数据服务 → 前端

```bash
# 终端 1: 启动 PostgreSQL (如未运行)
sudo systemctl start postgresql

# 终端 2: 启动后端服务
cd apps/backend
cargo run --release
# 或使用开发模式: cargo run

# 终端 3: 启动数据服务
cd apps/nba-service
source .venv/bin/activate
python app.py

# 终端 4: 启动前端
cd apps/web
npm run dev
```

### 快速启动脚本 (可选)

```bash
# 创建 start-all.sh
#!/bin/bash
cd apps/backend && cargo run --release &
cd apps/nba-service && python app.py &
cd apps/web && npm run dev
```

---

## 5. 运行验证

### 5.1 后端健康检查

```bash
# 返回 {"status":"ok"} 表示正常
curl http://localhost:8080/api/v1/health

# 获取市场列表
curl http://localhost:8080/api/v1/markets
```

**预期输出**:

```json
{
  "code": 0,
  "data": {
    "markets": [...],
    "total": 10
  }
}
```

### 5.2 前端访问

打开浏览器访问: **http://localhost:5173**

**预期效果**:

- ✅ 首页正常加载，显示赛事列表
- ✅ 点击"Connect Wallet"可唤起钱包连接
- ✅ 点击赛事卡片进入详情页

### 5.3 合约测试

```bash
cd apps/contracts

# 运行单元测试
npm run test

# 部署到本地节点
npm run node  # 启动 Hardhat 本地节点
npm run deploy:local  # 部署到本地
```

**预期输出**:

```
KMARKToken deployed to: 0x5FbDB2315678afecb367f032d93F642f64180aa3
PredictionMarket deployed to: 0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512
```

### 5.4 数据服务验证

```bash
# 检查 NBA 数据同步
curl http://localhost:5000/api/games/today

# 检查赔率数据
curl http://localhost:5000/api/odds/1234567
```

---

## 6. 常见问题

### Q1: 后端启动报 "database connection failed"

**解决方案**:

```bash
# 检查 PostgreSQL 是否运行
sudo systemctl status postgresql

# 检查数据库是否存在
psql -U postgres -c "\\l" | grep kmarket

# 创建数据库
createdb -U postgres kmarket

# 运行迁移
cd apps/backend && sqlx migrate run
```

### Q2: 前端报 "WalletConnect not configured"

**解决方案**:

1. 访问 https://cloud.walletconnect.com 注册
2. 创建项目，获取 Project ID
3. 填入 `apps/web/.env` 的 `VITE_WALLETCONNECT_PROJECT_ID`

### Q3: 合约部署失败 "insufficient funds"

**解决方案**:

- 确保部署钱包有足够测试币
- BSC Testnet 水龙头: https://testnet.bnbchain.org/faucet-smart

### Q4: Rust 编译报 "cannot find -lpq"

**解决方案**:

```bash
# Linux
sudo apt install libpq-dev

# macOS
brew install libpq
```

---

## 📊 端口汇总

| 服务              | 默认端口 | 说明       |
| ----------------- | -------- | ---------- |
| 前端 (Vite)       | 5173     | 开发服务器 |
| 后端 (Rust)       | 8080     | API 服务   |
| 数据服务 (Python) | 5000     | NBA 数据   |
| PostgreSQL        | 5432     | 数据库     |
| Hardhat Node      | 8545     | 本地测试链 |

---

## 🔗 相关链接

- **线上 Demo**: https://kmarket.vercel.app
- **合约 (BSC Testnet)**: [BSCScan](https://testnet.bscscan.com/address/0x7b2557bAb8d699916F44ceE1F7366a5481E5570b)
- **后端部署指南**: [BACKEND-DEPLOYMENT.md](../backend/BACKEND-DEPLOYMENT.md)
- **合约文档**: [contracts/README.md](../contracts/README.md)
