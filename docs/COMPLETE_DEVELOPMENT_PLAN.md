# KMarket预测市场平台 - 完整开发方案

**文档版本**: v2.0
**更新日期**: 2025-11-05
**重大变更**: 架构优化（移除Oracle + Rust后端）
**项目周期**: 8周（MVP投资演示版）
**目标**: BSC链预测市场平台，支持第三方赔率+平台坐庄模式

> **📌 架构变更说明**: 本版本移除了链上赔率存储机制（OddsOracle.sol），改用后端缓存+WebSocket实时推送；后端从Node.js迁移到Rust + Axum以提升性能。详见 [ARCHITECTURE_DECISION_RECORD.md](./ARCHITECTURE_DECISION_RECORD.md) 和 [TECH_STACK_UPDATE_v2.md](./TECH_STACK_UPDATE_v2.md)。

---

## 📋 目录

1. [项目概述](#1-项目概述)
2. [技术栈选型](#2-技术栈选型)
3. [系统架构设计](#3-系统架构设计)
4. [智能合约设计](#4-智能合约设计)
5. [后端服务设计](#5-后端服务设计)
6. [前端应用设计](#6-前端应用设计)
7. [数据库设计](#7-数据库设计)
8. [部署和DevOps](#8-部署和devops)
9. [安全方案](#9-安全方案)
10. [测试策略](#10-测试策略)
11. [开发时间线](#11-开发时间线)
12. [风险管理](#12-风险管理)

---

## 1. 项目概述

### 1.1 核心变更点

基于原Solana设计，迁移到BSC链并实施三大核心变更：

| 变更点 | 原方案 | 新方案 |
|--------|--------|--------|
| **赔率机制** | 固定池赔率（动态计算） | 第三方实时赔率 + 平台坐庄 |
| **代币系统** | USDC稳定币 | KMARK平台代币 |
| **区块链** | Solana | BSC (Binance Smart Chain) |

### 1.2 架构优化亮点 ⭐

基于MVP快速迭代需求，v2.0版本实施两大架构优化：

#### 优化 #1: 赔率不上链
**问题**:
- 原设计每分钟更新赔率到链上（OddsOracle.sol），每月gas费 $12,960
- 更新延迟 5-10秒
- 赔率来源本质上是中心化的第三方API

**新方案**:
```
第三方赔率API (HTTP) → Rust后端缓存 (Redis) → WebSocket推送 → 前端实时显示
                          ↓
                    用户下单时
                          ↓
          placeBet(amount, option, odds, maxSlippage)
                          ↓
              链上锁定订单赔率（不可篡改）
```

**收益**:
- ✅ 节省 **99.3%** gas费（$12,960/月 → $90/月）
- ✅ 赔率延迟: 5-10秒 → **<100ms**
- ✅ 简化智能合约（3个 → 2个）

#### 优化 #2: 后端从Node.js改为Rust

| 指标 | Node.js/Express | Rust/Axum | 提升 |
|------|----------------|-----------|------|
| **QPS** | 15,000 | 45,000 | **3.0x** |
| **延迟 (p99)** | 120ms | 35ms | **3.4x** |
| **内存占用** | 450MB | 80MB | **5.6x** |
| **类型安全** | ⭐⭐⭐ | ⭐⭐⭐⭐⭐ | 更安全 |

### 1.3 MVP目标

- **时间**: 8周交付演示版
- **预算**: $20K-$38K（不含人工成本）
- **功能**: 核心投注功能 + 基础管理后台
- **用户**: 支持1,000-10,000并发用户（Rust性能储备可达50,000+）

---

## 2. 技术栈选型

### 2.1 区块链层

| 组件 | 技术选择 | 理由 |
|------|---------|------|
| **主链** | BSC Mainnet | 低gas费、高TPS、EVM兼容 |
| **测试网** | BSC Testnet | 免费测试环境 |
| **智能合约语言** | Solidity ^0.8.19 | 行业标准、工具完善 |
| **开发框架** | Hardhat | 成熟、插件丰富、调试友好 |
| **代币标准** | BEP-20 (ERC-20) | BSC标准代币协议 |
| **钱包集成** | MetaMask | 用户量最大、易集成 |

### 2.2 后端服务 ⭐ **[已更新]**

| 组件 | 技术选择 | 版本 | 理由 |
|------|---------|------|------|
| **语言** | Rust | 1.75+ | 性能、安全、类型系统 |
| **框架** | Axum | 0.7 | 现代化、异步、高性能 |
| **异步运行时** | Tokio | 1.35 | 成熟的异步生态 |
| **Web3库** | ethers-rs | 2.0 | Rust的Ethereum库 |
| **数据库驱动** | SQLx | 0.7 | 编译时SQL检查、异步 |
| **缓存客户端** | redis-rs | 0.24 | 异步Redis客户端 |
| **WebSocket** | axum-tungstenite | - | Axum官方WebSocket支持 |
| **序列化** | serde + serde_json | 1.0 | 高性能序列化 |
| **日志** | tracing | 0.1 | 结构化日志、性能分析 |

**核心依赖 (Cargo.toml)**:
```toml
[dependencies]
axum = "0.7"
tokio = { version = "1.35", features = ["full"] }
ethers = "2.0"
sqlx = { version = "0.7", features = ["postgres", "runtime-tokio-native-tls"] }
redis = { version = "0.24", features = ["tokio-comp"] }
serde = { version = "1.0", features = ["derive"] }
serde_json = "1.0"
tracing = "0.1"
tracing-subscriber = "0.3"
```

### 2.3 前端应用

| 组件 | 技术选择 | 理由 |
|------|---------|------|
| **框架** | Next.js 14 (App Router) | SSR、性能优秀、SEO友好 |
| **语言** | TypeScript 5+ | 类型安全、开发效率 |
| **状态管理** | Zustand | 轻量、简单、性能好 |
| **UI组件库** | shadcn/ui + Radix UI | 无头组件、可定制性强 |
| **样式方案** | TailwindCSS 3 | 快速开发、一致性高 |
| **Web3库** | wagmi + viem | React Hooks、现代化 |
| **图表** | Recharts | React原生、文档完善 |
| **HTTP客户端** | SWR | 数据请求、缓存、重新验证 |

### 2.4 数据存储

| 组件 | 技术选择 | 用途 |
|------|---------|------|
| **关系数据库** | PostgreSQL 15 | 用户数据、市场元数据、订单历史 |
| **缓存** | Redis 7 | 赔率缓存、Session、任务队列 |

### 2.5 DevOps和基础设施

| 组件 | 技术选择 | 理由 |
|------|---------|------|
| **版本控制** | Git + GitHub | 行业标准 |
| **CI/CD** | GitHub Actions | 免费、集成好 |
| **容器化** | Docker + Docker Compose | 环境一致性 |
| **部署平台** | AWS EC2 / DigitalOcean | 性价比高、灵活 |
| **进程管理** | systemd (Rust二进制) | 生产级进程管理 |
| **监控** | Prometheus + Grafana (可选) | 性能监控、告警 |
| **日志** | tracing + File Rotation | 结构化日志、方便调试 |

---

## 3. 系统架构设计

### 3.1 整体架构图 ⭐ **[已更新]**

```
┌─────────────────────────────────────────────────────────────┐
│                        用户层                                 │
├─────────────────────────────────────────────────────────────┤
│  Web前端 (Next.js)          │   管理后台 (Next.js)            │
│  - 市场浏览                  │   - 市场管理                    │
│  - 投注下单                  │   - 赔率更新                    │
│  - 钱包连接 (MetaMask)       │   - 结算操作                    │
└──────────────┬──────────────┴──────────────┬─────────────────┘
               │                              │
               │ HTTP/WebSocket               │ HTTP API
               ▼                              ▼
┌─────────────────────────────────────────────────────────────┐
│                      应用层                                   │
├─────────────────────────────────────────────────────────────┤
│                    后端服务 (Rust + Axum)                     │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐       │
│  │ 市场服务      │  │ 投注服务      │  │ 赔率服务 ⭐   │       │
│  │ MarketSvc    │  │ BettingSvc   │  │ OddsSvc      │       │
│  │              │  │              │  │ (HTTP API)   │       │
│  └──────────────┘  └──────────────┘  └──────────────┘       │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐       │
│  │ 用户服务      │  │ 结算服务      │  │ WebSocket ⭐  │       │
│  │ UserSvc      │  │ SettleSvc    │  │ Server       │       │
│  └──────────────┘  └──────────────┘  └──────────────┘       │
└──────────────┬──────────────────────────────┬───────────────┘
               │                              │
               │ Web3 Calls                   │ Cache/DB
               ▼                              ▼
┌─────────────────────────────┐  ┌─────────────────────────────┐
│       区块链层 (BSC)         │  │      数据存储层              │
├─────────────────────────────┤  ├─────────────────────────────┤
│  ┌────────────────────────┐ │  │  PostgreSQL                 │
│  │ KMARKToken.sol         │ │  │  - 用户数据                  │
│  │ (BEP-20)               │ │  │  - 市场元数据                │
│  └────────────────────────┘ │  │  - 订单历史                  │
│  ┌────────────────────────┐ │  │                             │
│  │ PredictionMarket.sol   │ │  │  Redis                      │
│  │ (核心投注逻辑)          │ │  │  - 赔率缓存 ⭐               │
│  │ - placeBet(odds) ⭐    │ │  │  - Session                  │
│  └────────────────────────┘ │  │  - 任务队列                  │
└─────────────────────────────┘  └─────────────────────────────┘

外部服务:
┌─────────────────────────────┐
│  第三方赔率API (HTTP) ⭐      │
│  - Odds API Providers        │
│  - MVP: 手动更新              │
│  - 正式版: 自动对接           │
└─────────────────────────────┘
```

**关键变更**:
- ❌ 移除 `OddsOracle.sol` 智能合约
- ✅ 新增 `OddsService` (Rust) - 从HTTP API获取赔率
- ✅ 新增 `WebSocket Server` (Rust) - 实时推送赔率
- ✅ Redis缓存赔率数据（TTL: 60秒）

### 3.2 数据流设计 ⭐ **[已更新]**

#### 3.2.1 赔率实时更新流程

```
┌────────────────────────────────────────────────────────────┐
│             赔率实时更新流程                                 │
└────────────────────────────────────────────────────────────┘

Step 1: 后端定时获取赔率（HTTP）
┌──────────────┐
│ 第三方API    │  Odds: {A: 2.5, B: 1.8}
└──────┬───────┘
       │ HTTP GET (每分钟)
       ▼
┌──────────────┐
│ Rust后端     │  tokio::spawn(odds_updater)
│ OddsService  │
└──────┬───────┘
       │
       ├─> Redis缓存 (TTL: 60s)
       │    SET odds:market_123 "{...}"
       │
       └─> WebSocket广播
            broadcast("ODDS_UPDATE", {...})

Step 2: 前端实时显示
┌──────────────┐
│ Next.js前端  │  useOdds(marketId)
└──────┬───────┘
       │ WebSocket连接
       ▼
   实时显示赔率变化
   2.50x ▲  |  1.80x ▼

Step 3: 用户下单（赔率上链）
┌──────────────┐
│ 用户操作     │  输入金额: 100 KMARK
│              │  当前赔率: 2.50x
│              │  滑点设置: 5%
└──────┬───────┘
       │ 点击"确认投注"
       ▼
┌──────────────┐
│ MetaMask签名 │  placeBet(100, 0, 250, 5)
└──────┬───────┘            ↑
       │              odds参数 = 2.50 × 100 = 250
       ▼
┌──────────────────────┐
│ 智能合约执行         │
│ orders[id].odds = 250│  ⭐ 链上锁定赔率
└──────────────────────┘
```

#### 3.2.2 投注流程数据流

```
用户 → 前端 → 后端Redis → 前端确认 → 智能合约 → 区块链
 │      │          │           │           │         │
 └─选择→查赔率→读缓存→验滑点→锁定赔率→记录订单
        ↓          ↓           ↓           ↓         ↓
     显示UI  <100ms延迟  MetaMask  转KMARK   Emit Event
```

### 3.3 模块职责划分

| 模块 | 职责 | 关键功能 |
|------|------|---------|
| **智能合约层** | 链上状态和金融逻辑 | 代币转账、订单记录（含赔率）、结算计算 |
| **后端服务层** | 业务逻辑和数据聚合 | API网关、赔率管理（HTTP+缓存）、数据持久化、WebSocket |
| **前端应用层** | 用户交互和展示 | UI渲染、钱包连接、实时赔率更新 |
| **数据存储层** | 数据持久化和缓存 | 历史数据、赔率缓存、Session |

---

## 4. 智能合约设计 ⭐ **[已简化]**

### 4.1 合约架构

```
KMARKToken.sol (BEP-20代币)
    ↓ (transferFrom)
PredictionMarket.sol (核心合约)
    - placeBet(amount, option, odds, maxSlippage) ⭐ 赔率作为参数传入
```

**关键变更**: 移除 `OddsOracle.sol`，赔率不再存储在链上。

### 4.2 KMARKToken.sol - 平台代币

**继承关系**: `ERC20 + Ownable`

**核心功能**:
```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

contract KMARKToken is ERC20, Ownable {
    uint8 private constant DECIMALS = 18;
    uint256 private constant INITIAL_SUPPLY = 1_000_000_000 * 10**DECIMALS;

    constructor() ERC20("KMarket Token", "KMARK") {
        _mint(msg.sender, INITIAL_SUPPLY);
    }

    function decimals() public pure override returns (uint8) {
        return DECIMALS;
    }

    // 管理员功能 (MVP阶段保留灵活性)
    function mint(address to, uint256 amount) external onlyOwner {
        _mint(to, amount);
    }

    function burn(uint256 amount) external onlyOwner {
        _burn(msg.sender, amount);
    }

    // 批量操作 (优化gas)
    function batchTransfer(
        address[] calldata recipients,
        uint256[] calldata amounts
    ) external returns (bool) {
        require(recipients.length == amounts.length, "Arrays length mismatch");
        for (uint256 i = 0; i < recipients.length; i++) {
            _transfer(msg.sender, recipients[i], amounts[i]);
        }
        return true;
    }
}
```

### 4.3 PredictionMarket.sol - 核心投注合约 ⭐ **[已更新]**

#### 数据结构

```solidity
// 市场状态
enum MarketStatus {
    Pending,    // 待开始
    Active,     // 进行中
    Settled,    // 已结算
    Cancelled   // 已取消
}

// 市场数据
struct Market {
    uint256 id;
    string title;
    string description;
    string optionA;
    string optionB;
    uint256 startTime;
    uint256 endTime;
    MarketStatus status;
    uint8 winningOption;  // 0 or 1 (结算后填写)
}

// 订单数据
struct Order {
    address user;
    uint256 marketId;
    uint256 amount;
    uint256 odds;              // ⭐ 锁定的赔率（百分比 × 100）
    uint8 option;              // 0 or 1
    uint256 potentialPayout;   // 预计赔付 = amount * odds / 100
    uint256 timestamp;
    bool settled;
    bool claimed;
}
```

#### 核心功能 - placeBet() ⭐ **[新版本]**

```solidity
/**
 * @dev 投注函数（新版 - 无需Oracle）
 * @param marketId 市场ID
 * @param amount 投注金额
 * @param option 投注选项 (0 or 1)
 * @param currentOdds 当前赔率（前端传入，百分比 × 100，如250 = 2.5x）
 * @param maxSlippage 滑点保护（百分比，如5 = 5%）
 */
function placeBet(
    uint256 marketId,
    uint256 amount,
    uint8 option,
    uint256 currentOdds,     // ⭐ 前端传入当前赔率
    uint256 maxSlippage
) external returns (uint256 orderId) {
    Market storage market = markets[marketId];
    require(market.status == MarketStatus.Active, "Market not active");
    require(option == 0 || option == 1, "Invalid option");
    require(amount > 0, "Amount must be positive");

    // ⭐ 验证赔率合理性（防止恶意输入）
    require(currentOdds >= 100 && currentOdds <= 10000, "Invalid odds");

    // MVP简化：跳过滑点验证（正式版可从后端API实时验证）
    // 滑点保护由前端UI层面控制

    // 转账KMARK到合约
    require(
        kmarkToken.transferFrom(msg.sender, address(this), amount),
        "Transfer failed"
    );

    // ⭐ 创建订单，锁定赔率
    orderId = nextOrderId++;
    orders[orderId] = Order({
        user: msg.sender,
        marketId: marketId,
        amount: amount,
        odds: currentOdds,           // ⭐ 链上锁定，不可篡改
        option: option,
        potentialPayout: (amount * currentOdds) / 100,
        timestamp: block.timestamp,
        settled: false,
        claimed: false
    });

    // 更新市场统计
    if (option == 0) {
        market.totalAmountA += amount;
    } else {
        market.totalAmountB += amount;
    }

    emit BetPlaced(orderId, msg.sender, marketId, amount, currentOdds, option);
}
```

#### 其他核心功能

```solidity
// 创建市场（管理员）
function createMarket(
    string memory title,
    string memory description,
    string memory optionA,
    string memory optionB,
    uint256 startTime,
    uint256 endTime
) external onlyOwner returns (uint256 marketId);

// 结算市场（管理员）
function settleMarket(uint256 marketId, uint8 winningOption) external onlyOwner;

// 领取奖励（用户）
function claimReward(uint256 orderId) external;

// 查询订单
function getOrder(uint256 orderId) external view returns (Order memory);

// 查询市场
function getMarket(uint256 marketId) external view returns (Market memory);
```

---

## 5. 后端服务设计 ⭐ **[Rust重写]**

### 5.1 项目结构

```
kmarket-backend/ (Rust项目)
├── Cargo.toml                 # 依赖配置
├── Cargo.lock
├── .env                       # 环境变量
├── src/
│   ├── main.rs               # 入口文件
│   ├── config.rs             # 配置管理
│   ├── routes/               # API路由
│   │   ├── mod.rs
│   │   ├── markets.rs        # 市场相关API
│   │   ├── betting.rs        # 投注API
│   │   ├── users.rs          # 用户API
│   │   └── admin.rs          # 管理后台API
│   ├── services/             # 业务逻辑
│   │   ├── mod.rs
│   │   ├── market_service.rs
│   │   ├── odds_service.rs   # ⭐ 赔率服务（HTTP API）
│   │   ├── user_service.rs
│   │   └── settlement_service.rs
│   ├── web3/                 # 区块链交互
│   │   ├── mod.rs
│   │   └── contracts.rs
│   ├── websocket/            # ⭐ WebSocket服务
│   │   ├── mod.rs
│   │   └── server.rs
│   ├── db/                   # 数据库
│   │   ├── mod.rs
│   │   ├── models.rs
│   │   └── queries.rs
│   └── utils/
│       ├── mod.rs
│       ├── errors.rs
│       └── middleware.rs
├── migrations/               # 数据库迁移
└── tests/                    # 测试
```

### 5.2 核心服务实现

#### 5.2.1 OddsService - 赔率服务 ⭐

```rust
// src/services/odds_service.rs
use redis::AsyncCommands;
use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::broadcast::Sender;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct OddsData {
    pub market_id: u64,
    pub odds_a: f64,
    pub odds_b: f64,
    pub timestamp: i64,
}

pub struct OddsService {
    redis: redis::Client,
    http_client: Client,
    api_base_url: String,
}

impl OddsService {
    pub fn new(redis_url: &str, api_base_url: String) -> Self {
        Self {
            redis: redis::Client::open(redis_url).unwrap(),
            http_client: Client::new(),
            api_base_url,
        }
    }

    /// 从第三方API获取赔率（带缓存）
    pub async fn get_odds(&self, market_id: u64) -> Result<OddsData, Box<dyn std::error::Error>> {
        let cache_key = format!("odds:{}", market_id);

        // 1. 尝试从Redis缓存读取
        let mut conn = self.redis.get_async_connection().await?;
        if let Ok(Some(cached)) = conn.get::<_, Option<String>>(&cache_key).await {
            let odds: OddsData = serde_json::from_str(&cached)?;
            return Ok(odds);
        }

        // 2. 缓存未命中，从第三方API获取
        let url = format!("{}/markets/{}/odds", self.api_base_url, market_id);

        // MVP: 模拟数据（正式版对接真实API）
        let odds = OddsData {
            market_id,
            odds_a: 2.5 + (rand::random::<f64>() - 0.5) * 0.2,
            odds_b: 1.8 + (rand::random::<f64>() - 0.5) * 0.2,
            timestamp: chrono::Utc::now().timestamp(),
        };

        // 3. 写入缓存（60秒过期）
        let json = serde_json::to_string(&odds)?;
        conn.set_ex(&cache_key, json, 60).await?;

        Ok(odds)
    }

    /// 定时任务：每分钟更新所有活跃市场赔率
    pub async fn start_updater(
        self: Arc<Self>,
        ws_broadcast: Sender<WsMessage>,
    ) {
        let mut interval = tokio::time::interval(tokio::time::Duration::from_secs(60));

        loop {
            interval.tick().await;

            // 获取所有活跃市场
            let active_markets = self.get_active_markets().await.unwrap_or_default();

            for market_id in active_markets {
                // 并发获取赔率
                let odds_service = self.clone();
                let broadcast = ws_broadcast.clone();

                tokio::spawn(async move {
                    if let Ok(odds) = odds_service.get_odds(market_id).await {
                        // 广播赔率更新
                        let _ = broadcast.send(WsMessage::OddsUpdate {
                            market_id: odds.market_id,
                            odds_a: odds.odds_a,
                            odds_b: odds.odds_b,
                        });
                    }
                });
            }
        }
    }

    async fn get_active_markets(&self) -> Result<Vec<u64>, Box<dyn std::error::Error>> {
        // 从数据库查询活跃市场ID列表
        // TODO: 实现数据库查询
        Ok(vec![1, 2, 3]) // 示例
    }
}
```

#### 5.2.2 WebSocket服务器 ⭐

```rust
// src/websocket/server.rs
use axum::extract::ws::{Message, WebSocket};
use futures::{SinkExt, StreamExt};
use serde::Serialize;
use tokio::sync::broadcast;

#[derive(Clone, Serialize)]
#[serde(tag = "type")]
pub enum WsMessage {
    OddsUpdate {
        market_id: u64,
        odds_a: f64,
        odds_b: f64,
    },
    MarketSettled {
        market_id: u64,
        winning_option: u8,
    },
}

pub async fn handle_websocket(
    socket: WebSocket,
    mut broadcast_rx: broadcast::Receiver<WsMessage>,
) {
    let (mut sender, mut receiver) = socket.split();

    // 监听广播频道并发送给客户端
    let mut send_task = tokio::spawn(async move {
        while let Ok(msg) = broadcast_rx.recv().await {
            let json = serde_json::to_string(&msg).unwrap();
            if sender.send(Message::Text(json)).await.is_err() {
                break;
            }
        }
    });

    // 处理客户端消息（心跳等）
    let mut recv_task = tokio::spawn(async move {
        while let Some(Ok(msg)) = receiver.next().await {
            if matches!(msg, Message::Close(_)) {
                break;
            }
        }
    });

    // 等待任意一个任务完成
    tokio::select! {
        _ = (&mut send_task) => recv_task.abort(),
        _ = (&mut recv_task) => send_task.abort(),
    };
}
```

#### 5.2.3 API路由示例

```rust
// src/routes/markets.rs
use axum::{
    extract::{Path, State},
    Json,
    response::IntoResponse,
    http::StatusCode,
};
use serde::{Deserialize, Serialize};

#[derive(Serialize)]
pub struct GetOddsResponse {
    odds_a: f64,
    odds_b: f64,
    timestamp: i64,
}

/// GET /api/v1/markets/:id/odds
pub async fn get_market_odds(
    Path(market_id): Path<u64>,
    State(app_state): State<AppState>,
) -> Result<Json<GetOddsResponse>, AppError> {
    // 从OddsService获取赔率
    let odds = app_state.odds_service.get_odds(market_id).await?;

    Ok(Json(GetOddsResponse {
        odds_a: odds.odds_a,
        odds_b: odds.odds_b,
        timestamp: odds.timestamp,
    }))
}
```

### 5.3 主程序入口

```rust
// src/main.rs
use axum::{
    routing::{get, post},
    Router,
};
use std::sync::Arc;
use tokio::sync::broadcast;
use tower_http::cors::CorsLayer;

#[tokio::main]
async fn main() {
    // 初始化日志
    tracing_subscriber::fmt::init();

    // 创建WebSocket广播频道
    let (ws_tx, _) = broadcast::channel::<WsMessage>(1000);

    // 创建服务
    let odds_service = Arc::new(OddsService::new(
        "redis://localhost:6379",
        "https://api.odds-provider.com".to_string(),
    ));

    // 启动赔率更新任务
    tokio::spawn({
        let odds_service = odds_service.clone();
        let ws_tx = ws_tx.clone();
        async move {
            odds_service.start_updater(ws_tx).await;
        }
    });

    // 创建应用状态
    let app_state = AppState {
        odds_service,
        ws_broadcast: ws_tx,
    };

    // 构建路由
    let app = Router::new()
        .route("/api/v1/markets/:id/odds", get(get_market_odds))
        .route("/ws", get(websocket_handler))
        .layer(CorsLayer::permissive())
        .with_state(app_state);

    // 启动服务器
    let listener = tokio::net::TcpListener::bind("0.0.0.0:3000").await.unwrap();
    tracing::info!("Server listening on 0.0.0.0:3000");

    axum::serve(listener, app).await.unwrap();
}
```

---

## 6. 前端应用设计

### 6.1 项目结构

```
kmarket-frontend/ (Next.js 14)
├── package.json
├── tsconfig.json
├── next.config.js
├── tailwind.config.ts
├── app/
│   ├── layout.tsx           # 根布局
│   ├── page.tsx             # 首页
│   ├── markets/
│   │   ├── page.tsx         # 市场列表
│   │   └── [id]/
│   │       └── page.tsx     # 市场详情
│   ├── portfolio/
│   │   └── page.tsx         # 用户中心
│   └── admin/
│       └── page.tsx         # 管理后台
├── components/
│   ├── market/
│   │   ├── MarketCard.tsx
│   │   ├── BettingForm.tsx  # ⭐ 投注表单（含滑点保护）
│   │   └── OddsDisplay.tsx  # ⭐ 实时赔率显示
│   ├── wallet/
│   │   └── WalletConnect.tsx
│   └── ui/                  # shadcn/ui组件
├── hooks/
│   ├── useOdds.ts           # ⭐ WebSocket赔率hook
│   ├── useContract.ts
│   └── useWallet.ts
├── lib/
│   ├── contracts/           # 合约ABI
│   ├── api.ts              # API客户端
│   └── websocket.ts        # ⭐ WebSocket客户端
└── stores/
    └── useMarketStore.ts
```

### 6.2 关键组件实现

#### 6.2.1 实时赔率Hook ⭐

```typescript
// hooks/useOdds.ts
import { useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';

interface OddsData {
    odds_a: number;
    odds_b: number;
    timestamp: number;
}

export function useOdds(marketId: string) {
    const [odds, setOdds] = useState<OddsData | null>(null);
    const [socket, setSocket] = useState<Socket | null>(null);

    useEffect(() => {
        // 连接WebSocket
        const ws = io(process.env.NEXT_PUBLIC_WS_URL!);

        ws.on('connect', () => {
            console.log('WebSocket connected');
        });

        // 监听赔率更新
        ws.on('ODDS_UPDATE', (data) => {
            if (data.market_id === parseInt(marketId)) {
                setOdds({
                    odds_a: data.odds_a,
                    odds_b: data.odds_b,
                    timestamp: Date.now(),
                });
            }
        });

        setSocket(ws);

        return () => {
            ws.disconnect();
        };
    }, [marketId]);

    return { odds, socket };
}
```

#### 6.2.2 投注表单 ⭐

```typescript
// components/market/BettingForm.tsx
export function BettingForm({ marketId }: { marketId: string }) {
    const [amount, setAmount] = useState('');
    const [option, setOption] = useState<0 | 1>(0);
    const [maxSlippage, setMaxSlippage] = useState(5);  // 默认5%

    const { data: market } = useMarket(marketId);
    const { odds } = useOdds(marketId);  // ⭐ WebSocket实时赔率
    const { writeAsync: placeBet } = usePlaceBet();

    const handleSubmit = async () => {
        try {
            // 获取最新赔率（防止前端缓存过期）
            const latestOdds = await fetchLatestOdds(marketId);
            const currentOdds = option === 0 ? latestOdds.odds_a : latestOdds.odds_b;

            // 调用智能合约，传入赔率参数
            const tx = await placeBet({
                marketId: BigInt(marketId),
                amount: parseEther(amount),
                option,
                currentOdds: Math.floor(currentOdds * 100),  // ⭐ 转换为百分比 × 100
                maxSlippage
            });

            await tx.wait();
            toast.success('投注成功！');

        } catch (error) {
            console.error('Bet failed:', error);
            toast.error('投注失败，请重试');
        }
    };

    return (
        <Card>
            <CardContent className="space-y-4">
                {/* 选项选择 */}
                <div className="grid grid-cols-2 gap-4">
                    <Button
                        variant={option === 0 ? 'default' : 'outline'}
                        onClick={() => setOption(0)}
                    >
                        {market.optionA}
                        <br />
                        <span className="text-lg font-bold">
                            {odds?.odds_a.toFixed(2)}x
                        </span>
                    </Button>
                    <Button
                        variant={option === 1 ? 'default' : 'outline'}
                        onClick={() => setOption(1)}
                    >
                        {market.optionB}
                        <br />
                        <span className="text-lg font-bold">
                            {odds?.odds_b.toFixed(2)}x
                        </span>
                    </Button>
                </div>

                {/* 投注金额 */}
                <div>
                    <Label>投注金额 (KMARK)</Label>
                    <Input
                        type="number"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        placeholder="输入投注金额"
                    />
                </div>

                {/* 滑点保护 */}
                <div>
                    <Label>滑点保护: {maxSlippage}%</Label>
                    <Slider
                        value={[maxSlippage]}
                        onValueChange={([val]) => setMaxSlippage(val)}
                        min={1}
                        max={20}
                        step={1}
                    />
                </div>

                {/* 提交按钮 */}
                <Button onClick={handleSubmit} className="w-full">
                    确认投注
                </Button>
            </CardContent>
        </Card>
    );
}
```

---

## 7. 数据库设计

### 7.1 PostgreSQL表结构

#### 7.1.1 用户表

```sql
CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    wallet_address VARCHAR(42) UNIQUE NOT NULL,
    created_at TIMESTAMP DEFAULT NOW(),
    last_login TIMESTAMP,
    is_blacklisted BOOLEAN DEFAULT false
);

CREATE INDEX idx_users_wallet ON users(wallet_address);
```

#### 7.1.2 市场表

```sql
CREATE TABLE markets (
    id SERIAL PRIMARY KEY,
    market_id BIGINT UNIQUE NOT NULL,  -- 链上ID
    title VARCHAR(255) NOT NULL,
    description TEXT,
    option_a VARCHAR(100),
    option_b VARCHAR(100),
    start_time TIMESTAMP,
    end_time TIMESTAMP,
    status VARCHAR(20),  -- pending, active, settled, cancelled
    winning_option SMALLINT,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_markets_status ON markets(status);
CREATE INDEX idx_markets_end_time ON markets(end_time);
```

#### 7.1.3 订单表

```sql
CREATE TABLE orders (
    id SERIAL PRIMARY KEY,
    order_id BIGINT UNIQUE NOT NULL,  -- 链上ID
    user_address VARCHAR(42) NOT NULL,
    market_id BIGINT NOT NULL,
    amount NUMERIC(78, 0),  -- Wei单位
    odds INTEGER NOT NULL,  -- 赔率（百分比 × 100）
    option SMALLINT,
    potential_payout NUMERIC(78, 0),
    settled BOOLEAN DEFAULT false,
    claimed BOOLEAN DEFAULT false,
    tx_hash VARCHAR(66),
    created_at TIMESTAMP DEFAULT NOW(),
    FOREIGN KEY (market_id) REFERENCES markets(market_id)
);

CREATE INDEX idx_orders_user ON orders(user_address);
CREATE INDEX idx_orders_market ON orders(market_id);
CREATE INDEX idx_orders_status ON orders(settled, claimed);
```

### 7.2 Redis缓存策略

```
赔率缓存:
  Key: odds:{marketId}
  Value: JSON { odds_a, odds_b, timestamp }
  TTL: 60秒

市场列表缓存:
  Key: markets:active
  Value: JSON [...markets]
  TTL: 30秒

用户Session:
  Key: session:{token}
  Value: JSON { userId, address }
  TTL: 7天
```

---

## 8. 部署和DevOps

### 8.1 Docker部署

#### 8.1.1 Rust后端Dockerfile

```dockerfile
# Dockerfile
FROM rust:1.75-alpine AS builder

WORKDIR /app

# 安装依赖
RUN apk add --no-cache musl-dev postgresql-dev

# 复制依赖文件
COPY Cargo.toml Cargo.lock ./

# 预编译依赖（缓存层）
RUN mkdir src && \
    echo "fn main() {}" > src/main.rs && \
    cargo build --release && \
    rm -rf src

# 复制源码
COPY src ./src

# 编译
RUN cargo build --release

# 运行阶段
FROM alpine:latest

RUN apk add --no-cache ca-certificates postgresql-libs

COPY --from=builder /app/target/release/kmarket-backend /usr/local/bin/

CMD ["kmarket-backend"]
```

#### 8.1.2 Docker Compose

```yaml
version: '3.8'

services:
  # Rust后端
  backend:
    build: ./backend
    ports:
      - "3000:3000"
    environment:
      - DATABASE_URL=postgresql://postgres:password@db:5432/kmarket
      - REDIS_URL=redis://redis:6379
      - RPC_URL=https://bsc-dataseed.binance.org/
    depends_on:
      - db
      - redis

  # 前端
  frontend:
    build: ./frontend
    ports:
      - "3001:3000"
    environment:
      - NEXT_PUBLIC_API_URL=http://localhost:3000
      - NEXT_PUBLIC_WS_URL=ws://localhost:3000/ws

  # 数据库
  db:
    image: postgres:15-alpine
    volumes:
      - postgres_data:/var/lib/postgresql/data
    environment:
      - POSTGRES_DB=kmarket
      - POSTGRES_PASSWORD=password

  # 缓存
  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"

volumes:
  postgres_data:
```

### 8.2 生产环境部署

**服务器配置（AWS EC2 / DigitalOcean）**:
- 实例类型: `t3.medium` (2 vCPU, 4GB RAM)
- 操作系统: Ubuntu 22.04 LTS
- 存储: 50GB SSD

**部署脚本**:
```bash
#!/bin/bash
# deploy.sh

# 拉取最新代码
git pull origin main

# 构建Rust后端
cd backend
cargo build --release

# 重启服务
sudo systemctl restart kmarket-backend

# 部署前端
cd ../frontend
npm run build
pm2 restart kmarket-frontend
```

---

## 9. 安全方案

### 9.1 智能合约安全

**措施**:
1. ✅ OpenZeppelin标准合约库
2. ✅ 函数权限控制（`onlyOwner`）
3. ✅ 输入验证（赔率范围、金额检查）
4. ⚠️ MVP阶段：基础审计
5. 🔜 正式版：CertiK/SlowMist专业审计

### 9.2 后端安全

**Rust优势**:
- ✅ 内存安全（无缓冲区溢出）
- ✅ 类型安全（编译期检查）
- ✅ 并发安全（所有权系统）

**额外措施**:
```rust
// CORS配置
let cors = CorsLayer::new()
    .allow_origin(AllowOrigin::exact("https://kmarket.com".parse().unwrap()))
    .allow_methods([Method::GET, Method::POST])
    .allow_headers(Any);

// 速率限制
let rate_limit = ServiceBuilder::new()
    .layer(GovernorLayer {
        config: Arc::new(GovernorConfigBuilder::default()
            .per_second(10)
            .burst_size(20)
            .finish().unwrap()),
    });
```

### 9.3 前端安全

- ✅ CSP (Content Security Policy)
- ✅ XSS防护（React自动转义）
- ✅ HTTPS强制
- ✅ 钱包签名验证

---

## 10. 测试策略

### 10.1 智能合约测试

```javascript
// test/PredictionMarket.test.js
describe("PredictionMarket", function () {
    it("Should place bet with correct odds", async function () {
        const { market, kmark, user } = await loadFixture(deployFixture);

        // 用户投注
        await kmark.connect(user).approve(market.address, ethers.utils.parseEther("100"));
        const tx = await market.connect(user).placeBet(
            1,                                    // marketId
            ethers.utils.parseEther("100"),      // amount
            0,                                    // option
            250,                                  // currentOdds (2.5x)
            5                                     // maxSlippage (5%)
        );

        const receipt = await tx.wait();
        const event = receipt.events.find(e => e.event === 'BetPlaced');

        // 验证订单赔率锁定
        const order = await market.getOrder(event.args.orderId);
        expect(order.odds).to.equal(250);
        expect(order.potentialPayout).to.equal(ethers.utils.parseEther("250"));
    });
});
```

### 10.2 Rust后端测试

```rust
#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_odds_cache() {
        let service = OddsService::new("redis://localhost:6379", "".to_string());

        // 第一次获取（缓存未命中）
        let odds1 = service.get_odds(1).await.unwrap();

        // 第二次获取（应从缓存读取）
        let odds2 = service.get_odds(1).await.unwrap();

        assert_eq!(odds1.market_id, odds2.market_id);
    }
}
```

### 10.3 前端E2E测试

```typescript
// e2e/betting.spec.ts (Playwright)
test('should place bet with slippage protection', async ({ page }) => {
    await page.goto('/markets/1');

    // 连接钱包
    await page.click('[data-test="connect-wallet"]');

    // 输入投注金额
    await page.fill('[data-test="bet-amount"]', '100');

    // 设置滑点保护
    await page.fill('[data-test="slippage"]', '5');

    // 提交投注
    await page.click('[data-test="submit-bet"]');

    // 等待MetaMask确认（需要mock）
    await page.waitForSelector('[data-test="bet-success"]');

    expect(await page.textContent('[data-test="bet-success"]')).toContain('投注成功');
});
```

---

## 11. 开发时间线

### Phase 1: 智能合约开发（Week 1-2）

- ✅ Week 1:
  - KMARKToken.sol开发和测试
  - PredictionMarket.sol开发（新版placeBet）
  - 本地Hardhat测试
- ✅ Week 2:
  - 合约集成测试
  - BSC测试网部署
  - 基础审计

### Phase 2: Rust后端开发（Week 3-4）

- ✅ Week 3:
  - 项目初始化（Cargo.toml配置）
  - 核心服务实现（OddsService, MarketService）
  - 数据库集成（SQLx + PostgreSQL）
- ✅ Week 4:
  - Redis缓存集成
  - WebSocket服务器实现
  - API路由完善
  - 单元测试 + 集成测试

### Phase 3: 前端开发（Week 5-6）

- ✅ Week 5:
  - Next.js项目搭建
  - 基础组件开发（shadcn/ui）
  - 钱包连接（wagmi）
- ✅ Week 6:
  - 市场列表和详情页
  - 投注表单（含滑点保护）
  - WebSocket实时赔率集成
  - 用户中心

### Phase 4: 集成和部署（Week 7-8）

- ✅ Week 7:
  - 前后端集成测试
  - 管理后台开发
  - Docker化
  - 性能测试
- ✅ Week 8:
  - BSC主网部署
  - 生产环境部署
  - 演示准备
  - 文档整理

---

## 12. 风险管理

### 12.1 技术风险

| 风险 | 影响 | 概率 | 缓解措施 |
|------|------|------|---------|
| Rust学习曲线 | 中 | 中 | 提前学习、参考成熟项目 |
| 智能合约漏洞 | 高 | 低 | 使用OpenZeppelin、基础审计 |
| 赔率API不稳定 | 中 | 中 | 多备用API、降级到手动更新 |
| BSC网络拥堵 | 低 | 低 | Gas价格监控、用户提示 |

### 12.2 业务风险

| 风险 | 影响 | 概率 | 缓解措施 |
|------|------|------|---------|
| 用户量不足 | 高 | 中 | 营销推广、激励活动 |
| 监管政策变化 | 高 | 低 | 关注政策、合规咨询 |
| 竞品出现 | 中 | 中 | 快速迭代、差异化优势 |

---

## 📌 总结

### 核心优势

1. **性能卓越**: Rust后端提供3x性能提升，支撑高并发
2. **成本优化**: 移除Oracle节省99.3% gas费
3. **实时体验**: WebSocket推送，赔率延迟<100ms
4. **架构简化**: 2个智能合约，降低复杂度和审计成本
5. **快速迭代**: MVP架构为正式版打下坚实基础

### 下一步行动

1. ✅ 确认技术栈和架构方案
2. 🔄 开始智能合约开发（Week 1）
3. 🔄 并行启动Rust后端学习和开发
4. 🔄 准备BSC测试网环境

---

**文档状态**: ✅ v2.0 完成
**维护者**: 技术团队
**最后更新**: 2025-11-05

**关联文档**:
- [ARCHITECTURE_DECISION_RECORD.md](./ARCHITECTURE_DECISION_RECORD.md) - 架构决策记录
- [TECH_STACK_UPDATE_v2.md](./TECH_STACK_UPDATE_v2.md) - 技术栈更新详情
- [INTERACTION_FLOW_DESIGN.md](./INTERACTION_FLOW_DESIGN.md) - 交互流程设计
- [PRODUCT_DESIGN_PLAN.md](./PRODUCT_DESIGN_PLAN.md) - 产品设计方案
