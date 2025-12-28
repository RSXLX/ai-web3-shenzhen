# KMarket 后端功能总结

> 生成日期: 2025-12-23  
> 项目: kmarket-backend  
> 技术栈: Rust + Actix-Web + PostgreSQL + Ethers

---

## 📋 目录

- [1. 概述](#1-概述)
- [2. 核心技术架构](#2-核心技术架构)
- [3. 功能板块划分](#3-功能板块划分)
  - [3.1 市场管理模块](#31-市场管理模块)
  - [3.2 订单系统模块](#32-订单系统模块)
  - [3.3 用户管理模块](#33-用户管理模块)
  - [3.4 体育赛事数据模块](#34-体育赛事数据模块)
  - [3.5 实时赔率与模拟模块](#35-实时赔率与模拟模块)
  - [3.6 链上操作模块](#36-链上操作模块)
  - [3.7 奖励系统模块](#37-奖励系统模块)
  - [3.8 管理后台模块](#38-管理后台模块)
  - [3.9 AI 代理模块](#39-ai-代理模块)
  - [3.10 支付与钱包模块](#310-支付与钱包模块)
  - [3.11 工具与辅助模块](#311-工具与辅助模块)
- [4. 数据库架构](#4-数据库架构)
- [5. 后台任务与守护进程](#5-后台任务与守护进程)
- [6. API 路由总览](#6-api-路由总览)
- [7. 部署与配置](#7-部署与配置)

---

## 1. 概述

**KMarket Backend** 是一个基于 Rust 构建的高性能预测市场后端系统，专注于体育赛事（特别是 NBA）的实时赔率交易。系统采用微服务架构设计，集成了链上操作、实时数据流、AI 代理等先进功能。

### 核心特性

- ⚡ **高性能**: 基于 Actix-Web 异步框架，支持高并发请求
- 🔗 **链上集成**: 通过 Ethers.rs 与以太坊智能合约交互
- 📊 **实时数据**: WebSocket 实时推送赔率和比赛事件
- 🤖 **AI 代理**: 集成智能聊天代理，提供自然语言交互
- 🎯 **NBA 专注**: 深度集成 NBA 数据，支持球队、球员、赛程管理
- 💰 **奖励机制**: 完整的每日签到和代币奖励系统

---

## 2. 核心技术架构

### 技术栈

| 组件 | 技术选型 | 用途 |
|------|---------|------|
| **Web 框架** | Actix-Web 4.4 | HTTP 服务器和路由 |
| **数据库** | PostgreSQL + SQLx | 数据持久化 |
| **链上交互** | Ethers 2.0 | 智能合约调用 |
| **实时通信** | Actix-WS + Tokio Stream | WebSocket 实时推送 |
| **认证** | JWT + Argon2 | 身份验证和密码加密 |
| **日志** | Tracing + Tracing-Subscriber | 分布式追踪 |
| **异步运行时** | Tokio 1.35 | 异步任务调度 |

### 项目结构

```
kmarket-backend/
├── src/
│   ├── main.rs              # 应用入口
│   ├── state.rs             # 全局状态管理
│   ├── routes/              # API 路由层
│   ├── repository/          # 数据访问层
│   ├── models/              # 数据模型
│   ├── onchain/             # 链上操作
│   ├── utils/               # 工具函数
│   ├── risk_daemon.rs       # 风险控制守护进程
│   └── claims_worker.rs     # 奖励发放工作进程
├── migrations/              # 数据库迁移脚本
├── scripts/                 # 运维脚本
└── tests/                   # 测试文件
```

---

## 3. 功能板块划分

### 3.1 市场管理模块

#### 核心文件
- [markets.rs](file:///c:/Users/94447/Desktop/crypto/doc/KMarket/KM-main/kmarket-backend/src/routes/markets.rs)
- [market_repo.rs](file:///c:/Users/94447/Desktop/crypto/doc/KMarket/KM-main/kmarket-backend/src/repository/market_repo.rs)
- [admin_markets.rs](file:///c:/Users/94447/Desktop/crypto/doc/KMarket/KM-main/kmarket-backend/src/routes/admin_markets.rs)

#### 主要功能
- **市场 CRUD**: 创建、查询、更新、删除预测市场
- **市场状态管理**: `Pending` → `Active` → `Closed` → `Settled` → `Cancelled`
- **市场结算**: 自动/手动结算市场并分配收益
- **链上绑定**: 将数据库市场与链上市场地址关联
- **市场统计**: 总交易量、总注单数、当前敞口等

#### API 端点
```
GET    /api/v1/markets              # 获取市场列表
POST   /api/v1/markets              # 创建市场
GET    /api/v1/markets/{id}         # 获取市场详情
PUT    /api/v1/markets/{id}         # 更新市场状态
DELETE /api/v1/markets/{id}         # 删除市场
GET    /api/v1/markets/{id}/stats   # 获取市场统计
```

#### 关键特性
- 支持 NBA 比赛自动创建市场
- 链上市场 ID 绑定建议算法
- 市场去重功能（基于 `api_match_id`）
- 实时赔率更新（`live_odds_home_bps` / `live_odds_away_bps`）

---

### 3.2 订单系统模块

#### 核心文件
- [orders.rs](file:///c:/Users/94447/Desktop/crypto/doc/KMarket/KM-main/kmarket-backend/src/routes/orders.rs)
- [order_repo.rs](file:///c:/Users/94447/Desktop/crypto/doc/KMarket/KM-main/kmarket-backend/src/repository/order_repo.rs)
- [admin_orders.rs](file:///c:/Users/94447/Desktop/crypto/doc/KMarket/KM-main/kmarket-backend/src/routes/admin_orders.rs)

#### 主要功能
- **订单创建**: 支持异步链上下单（通过中继器）
- **订单状态**: `Placed` → `Settled` / `Cancelled` / `Liquidated`
- **订单结算**: 自动计算收益并更新用户余额
- **订单索赔**: 用户主动认领赢利订单
- **风险管理**: 实时监控订单亏损并自动清算

#### API 端点
```
POST   /api/v1/orders                    # 创建订单
GET    /api/v1/orders/{id}               # 获取订单详情
PUT    /api/v1/orders/{id}               # 更新订单状态
DELETE /api/v1/orders/{id}               # 取消订单
POST   /api/v1/orders/{id}/claim         # 索赔订单
GET    /api/v1/users/{address}/orders    # 获取用户订单列表
GET    /api/v1/users/{address}/stats     # 获取用户统计
```

#### 异步链上交易流程
1. 用户提交订单 → 后端验证并记录（状态: `PENDING`）
2. 中继器签名交易并发送到链上
3. 后端监听交易状态 → 更新 `tx_hash` 和 `onchain_status`
4. 交易确认后更新订单状态为 `Placed`

#### 关键特性
- **中继器池**: 支持多个中继器地址轮流签名
- **Nonce 管理**: 自动维护每个中继器的 Nonce
- **交易恢复**: 启动时自动恢复未完成的链上交易
- **签名存储**: 保存交易签名用于后续验证

---

### 3.3 用户管理模块

#### 核心文件
- [users.rs](file:///c:/Users/94447/Desktop/crypto/doc/KMarket/KM-main/kmarket-backend/src/routes/users.rs)
- [user_auth.rs](file:///c:/Users/94447/Desktop/crypto/doc/KMarket/KM-main/kmarket-backend/src/routes/user_auth.rs)
- [user_repo.rs](file:///c:/Users/94447/Desktop/crypto/doc/KMarket/KM-main/kmarket-backend/src/repository/user_repo.rs)
- [admin_users.rs](file:///c:/Users/94447/Desktop/crypto/doc/KMarket/KM-main/kmarket-backend/src/routes/admin_users.rs)

#### 主要功能
- **钱包登录**: 基于 SIWE (Sign-In with Ethereum) 的去中心化登录
- **用户资料**: 支持用户名、邮箱、Twitter 社交绑定
- **用户状态**: `Active` / `Inactive` / `Blacklisted` / `Whitelisted`
- **会话管理**: JWT Token 身份验证

#### API 端点
```
POST   /api/v1/auth/siwe/nonce          # 获取 SIWE Nonce
POST   /api/v1/auth/siwe/verify         # 验证 SIWE 签名并登录
POST   /api/v1/auth/logout              # 登出
GET    /api/v1/users/{address}/profile  # 获取用户资料
PUT    /api/v1/users/{address}/profile  # 更新用户资料
DELETE /api/v1/users/{address}/social/twitter  # 断开 Twitter 绑定
```

#### 关键特性
- **无密码登录**: 通过钱包签名验证身份
- **社交绑定**: 支持 Twitter 和其他社交平台（存储在 JSONB 字段）
- **版本控制**: 使用乐观锁防止并发更新冲突
- **Leaderboard**: 用户排行榜功能

---

### 3.4 体育赛事数据模块

#### 核心文件
- [sports.rs](file:///c:/Users/94447/Desktop/crypto/doc/KMarket/KM-main/kmarket-backend/src/routes/sports.rs)
- [admin_nba.rs](file:///c:/Users/94447/Desktop/crypto/doc/KMarket/KM-main/kmarket-backend/src/routes/admin_nba.rs)

#### 主要功能
- **NBA 球队管理**: 导入和查询 NBA 30 支球队数据
- **NBA 球员管理**: 导入和查询球员信息（位置、年龄、照片等）
- **赛程管理**: 管理 NBA 赛程（`fixtures` 表）
- **比赛状态**: `Scheduled` → `Live` → `Finished`

#### 数据库表结构
```sql
-- NBA 球队表
CREATE TABLE nba_teams (
    team_id BIGINT PRIMARY KEY,
    full_name VARCHAR(100),
    abbreviation VARCHAR(10),
    city VARCHAR(100),
    conference VARCHAR(50),    -- Eastern / Western
    division VARCHAR(50),      -- Atlantic / Central / Southeast / Northwest / Pacific / Southwest
    logo_url VARCHAR(255)
);

-- NBA 球员表
CREATE TABLE nba_players (
    player_id BIGINT PRIMARY KEY,
    team_id BIGINT REFERENCES nba_teams(team_id),
    full_name VARCHAR(100),
    position VARCHAR(50),
    jersey_number VARCHAR(10),
    age INTEGER,
    height VARCHAR(20),
    weight VARCHAR(20),
    photo_url VARCHAR(255),
    active BOOLEAN DEFAULT TRUE
);

-- 赛程表
CREATE TABLE fixtures (
    external_id VARCHAR(50) PRIMARY KEY,  -- e.g. "0022400001"
    home_team_id BIGINT REFERENCES nba_teams(team_id),
    away_team_id BIGINT REFERENCES nba_teams(team_id),
    start_time TIMESTAMPTZ NOT NULL,
    status VARCHAR(20) DEFAULT 'Scheduled',
    home_score INTEGER,
    away_score INTEGER
);
```

#### API 端点
```
GET  /api/v1/sports/fixtures            # 获取赛程列表
GET  /api/v1/sports/nba/teams           # 获取 NBA 球队
GET  /api/v1/sports/nba/players         # 获取 NBA 球员
GET  /api/v1/sports/teams/{id}          # 获取球队详情
POST /api/v1/admin/nba/teams/import     # 导入球队数据（管理员）
POST /api/v1/admin/nba/players/import   # 导入球员数据（管理员）
GET  /api/v1/admin/nba/teams/resolve    # 模糊搜索球队
```

#### 关键特性
- **数据导入**: 支持批量导入 NBA 官方 API 数据
- **模糊搜索**: 支持按球队名/城市/缩写搜索
- **赛程视图**: 创建 `sports_fixtures_view` 聚合查询
- **自动绑定**: 赛程自动关联球队信息

---

### 3.5 实时赔率与模拟模块

#### 核心文件
- [sports_live.rs](file:///c:/Users/94447/Desktop/crypto/doc/KMarket/KM-main/kmarket-backend/src/routes/sports_live.rs) (63KB, 最大的路由文件)

#### 主要功能
- **实时赔率推送**: WebSocket 实时推送赔率变化
- **赔率历史**: 存储和查询历史赔率数据（`odds_ticks` 表）
- **比赛事件**: 记录进球、罚牌、换人等稀疏事件（`match_events` 表）
- **赔率模拟**: 生成模拟赔率数据用于测试

#### API 端点
```
# 实时推送
GET  /api/v1/sports/live/stream         # WebSocket 赔率流
GET  /api/v1/sports/live/view           # SSE 赔率视图（已弃用）

# 数据录入（供数据适配器调用）
POST /api/v1/sports/live/odds           # 推送赔率数据
POST /api/v1/sports/live/scores         # 推送比分数据
POST /api/v1/sports/live/events         # 推送比赛事件
POST /api/v1/sports/live/finish         # 标记比赛结束

# 历史查询
GET  /api/v1/odds_ticks/history         # 获取历史赔率点
GET  /api/v1/odds_ticks/latest          # 获取最新赔率
GET  /api/v1/sports/history/odds        # 获取历史赔率聚合
GET  /api/v1/sports/history/events      # 获取历史事件

# 模拟功能
POST /api/v1/sports/live/sim/start      # 启动赔率模拟
POST /api/v1/sports/live/sim/stop       # 停止赔率模拟
GET  /api/v1/sports/live/odds/random    # 获取随机赔率（测试用）
```

#### 赔率数据结构
```sql
CREATE TABLE odds_ticks (
    id BIGSERIAL PRIMARY KEY,
    match_id TEXT NOT NULL,
    ts TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    home_odds NUMERIC(6,2) NOT NULL,      -- 主队赔率（欧洲盘）
    away_odds NUMERIC(6,2) NOT NULL,      -- 客队赔率
    
    -- TheRundown API 扩展字段
    affiliate_id INT,                     -- 博彩公司 ID（1=Pinnacle, 3=FanDuel）
    affiliate_name TEXT,                  -- 博彩公司名称
    american_home INT,                    -- 美式赔率（-150, +200）
    american_away INT,
    spread_home NUMERIC(5,1),             -- 让分盘
    total_over NUMERIC(5,1),              -- 大小盘
    line_status TEXT DEFAULT 'active',    -- 盘口状态
    is_opening BOOLEAN DEFAULT false,     -- 是否开盘赔率
    
    source TEXT,                          -- 数据源
    meta JSONB                            -- 额外元数据
);
```

#### WebSocket 协议
```json
// 客户端订阅
{"type": "subscribe", "match_id": "LA-Lakers-vs-Boston-Celtics"}

// 服务端推送
{
  "type": "odds",
  "match_id": "LA-Lakers-vs-Boston-Celtics",
  "ts": "2025-12-23T10:05:27Z",
  "home_odds": 1.85,
  "away_odds": 2.10,
  "spread_home": -5.5,
  "total_over": 215.5,
  "affiliate_name": "Pinnacle"
}
```

#### 关键特性
- **多博彩公司支持**: 集成 TheRundown API，支持多家博彩公司赔率
- **赔率转换**: 自动转换美式赔率 ↔ 欧洲盘
- **实时广播**: 使用 Tokio Broadcast Channel 实现多客户端广播
- **模拟引擎**: 内置赔率模拟器，支持自定义波动参数

---

### 3.6 链上操作模块

#### 核心文件
- `onchain/eth.rs` - 以太坊合约交互
- `onchain/tx_worker.rs` - 交易中继工作线程
- `onchain/nonce_manager.rs` - Nonce 管理器
- `onchain/provider_pool.rs` - RPC 提供者池
- `onchain/chain_service.rs` - 通用链服务抽象
- [admin_onchain.rs](file:///c:/Users/94447/Desktop/crypto/doc/KMarket/KM-main/kmarket-backend/src/routes/admin_onchain.rs)

#### 主要功能
- **智能合约调用**: 通过 Ethers.rs 调用市场合约和代币合约
- **交易中继**: 后端代用户签名并广播交易
- **Gas 管理**: 自动估算和设置 Gas Price / Gas Limit
- **交易恢复**: 启动时恢复未完成的链上交易

#### 支持的链上操作
```rust
// 市场合约操作
- create_market()         // 创建链上市场
- update_market_status()  // 更新市场状态
- settle_market()         // 结算市场
- cancel_market()         // 取消市场
- withdraw_platform_fee() // 提取平台手续费

// 代币合约操作（KMARK Token）
- mint_kmark()            // 铸造奖励代币
- transfer()              // 转账代币
```

#### API 端点
```
# 管理员链上操作
POST /api/v1/admin/onchain/markets/create              # 创建链上市场
POST /api/v1/admin/onchain/markets/create-market       # 创建 NBA 市场并绑定
PUT  /api/v1/admin/onchain/markets/{id}/status         # 更新链上市场状态
POST /api/v1/admin/onchain/markets/{id}/settle         # 结算链上市场
POST /api/v1/admin/onchain/markets/{id}/cancel         # 取消链上市场
POST /api/v1/admin/onchain/markets/{id}/withdraw-fee   # 提取手续费

# 公共链上操作（需 Service Token）
POST /api/v1/onchain/public/markets/create             # 公共创建市场
PUT  /api/v1/onchain/public/markets/{id}/status        # 公共更新状态
POST /api/v1/onchain/public/markets/{id}/settle        # 公共结算市场
POST /api/v1/onchain/public/markets/{id}/bind          # 公共绑定链上 ID
```

#### 中继器架构
```
┌─────────────┐
│   客户端    │
└──────┬──────┘
       │ HTTP POST /api/v1/orders
       ▼
┌─────────────────────────────┐
│    Actix-Web 服务器         │
│  1. 验证订单参数             │
│  2. 记录到数据库（PENDING）  │
│  3. 发送到中继器队列         │
└──────┬──────────────────────┘
       │ mpsc::channel
       ▼
┌─────────────────────────────┐
│   tx_worker（中继器线程）    │
│  1. 从队列取出订单任务       │
│  2. 选择中继器钱包           │
│  3. 管理 Nonce               │
│  4. 签名交易                 │
│  5. 广播到链上               │
│  6. 更新数据库（tx_hash）    │
└──────┬──────────────────────┘
       │ Ethers.rs
       ▼
┌─────────────────────────────┐
│   以太坊节点（RPC）          │
└─────────────────────────────┘
```

#### 关键特性
- **多中继器**: 支持配置多个中继器钱包地址
- **Nonce 并发控制**: 使用 RwLock 保证 Nonce 线程安全
- **RPC 池化**: Provider Pool 提高 RPC 调用效率
- **交易重试**: 失败交易自动重试机制
- **区块链浏览器集成**: 支持查询交易状态

---

### 3.7 奖励系统模块

#### 核心文件
- [rewards.rs](file:///c:/Users/94447/Desktop/crypto/doc/KMarket/KM-main/kmarket-backend/src/routes/rewards.rs)
- [rewards_repo.rs](file:///c:/Users/94447/Desktop/crypto/doc/KMarket/KM-main/kmarket-backend/src/repository/rewards_repo.rs)
- [claims_worker.rs](file:///c:/Users/94447/Desktop/crypto/doc/KMarket/KM-main/kmarket-backend/src/claims_worker.rs)

#### 主要功能
- **每日签到**: 用户每日签到累积奖励
- **连续签到奖励**: 连续签到获得额外奖励
- **奖励索赔**: 用户申请提取奖励代币
- **自动发放**: 后台工作进程自动铸造并发放代币

#### 数据库表结构
```sql
-- 每日签到表
CREATE TABLE daily_checkins (
    id BIGSERIAL PRIMARY KEY,
    address VARCHAR(42) NOT NULL,
    date_utc DATE NOT NULL,
    status VARCHAR(20) DEFAULT 'completed',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (address, date_utc)
);

-- 奖励索赔表
CREATE TABLE claims (
    id BIGSERIAL PRIMARY KEY,
    checkin_id BIGINT REFERENCES daily_checkins(id),
    address VARCHAR(42) NOT NULL,
    amount_wei NUMERIC NOT NULL,
    network VARCHAR(20) NOT NULL,
    status VARCHAR(20) DEFAULT 'pending',  -- pending / succeeded / failed
    tx_hash VARCHAR(66),
    error TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
```

#### API 端点
```
GET  /api/v1/rewards/config            # 获取奖励配置
POST /api/v1/rewards/checkin           # 每日签到
POST /api/v1/rewards/claim             # 申请奖励索赔
GET  /api/v1/rewards/claim/status      # 查询索赔状态
GET  /api/v1/rewards/status            # 查询奖励状态
GET  /api/v1/rewards/history           # 查询签到历史
GET  /api/v1/rewards/calendar          # 获取签到日历
```

#### 奖励规则
```rust
// 基础签到奖励
const BASE_DAILY_REWARD: u64 = 10_000_000_000_000_000_000; // 10 KMARK

// 连续签到奖励倍数
Streak 1-6 days:   1x
Streak 7-13 days:  1.5x
Streak 14-29 days: 2x
Streak 30+ days:   3x
```

#### Claims Worker 流程
```
┌─────────────────────────────┐
│   用户发起索赔请求           │
│   POST /rewards/claim        │
└──────┬──────────────────────┘
       │
       ▼
┌─────────────────────────────┐
│   记录到 claims 表           │
│   status = 'pending'         │
└──────┬──────────────────────┘
       │
       ▼
┌─────────────────────────────┐
│   claims_worker 轮询         │
│   (每 5 秒一次)              │
└──────┬──────────────────────┘
       │
       ▼
┌─────────────────────────────┐
│   调用 KMARK 合约 mint()     │
│   铸造奖励代币到用户地址     │
└──────┬──────────────────────┘
       │
       ├─ 成功 ──▶ 更新 status = 'succeeded', tx_hash
       └─ 失败 ──▶ 更新 status = 'failed', error
```

---

### 3.8 管理后台模块

#### 核心文件
- [admin_auth.rs](file:///c:/Users/94447/Desktop/crypto/doc/KMarket/KM-main/kmarket-backend/src/routes/admin_auth.rs) - 管理员认证
- [admin_markets.rs](file:///c:/Users/94447/Desktop/crypto/doc/KMarket/KM-main/kmarket-backend/src/routes/admin_markets.rs) - 市场管理
- [admin_orders.rs](file:///c:/Users/94447/Desktop/crypto/doc/KMarket/KM-main/kmarket-backend/src/routes/admin_orders.rs) - 订单管理
- [admin_users.rs](file:///c:/Users/94447/Desktop/crypto/doc/KMarket/KM-main/kmarket-backend/src/routes/admin_users.rs) - 用户管理
- [admin_nba.rs](file:///c:/Users/94447/Desktop/crypto/doc/KMarket/KM-main/kmarket-backend/src/routes/admin_nba.rs) - NBA 数据管理
- [admin_carousel.rs](file:///c:/Users/94447/Desktop/crypto/doc/KMarket/KM-main/kmarket-backend/src/routes/admin_carousel.rs) - 轮播图管理
- [admin_audit.rs](file:///c:/Users/94447/Desktop/crypto/doc/KMarket/KM-main/kmarket-backend/src/routes/admin_audit.rs) - 审计日志
- [admin_maintenance.rs](file:///c:/Users/94447/Desktop/crypto/doc/KMarket/KM-main/kmarket-backend/src/routes/admin_maintenance.rs) - 系统维护

#### 主要功能
- **认证**: 管理员用户名/密码登录，JWT Token
- **市场管理**: 创建、更新、结算、取消市场
- **订单管理**: 查看、取消、结算订单
- **用户管理**: 查看用户列表、修改状态、黑白名单
- **数据导入**: 批量导入 NBA 球队和球员数据
- **轮播图**: 管理首页轮播图内容
- **审计日志**: 记录管理员操作日志
- **系统维护**: 市场去重、数据检查

#### 默认管理员账户
```env
ADMIN_USERNAME=admin
ADMIN_PASSWORD=kmarket2024
```

#### 关键特性
- **JWT 认证**: 所有 `/api/v1/admin/*` 接口需要 JWT Token
- **密码加密**: 使用 Argon2 哈希存储密码
- **操作审计**: 关键操作记录到 `audit_logs` 表
- **批量操作**: 支持批量导入、批量结算等

---

### 3.9 AI 代理模块

#### 核心文件
- `routes/agent/chat.rs` - HTTP 聊天接口
- `routes/agent/chat_ws.rs` - WebSocket 聊天接口
- `routes/agent/mod.rs` - 模块定义

#### 主要功能
- **自然语言交互**: 用户通过聊天与系统交互
- **意图识别**: 识别用户意图（查询市场、下单、查看统计等）
- **实时响应**: WebSocket 实时推送 AI 回复

#### API 端点
```
POST /api/v1/agent/chat       # HTTP 聊天
GET  /api/v1/agent/chat/ws    # WebSocket 聊天
```

#### WebSocket 协议示例
```json
// 客户端发送
{
  "type": "message",
  "content": "帮我查询湖人队的下一场比赛"
}

// 服务端响应
{
  "type": "response",
  "content": "湖人队下一场比赛是 12 月 25 日对阵凯尔特人队...",
  "timestamp": "2025-12-23T10:05:27Z"
}
```

---

### 3.10 支付与钱包模块

#### 核心文件
- [payments_x402.rs](file:///c:/Users/94447/Desktop/crypto/doc/KMarket/KM-main/kmarket-backend/src/routes/payments_x402.rs) - 支付意图
- [wallet.rs](file:///c:/Users/94447/Desktop/crypto/doc/KMarket/KM-main/kmarket-backend/src/routes/wallet.rs) - 钱包余额
- [wallet_balance.rs](file:///c:/Users/94447/Desktop/crypto/doc/KMarket/KM-main/kmarket-backend/src/routes/wallet_balance.rs) - 多链钱包余额
- [wallet_ledger.rs](file:///c:/Users/94447/Desktop/crypto/doc/KMarket/KM-main/kmarket-backend/src/routes/wallet_ledger.rs) - 钱包账本
- [session_exchange.rs](file:///c:/Users/94447/Desktop/crypto/doc/KMarket/KM-main/kmarket-backend/src/routes/session_exchange.rs) - 会话交换

#### 主要功能
- **支付意图**: 创建和查询支付意图（HTTP 402 协议）
- **余额查询**: 查询用户 KMARK 代币余额
- **多链余额**: 支持查询 EVM 链上的多币种余额
- **钱包账本**: 记录钱包资金流水
- **会话交换**: 跨域会话认证

#### API 端点
```
POST /api/v1/payments/x402/intents        # 创建支付意图
GET  /api/v1/payments/x402/status         # 查询支付状态
GET  /api/v1/wallets/{address}/kmark_balance  # 查询 KMARK 余额
POST /api/v1/wallet/balances/pull-evm     # 拉取 EVM 链余额
GET  /api/v1/wallet/balances/{address}    # 获取钱包余额
POST /api/v1/auth/session/exchange        # 会话交换
```

---

### 3.11 工具与辅助模块

#### 核心文件
- `utils/errors.rs` - 错误处理
- `utils/response.rs` - API 响应封装
- `utils/auth.rs` - 认证工具
- `utils/health.rs` - 健康检查
- `utils/mappers.rs` - 数据映射
- `utils/mock.rs` - Mock 数据生成
- `utils/streak_counter.rs` - 连续签到计数器
- `utils/env_config.rs` - 环境变量配置

#### 辅助功能
- **错误处理**: 统一的错误类型和错误响应
- **响应格式**: 标准化的 API 响应格式
- **健康检查**: `/health` 端点监控服务状态
- **CORS**: 跨域资源共享配置
- **日志**: 结构化日志和请求追踪

#### API 响应格式
```json
// 成功响应
{
  "ok": true,
  "data": { ... }
}

// 错误响应
{
  "ok": false,
  "error": {
    "code": "MARKET_NOT_FOUND",
    "message": "Market with ID 123 not found"
  }
}
```

---

## 4. 数据库架构

### 核心数据表

| 表名 | 用途 | 关键字段 |
|------|------|---------|
| `markets` | 预测市场 | `id`, `title`, `status`, `start_time`, `end_time` |
| `orders` | 用户订单 | `id`, `user_id`, `market_id`, `amount`, `status` |
| `users` | 用户信息 | `id`, `address`, `username`, `email` |
| `nba_teams` | NBA 球队 | `team_id`, `full_name`, `abbreviation` |
| `nba_players` | NBA 球员 | `player_id`, `team_id`, `full_name`, `position` |
| `fixtures` | 赛程 | `external_id`, `home_team_id`, `away_team_id` |
| `odds_ticks` | 赔率历史 | `id`, `match_id`, `ts`, `home_odds`, `away_odds` |
| `match_events` | 比赛事件 | `id`, `match_id`, `event_type`, `ts` |
| `daily_checkins` | 每日签到 | `id`, `address`, `date_utc` |
| `claims` | 奖励索赔 | `id`, `address`, `amount_wei`, `status` |
| `audit_logs` | 审计日志 | `id`, `admin_id`, `action`, `details` |

### 视图

- `sports_fixtures_view`: 聚合赛程和球队信息
- `positions`: 聚合订单和市场信息（用于前端兼容）

### 迁移脚本

所有数据库迁移位于 `migrations/` 目录：
- `001_therundown_extension.sql` - TheRundown API 扩展
- `002_fix_constraints.sql` - 修复约束
- `20251211000001_add_async_order_cols.sql` - 异步订单字段
- `20251212000001_add_nba_comprehensive_tables.sql` - NBA 综合表
- `20251212000005_add_match_events_table.sql` - 比赛事件表

---

## 5. 后台任务与守护进程

### Risk Daemon (风险控制守护进程)

**文件**: [risk_daemon.rs](file:///c:/Users/94447/Desktop/crypto/doc/KMarket/KM-main/kmarket-backend/src/risk_daemon.rs)

**功能**: 实时监控用户订单，当亏损达到阈值时自动清算

**配置**:
```env
ENABLE_LIQUIDATION=true            # 是否启用自动清算
RISK_SCAN_INTERVAL_MS=5000         # 扫描间隔（毫秒）
RISK_DRAW_DOWN_BPS=5000            # 清算阈值（基点，5000 = 50%）
```

**逻辑**:
```rust
for order in placed_orders {
    let live_odds = get_live_odds(order.market_id);
    let mark_price = order.amount * live_odds;
    let pnl = mark_price - order.amount;
    let loss_ratio = (-pnl) / order.amount * 10000;
    
    if pnl < 0 && loss_ratio >= RISK_DRAW_DOWN_BPS {
        liquidate_order(order.id);  // 自动清算
    }
}
```

### Claims Worker (奖励发放工作进程)

**文件**: [claims_worker.rs](file:///c:/Users/94447/Desktop/crypto/doc/KMarket/KM-main/kmarket-backend/src/claims_worker.rs)

**功能**: 定期扫描待处理的奖励索赔请求，自动铸造并发放代币

**配置**:
```env
CLAIMS_WORKER_INTERVAL_MS=5000     # 扫描间隔（毫秒）
```

**流程**:
1. 扫描 `status = 'pending'` 的 claims
2. 调用 KMARK Token 合约的 `mint()` 函数
3. 等待交易确认
4. 更新 claim 状态为 `succeeded` 或 `failed`

### TX Worker (交易中继工作线程)

**文件**: `onchain/tx_worker.rs`

**功能**: 处理异步链上交易队列，管理中继器 Nonce，广播交易

---

## 6. API 路由总览

### 公开接口

```
# 健康检查
GET  /health

# 排行榜
GET  /leaderboard
GET  /leaderboard/{address}

# 静态资源
GET  /api/wallpaper/*
```

### v1 接口 (`/api/v1`)

#### 市场
```
GET    /markets
POST   /markets
GET    /markets/{id}
PUT    /markets/{id}
DELETE /markets/{id}
GET    /markets/{id}/stats
GET    /markets/raw/by-market-id
```

#### 订单
```
POST   /orders
GET    /orders/{id}
PUT    /orders/{id}
DELETE /orders/{id}
POST   /orders/{id}/claim
GET    /users/{address}/orders
GET    /users/{address}/stats
GET    /users/stats
```

#### 用户
```
POST   /users
GET    /users/{id}
PUT    /users/{id}
DELETE /users/{id}
GET    /users/{address}/profile
PUT    /users/{address}/profile
DELETE /users/{address}/social/twitter
```

#### 认证
```
POST   /auth/wallet/login
GET    /auth/siwe/nonce
POST   /auth/siwe/verify
POST   /auth/logout
```

#### 体育赛事
```
GET    /sports/fixtures
GET    /sports/nba/teams
GET    /sports/nba/players
GET    /sports/teams/{id}
```

#### 实时赔率
```
GET    /sports/live/stream           # WebSocket
POST   /sports/live/odds
POST   /sports/live/scores
POST   /sports/live/events
POST   /sports/live/finish
GET    /odds_ticks/history
GET    /odds_ticks/latest
POST   /sports/live/sim/start
POST   /sports/live/sim/stop
```

#### 奖励
```
GET    /rewards/config
POST   /rewards/checkin
POST   /rewards/claim
GET    /rewards/claim/status
GET    /rewards/status
GET    /rewards/history
GET    /rewards/calendar
```

#### 管理后台 (需 JWT)
```
POST   /admin/auth/login
GET    /admin/markets
POST   /admin/markets
PUT    /admin/markets/{id}
POST   /admin/markets/{id}/settle
POST   /admin/markets/{id}/bind_onchain
GET    /admin/orders
GET    /admin/users
POST   /admin/nba/teams/import
POST   /admin/nba/players/import
...
```

#### 兼容层
```
GET    /compat/markets
GET    /compat/users/{address}/positions
POST   /compat/positions
POST   /compat/positions/close
POST   /compat/markets/resolve
```

---

## 7. 部署与配置

### 环境变量

**数据库**:
```env
DATABASE_URL=postgresql://user:pass@localhost:5432/kmarket
DATABASE_MAX_CONNECTIONS=20
DATABASE_MIN_CONNECTIONS=5
```

**服务器**:
```env
SERVER_ADDR=0.0.0.0:8080
FRONTEND_URL=https://kmarket.example.com
DEV_FRONTEND_URL=http://localhost:3000
```

**以太坊**:
```env
ETH_RPC_URL=https://sepolia.infura.io/v3/YOUR_KEY
ETH_CHAIN_ID=11155111
MARKET_CONTRACT_ADDRESS=0x...
KMARK_TOKEN_ADDRESS=0x...
RELAYER_PRIVATE_KEY_1=0x...
RELAYER_PRIVATE_KEY_2=0x...
```

**奖励系统**:
```env
ENABLE_LIQUIDATION=true
RISK_SCAN_INTERVAL_MS=5000
RISK_DRAW_DOWN_BPS=5000
CLAIMS_WORKER_INTERVAL_MS=5000
```

### 启动命令

```bash
# 开发环境
cargo run --bin kmarket-backend

# 生产环境
cargo build --release
./target/release/kmarket-backend
```

### Systemd 服务

```ini
[Unit]
Description=KMarket Backend Service
After=network.target postgresql.service

[Service]
Type=simple
User=kmarket
WorkingDirectory=/opt/kmarket-backend
ExecStart=/opt/kmarket-backend/target/release/kmarket-backend
Restart=always
Environment="RUST_LOG=info"

[Install]
WantedBy=multi-user.target
```

### 数据库迁移

```bash
# 运行迁移
sqlx migrate run

# 回滚迁移
sqlx migrate revert
```

---

## 总结

KMarket Backend 是一个功能完善、架构清晰的预测市场后端系统，具备以下亮点:

✅ **高性能**: 基于 Rust 和 Actix-Web，支持高并发  
✅ **实时性**: WebSocket 实时推送赔率和事件  
✅ **链上集成**: 完整的链上操作和中继器架构  
✅ **数据丰富**: 深度集成 NBA 数据和多博彩公司赔率  
✅ **安全可靠**: JWT 认证、风险控制、交易恢复  
✅ **易于扩展**: 模块化设计，清晰的目录结构  

### 未来优化方向

- [ ] 引入 Redis 缓存提高查询性能
- [ ] 支持更多体育项目（NFL、足球等）
- [ ] 优化链上交易 Gas 费用
- [ ] 增强 AI 代理的意图识别能力
- [ ] 完善监控和告警系统

---

**文档维护**: 请根据代码变更及时更新本文档  
**联系方式**: 技术问题请提交 GitHub Issue
