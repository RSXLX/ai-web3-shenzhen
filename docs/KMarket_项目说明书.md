# KMarket 项目说明书

> **版本**: v1.0  
> **日期**: 2026-01-12  
> **目标读者**: 技术评审  
> **状态**: Step 1-5 完成

---

## 目录

1. [项目概述](#1-项目概述)
2. [术语表](#2-术语表)
3. [系统架构概览](#3-系统架构概览)
4. [用户下单全流程（重点）](#4-用户下单全流程重点)
5. [智能合约完整分析](#5-智能合约完整分析)
6. [数据模型](#6-数据模型)
7. [API/接口契约](#7-api接口契约)
8. [后台任务与异步机制](#8-后台任务与异步机制)
9. [差距分析 Gap](#9-差距分析-gap)
10. [路线图 Roadmap](#10-路线图-roadmap)

---

## 1. 项目概述

### 1.1 核心定位

**KMarket** 是基于 BSC 链的体育预测市场平台，用户可对 NBA 赛事进行预测下注，通过智能合约实现去中心化结算。

### 1.2 核心价值

| 价值点 | 说明 |
|--------|------|
| **赔率锁定** | 用户下单时赔率链上锁定，避免滑点 |
| **无 Oracle 依赖** | 赔率由后端计算并验证，无需第三方预言机 |
| **链上结算** | 比赛结束后自动链上结算和奖励发放 |
| **KMARK 代币** | 平台治理代币，用于投注和奖励激励 |

[FACT|code]

---

## 2. 术语表

| 术语 | 说明 |
|------|------|
| Market | 预测市场（一场可投注的比赛） |
| Order | 用户下注订单 |
| Odds (赔率) | 以 bps 表示，10000 = 1.0x，19000 = 1.9x |
| Option | 选项，0/1 = 主队/客队 |
| Cash-out | 提前平仓，按当前赔率计算盈亏 |
| SSE | Server-Sent Events，实时数据推送 |
| KMARK | 平台 ERC-20 代币 |

---

## 3. 系统架构概览

### 3.1 整体架构图

```mermaid
flowchart TB
    subgraph Users["👤 用户层"]
        direction LR
        Wallet["钱包 (MetaMask)"]
        WebApp["Web 前端 (Vue.js)"]
        AdminApp["Admin 后台 (Vue.js)"]
    end

    subgraph Gateway["🌐 API 网关层"]
        direction TB
        Nginx["Nginx / Proxy"]
        CORS["CORS 中间件"]
        Auth["认证中间件<br/>JWT / SIWE"]
    end

    subgraph RustBackend["⚙️ Rust 后端 (Actix-Web 4.x)"]
        direction TB
        
        subgraph Routes["路由层 (27 模块)"]
            OrdersRoute["orders.rs<br/>下单/Cash-out"]
            SportsRoute["sports_live.rs<br/>实时数据/SSE"]
            MarketsRoute["markets.rs<br/>市场查询"]
            RewardsRoute["rewards.rs<br/>签到/奖励"]
            AdminRoute["admin_*.rs<br/>管理接口"]
        end
        
        subgraph Core["核心服务"]
            OddsValidator["OddsValidator<br/>赔率校验"]
            ChainService["ChainService<br/>链上交互"]
            TxWorker["TxWorker<br/>交易队列"]
        end
        
        subgraph Workers["后台 Workers"]
            PayoutWorker["PayoutWorker<br/>奖励发放"]
            LimitOrderDaemon["LimitOrderDaemon<br/>限价撮合"]
            RecoveryDaemon["RecoveryDaemon<br/>订单恢复"]
        end
        
        State["AppState<br/>DB Pool + Channel + Lock"]
    end

    subgraph DataLayer["💾 数据层"]
        direction TB
        PostgreSQL["PostgreSQL 14+<br/>13 张业务表"]
        OddsTicks["odds_ticks<br/>赔率时序数据"]
    end

    subgraph External["🔌 外部服务"]
        direction TB
        NBAService["Python NBA Service<br/>Flask (Port 5000)"]
        TheRundown["TheRundown API<br/>实时赔率"]
        NBAAPI["NBA Stats API<br/>比分数据"]
    end

    subgraph Blockchain["⛓️ BSC Testnet (Chain ID: 97)"]
        direction LR
        PredictionMarket["PredictionMarket<br/>预测市场合约"]
        KMARKToken["KMARK Token<br/>ERC-20"]
        Web3Provider["RPC Provider<br/>(ethers-rs)"]
    end

    %% 用户交互
    Wallet <--> WebApp
    WebApp --> Nginx
    AdminApp --> Nginx

    %% 网关到后端
    Nginx --> CORS --> Auth --> Routes

    %% 路由到核心
    OrdersRoute --> OddsValidator
    OrdersRoute --> State
    SportsRoute --> State
    MarketsRoute --> State
    RewardsRoute --> State
    AdminRoute --> ChainService

    %% 核心到状态
    OddsValidator --> State
    ChainService --> TxWorker
    TxWorker --> State

    %% Workers
    PayoutWorker --> State
    LimitOrderDaemon --> State
    RecoveryDaemon --> State

    %% 数据层
    State --> PostgreSQL
    SportsRoute --> OddsTicks
    NBAService --> PostgreSQL
    NBAService --> OddsTicks

    %% 外部服务
    NBAService --> TheRundown
    NBAService --> NBAAPI

    %% 区块链
    ChainService --> Web3Provider
    TxWorker --> Web3Provider
    PayoutWorker --> Web3Provider
    Web3Provider --> PredictionMarket
    Web3Provider --> KMARKToken

    %% 钱包直接链上交互
    Wallet -.->|"approve / balanceOf"| KMARKToken
```

[FACT|code]

### 3.2 模块架构图

```mermaid
flowchart TB
    subgraph Frontend["前端层"]
        Web["Web 前端<br/>Vue.js + Vite"]
        Admin["Admin 后台<br/>Vue.js"]
    end
    
    subgraph Backend["Rust 后端 (Actix-Web)"]
        API["API 网关<br/>Port 8080"]
        Routes["27 路由模块"]
        State["AppState<br/>DB+Redis+Chain"]
        Workers["后台 Workers"]
    end
    
    subgraph Data["数据层"]
        PG["PostgreSQL<br/>13 表"]
        NBA["Python NBA Service<br/>Port 5000"]
    end
    
    subgraph Chain["BSC Testnet"]
        PM["PredictionMarket<br/>合约"]
        Token["KMARK Token"]
    end
    
    Web --> API
    Admin --> API
    API --> Routes
    Routes --> State
    State --> PG
    State --> PM
    NBA --> PG
    Workers --> PM
    Workers --> Token
```

[FACT|code]

### 3.3 技术栈

| 层次 | 技术 | 版本 |
|------|------|------|
| 前端 | Vue.js 3 + Vite | - |
| 后端 | Rust + Actix-Web | 4.4+ |
| 数据服务 | Python + Flask | 3.10+ |
| 数据库 | PostgreSQL + sqlx | 14+ |
| 链上 | Solidity + ethers-rs | 0.8.20 |

### 3.4 数据流向说明

| 数据流 | 路径 | 说明 |
|--------|------|------|
| **用户下单** | 前端 → 后端 → DB → 链上 | 订单先落库，再异步上链 |
| **实时赔率** | TheRundown → NBA服务 → DB → SSE → 前端 | 多数据源容错 |
| **结算流程** | 管理员 → 后端 → 链上 → DB | 链上结算后同步 DB 状态 |
| **奖励发放** | PayoutWorker → 链上 → DB | 异步 mint KMARK 给用户 |



## 4. 用户下单全流程（重点）

### 4.1 流程图

```mermaid
sequenceDiagram
    autonumber
    participant U as 用户钱包
    participant F as 前端
    participant B as 后端 API
    participant DB as PostgreSQL
    participant Q as 交易队列
    participant C as BSC 智能合约
    
    U->>F: 选择比赛和下注金额
    F->>B: GET /orders/sign-message
    B-->>F: 返回签名消息模板
    U->>F: 钱包签名
    F->>B: POST /orders/address
    
    Note over B: 1. 地址验证
    Note over B: 2. 用户查询/创建
    Note over B: 3. 余额验证
    B->>DB: 查询用户余额
    DB-->>B: 返回余额
    
    alt 余额不足
        B-->>F: 422 INSUFFICIENT_FUNDS
    end
    
    Note over B: 4. 赔率校验
    B->>DB: 查询最新 odds_ticks
    DB-->>B: 返回赔率数据
    
    alt 赔率过期/偏差过大
        B-->>F: 422 ODDS_VALIDATION_FAILED
    end
    
    Note over B: 5. 创建订单
    B->>DB: INSERT orders
    B->>DB: INSERT order_audits
    
    Note over B: 6. 扣减本地余额
    B->>DB: UPDATE users.kmark_balance
    
    Note over B: 7. 构建链上交易
    B->>Q: 推送 RelayerTask
    
    B-->>F: 202 Accepted (orderId, pending)
    
    Note over Q,C: 异步执行
    Q->>C: placeBet(marketId, amount, odds, option)
    C-->>Q: 交易确认
    Q->>DB: UPDATE orders.onchain_status
```

[FACT|code] 基于 `orders.rs:583-873`

### 4.2 步骤详解

| 步骤 | 说明 | 关键代码位置 |
|------|------|-------------|
| 1 | **地址格式验证** | 42位地址，0x开头 |
| 2 | **用户查询/创建** | 根据钱包地址查找用户，不存在则自动创建 |
| 3 | **余额验证** | 支持本地模式 (`USE_LOCAL_BALANCE=true`) 和链上模式 |
| 4 | **赔率校验** | 市价单：赔率时效5秒，偏差≤500bps；限价单：目标±50%，范围[1.01,50] |
| 5 | **订单创建** | 写入 `orders` 表 + `order_audits` 审计 |
| 6 | **余额扣减** | 更新 `users.kmark_balance`（仅本地模式） |
| 7 | **链上任务** | 构建 `placeBet` 调用，推送至 mpsc channel |

### 4.3 限价单边界校验

| 校验项 | 规则 | 错误码 |
|--------|------|--------|
| 目标赔率范围 | 当前赔率 ±50% | `LIMIT_ODDS_OUT_OF_RANGE` |
| 绝对赔率边界 | [1.01, 50.00] | `LIMIT_ODDS_INVALID` |
| 单笔金额上限 | 10,000 KMARK | `AMOUNT_EXCEEDS_LIMIT` |

[FACT|code] 基于 `orders.rs:641-676`

### 4.4 Cash-out 平仓流程

```mermaid
flowchart TD
    A[用户请求报价] -->|GET /orders/{id}/cash-out-quote| B{验证订单状态}
    B -->|status != placed| C[返回错误]
    B -->|status == placed| D[获取实时赔率]
    D --> E[计算平仓价值]
    E --> F["返回报价<br/>有效期5秒"]
    
    F --> G[用户确认平仓]
    G -->|POST /orders/{id}/cash-out| H{滑点检查}
    H -->|超过容忍度| I[SLIPPAGE_EXCEEDED]
    H -->|通过| J[更新订单状态]
    J --> K[退还平仓价值]
    K --> L[写入审计日志]
    L --> M[返回成功]
```

**平仓价值计算公式**:
```
cash_out_value = margin × (current_odds / entry_odds) × (1 - fee_rate)
profit = cash_out_value - margin
```

[FACT|code] 基于 `orders.rs:904-1022`

---

## 5. 智能合约完整分析

### 5.1 合约概览

| 合约 | 文件 | 功能 |
|------|------|------|
| `PredictionMarket` | `PredictionMarket.sol` (779行) | 核心预测市场 |
| `KMARKToken` | `KMARKToken.sol` | 平台 ERC-20 代币 |

[FACT|code]

### 5.2 核心数据结构

```solidity
struct Market {
    uint256 id;
    string title;
    string optionA;           // 主队
    string optionB;           // 客队
    uint256 startTime;
    uint256 endTime;
    MarketStatus status;      // Pending/Active/Settled/Cancelled
    SettlementResult result;  // None/OptionA/OptionB/Draw
    uint256 totalBetsA;
    uint256 totalAmountA;
    uint256 platformFeeRate;  // 默认 250 bps = 2.5%
}

struct Order {
    address user;
    uint256 amount;
    uint256 odds;             // 锁定赔率 (bps)
    uint8 option;             // 0=A, 1=B
    uint256 potentialPayout;
    bool settled;
    bool claimed;
}
```

[FACT|code]

### 5.3 核心函数

| 函数 | 权限 | Gas | 说明 |
|------|------|-----|------|
| `createMarket()` | Owner | ~150k | 创建市场 |
| `placeBet()` | Public | ~80k | 用户下注，赔率锁定 |
| `placeBatchBets()` | Public | ~60k/笔 | 批量下注 (≤20笔) |
| `settleMarket()` | Owner | ~200k+ | 结算市场，自动分配奖励 |
| `claimReward()` | Public | ~45k | 领取单个订单奖励 |
| `claimBatchRewards()` | Public | ~30k/笔 | 批量领取 (≤50笔) |

[FACT|code]

### 5.4 安全机制

| 机制 | 实现 |
|------|------|
| **重入攻击防护** | `ReentrancyGuard` |
| **紧急暂停** | `paused` 状态变量 + `whenNotPaused` 修饰符 |
| **状态机验证** | 市场状态转换校验 |
| **赔率边界** | [1.0x, 100x] 即 [100, 10000] bps |
| **金额边界** | [1, 1,000,000] KMARK |

[FACT|code]

### 5.5 事件 (Events)

```solidity
event MarketCreated(uint256 marketId, string title, ...);
event BetPlaced(uint256 orderId, address user, uint256 amount, uint256 odds, ...);
event MarketSettled(uint256 marketId, SettlementResult result);
event RewardClaimed(uint256 orderId, address user, uint256 amount);
```

[FACT|code]

---

## 6. 数据模型

### 6.1 表关系图

```mermaid
erDiagram
    users ||--o{ orders : places
    markets ||--o{ orders : contains
    orders ||--o| payout_claims : has
    orders ||--o{ order_audits : logs
    daily_checkins ||--o{ claims : triggers
    nba_teams ||--o{ nba_players : has
    markets }o--|| odds_ticks : references
```

### 6.2 核心表

| 表 | 用途 | 主要字段 |
|----|------|----------|
| `users` | 用户 | address, kmark_balance, total_pnl |
| `markets` | 市场 | market_id, status, odds_home_bps, live_odds_* |
| `orders` | 订单 | order_id, amount, odds, status, close_pnl |
| `odds_ticks` | 赔率时序 | match_id, ts, home_odds, away_odds |
| `payout_claims` | 领取队列 | order_id, amount_wei, tx_hash, status |

[FACT|doc]

---

## 7. API/接口契约

### 7.1 主要路由

| 域 | 路径 | 方法 | 说明 |
|----|------|------|------|
| **订单** | `/orders/address` | POST | 按地址下单 |
| | `/orders/{id}/cash-out-quote` | GET | 平仓报价 |
| | `/orders/{id}/cash-out` | POST | 执行平仓 |
| **体育** | `/sports/live/stream` | GET (SSE) | 实时数据流 |
| | `/sports/history/odds` | GET | 历史赔率 |
| **奖励** | `/rewards/checkin` | POST | 签到 |
| | `/rewards/claim/status` | GET | 领取状态 |
| **管理** | `/admin/onchain/markets/create` | POST | 创建链上市场 |

[FACT|doc]

---

## 8. 后台任务与异步机制

| 任务 | 职责 | 触发方式 |
|------|------|----------|
| `tx_worker` | 处理链上交易队列 | mpsc channel |
| `payout_worker` | 处理订单奖励发放 | 轮询 payout_claims |
| `limit_order_daemon` | 限价单撮合 | 赔率变动时触发 |
| `order_recovery_daemon` | 恢复中断订单 | 定时扫描 |

[FACT|code]

---

## 9. 差距分析 Gap

| # | 目标能力 | 现状 | 差距 | 方案 | 优先级 |
|---|----------|------|------|------|--------|
| 1 | 分布式追踪 | 仅 tracing 日志 | 缺乏跨服务追踪 | 集成 OpenTelemetry | P2 |
| 2 | 指标监控 | 无 | 缺乏 Prometheus 指标 | 添加 actix-web-prom | P1 |
| 3 | 链上事件监听 | 文档设计有，实现不完整 | EventListener 未落地 | 完善 eth 模块 | P1 |
| 4 | 多链支持 | 仅 BSC Testnet | 缺乏主网/多链 | 抽象 ChainService | P2 |
| 5 | 测试覆盖 | 19 个集成测试 | 缺乏单元测试和覆盖率 | 补充关键路径测试 | P2 |

[INFERENCE]

---

## 10. 路线图 Roadmap

### M1：基础可用（第1-4周）

**目标**: 核心下单/结算流程稳定

| 任务 | 模块 | 验收标准 |
|------|------|----------|
| 完善赔率校验边界 | orders.rs | 市价单5s过期，限价单±50%范围 |
| 链上事件监听 | onchain | 订单状态实时同步 |
| Cash-out 端到端测试 | orders.rs | 滑点检查通过率>99% |
| 限价单撮合优化 | sports_live.rs | 赔率变动1s内触发撮合 |
| 添加 Prometheus 指标 | middleware | QPS/延迟/错误率可观测 |

### M2：完善与扩展（第5-8周）

**目标**: 管理后台功能完整，数据分析能力

| 任务 | 模块 | 验收标准 |
|------|------|----------|
| 管理后台市场结算 | admin_markets.rs | 一键结算+链上同步 |
| 用户资产看板 | wallet.rs | 余额/持仓/历史展示 |
| 赔率历史图表 | sports_live.rs | 支持分时段聚合查询 |
| TheRundown 赔率全量接入 | nba-service | 覆盖所有NBA比赛 |
| OpenTelemetry 集成 | state.rs | 跨服务 Trace 可查 |

### M3：优化与规模化（第9-12周）

**目标**: 性能优化，准备主网上线

| 任务 | 模块 | 验收标准 |
|------|------|----------|
| 合约升级为 UUPS 代理 | contracts | 支持无缝升级 |
| 多 RPC 负载均衡 | provider_pool.rs | 单节点故障自动切换 |
| Redis 缓存集成 | state.rs | 热点数据命中率>90% |
| BSC Mainnet 部署 | deploy | 合约+后端主网可用 |
| 压力测试 | - | 单节点 QPS>1000 |

---

## 附录

### A. 关键代码入口

| 模块 | 文件路径 |
|------|----------|
| 下单核心 | `apps/backend/src/routes/orders.rs` |
| 实时数据 | `apps/backend/src/routes/sports_live.rs` |
| 链上交互 | `apps/backend/src/onchain/` |
| 智能合约 | `contracts/contracts/PredictionMarket.sol` |
| NBA服务 | `apps/nba-service/app.py` |

### B. 环境变量

```env
DATABASE_URL=postgres://...
RPC_URL=https://bsc-testnet...
CONTRACT_ADDRESS=0x...
TOKEN_ADDRESS=0x...
USE_LOCAL_BALANCE=true  # 测试模式
ONCHAIN_ETH_ENABLED=true
```

---

*文档生成时间: 2026-01-12*
