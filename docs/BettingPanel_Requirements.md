# KMarket 下注面板需求分析文档

> 版本：1.0  
> 更新日期：2026-01-08  
> 目标：对下注面板进行详细需求分析，区分赛前、赛中、赛后的面板逻辑

---

## 目录

1. [概述](#1-概述)
2. [比赛阶段定义](#2-比赛阶段定义)
3. [数据结构分析](#3-数据结构分析)
4. [下注面板功能模块](#4-下注面板功能模块)
5. [赛前阶段逻辑](#5-赛前阶段逻辑)
6. [赛中阶段逻辑](#6-赛中阶段逻辑)
7. [赛后阶段逻辑](#7-赛后阶段逻辑)
8. [订单生命周期](#8-订单生命周期)
9. [赔率机制](#9-赔率机制)
10. [现有问题与优化建议](#10-现有问题与优化建议)

---

## 1. 概述

### 1.1 功能定位

下注面板是 KMarket 体育博彩平台的核心交互组件，用户通过该面板完成以下操作：

- 选择下注方向（主队胜/客队胜）
- 设置下注金额和杠杆倍数
- 选择订单类型（市价单/限价单）
- 查看实时赔率和潜在收益
- 确认下注并进行钱包签名

### 1.2 技术架构

| 层级 | 技术 | 文件位置 |
|------|------|----------|
| 前端组件 | Vue 3 + TypeScript | `apps/web/src/views/sport/SportDetailView.vue` |
| 状态管理 | Pinia | `apps/web/src/stores/sportDetail.ts` |
| API 封装 | TypeScript | `apps/web/src/api/orders.ts`, `sportsLive.ts` |
| 后端服务 | Rust (Actix-web) | `apps/backend/src/routes/orders.rs`, `sports_live.rs` |
| 数据模型 | PostgreSQL | `apps/backend/src/models/` |

---

## 2. 比赛阶段定义

### 2.1 前端状态枚举

```typescript
// 来源: SportDetailView.vue, SportView.vue
type MatchStatus = 'upcoming' | 'pre' | 'live' | 'finished' | 'final';
```

| 状态值 | 阶段 | 描述 | UI 样式 |
|--------|------|------|---------|
| `upcoming` / `pre` | 赛前 | 比赛尚未开始 | 蓝色标签 `status-upcoming` |
| `live` | 赛中 | 比赛进行中 | 红色脉冲标签 `status-live` |
| `finished` / `final` | 赛后 | 比赛已结束 | 灰色标签 `status-finished` |

### 2.2 后端状态枚举

```rust
// 来源: apps/backend/src/models/market.rs
pub enum MarketStatus {
    Pending,    // 待开始 → 对应 pre/upcoming
    Active,     // 进行中 → 对应 live
    Closed,     // 已关闭（不再接受下注）
    Settled,    // 已结算 → 对应 finished/final
    Cancelled,  // 已取消
}
```

### 2.3 状态映射关系

```mermaid
graph LR
    subgraph Frontend
        F_PRE[upcoming/pre]
        F_LIVE[live]
        F_FINISHED[finished/final]
    end
    
    subgraph Backend
        B_PENDING[Pending]
        B_ACTIVE[Active]
        B_CLOSED[Closed]
        B_SETTLED[Settled]
    end
    
    F_PRE --> B_PENDING
    F_LIVE --> B_ACTIVE
    F_FINISHED --> B_SETTLED
    B_CLOSED --> F_LIVE
```

---

## 3. 数据结构分析

### 3.1 比赛数据 (matchData)

```typescript
// 来源: apps/web/src/stores/sportDetail.ts
interface MatchData {
  id: number;
  league: string;                    // 联赛名称，如 "NBA"
  status: 'pre' | 'live' | 'finished';
  time: string;                      // 比赛时间显示
  
  homeTeam: {
    name: string;                    // 主队名称
    short: string;                   // 主队简称（3字母）
    winRate: number;                 // 胜率
    ranking: number;                 // 排名
    lineup: Player[];                // 阵容
  };
  
  awayTeam: {
    name: string;                    // 客队名称
    short: string;                   // 客队简称
    winRate: number;
    ranking: number;
    lineup: Player[];
  };
  
  score: {
    home: number;                    // 主队得分
    away: number;                    // 客队得分
  };
  
  odds: {
    home: number;                    // 主队赔率
    draw: number;                    // 平局赔率（NBA 固定为 0）
    away: number;                    // 客队赔率
  };
}
```

### 3.2 订单数据 (Order)

```rust
// 来源: apps/backend/src/models/order.rs
pub struct Order {
    pub id: i64,
    pub order_id: i64,
    pub user_id: i64,
    pub market_id: i64,              // 关联市场
    pub amount: String,              // 下注金额 (NUMERIC)
    pub odds: String,                // 成交赔率
    pub option: i16,                 // 1=主队, 2=客队
    pub status: OrderStatus,         // 订单状态
    pub signature: Option<String>,   // 钱包签名
    pub onchain_status: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

pub enum OrderStatus {
    Placed,      // 已下单
    Cancelled,   // 已取消
    Settled,     // 已结算
    Liquidated,  // 已清算（爆仓）
}
```

### 3.3 市场数据 (Market)

```rust
// 来源: apps/backend/src/models/market.rs
pub struct Market {
    pub id: i64,
    pub market_id: i64,
    pub title: String,
    pub description: Option<String>,
    pub option_a: String,            // 选项A描述（主队）
    pub option_b: String,            // 选项B描述（客队）
    pub api_match_id: Option<i64>,   // NBA API 比赛 ID
    pub start_time: DateTime<Utc>,   // 开始时间
    pub end_time: DateTime<Utc>,     // 结束时间
    pub status: MarketStatus,
    pub winning_option: Option<i16>, // 获胜方：1=主队, 2=客队
}
```

### 3.4 实时视图数据

```typescript
// 来源: apps/web/src/api/sportsLive.ts
interface LiveViewResponse {
  ok: boolean;
  fixture_id: string;
  market_id: string;                 // 后端真实市场 ID
  title: string;
  
  teams: {
    home: { name: string };
    away: { name: string };
  };
  
  odds: { home: number; away: number };        // 当前综合赔率
  preOdds: { home: number; away: number };     // 赛前赔率
  liveOdds: { home: number; away: number };    // 实时赔率
  
  status: 'pre' | 'live' | 'final';
  homeScore: number;
  awayScore: number;
  elapsedSecs: number;               // 已进行秒数
}
```

---

## 4. 下注面板功能模块

### 4.1 面板组成部分

```
┌─────────────────────────────────────┐
│  🏀 下注面板                         │
├─────────────────────────────────────┤
│  💰 余额: 1000.00 KMARK    [↻]      │  ← 余额显示区
├─────────────────────────────────────┤
│  ┌─────────┐ ┌─────────┐ ┌────────┐ │
│  │ 湖人    │ │  平局   │ │ 勇士   │ │  ← 赔率选择区
│  │  1.85 ▲ │ │   -     │ │ 2.10 ▼ │ │
│  └─────────┘ └─────────┘ └────────┘ │
├─────────────────────────────────────┤
│  [市价单]  [限价单]                  │  ← 订单类型切换
├─────────────────────────────────────┤
│  目标赔率: [2.00______]             │  ← 限价单输入（条件显示）
├─────────────────────────────────────┤
│  下注金额: [100_______]             │  ← 金额输入
│  ⚠️ 超过可用余额                    │  ← 金额警告
├─────────────────────────────────────┤
│  杠杆: 1x ─────────────── 10x       │  ← 杠杆滑块
│  实际投入: 500.00 KMARK             │
├─────────────────────────────────────┤
│  潜在收益: $425.00                  │  ← 收益计算
├─────────────────────────────────────┤
│  [     确认下注     ] [   平仓   ]  │  ← 操作按钮
└─────────────────────────────────────┘
```

### 4.2 核心状态变量

```typescript
// 来源: SportDetailView.vue
const betAmount = ref(100);                      // 下注金额
const leverage = ref(1);                         // 杠杆倍数 (1-10)
const selectedOption = ref<1 | 2>(1);            // 选中选项
const isBetting = ref(false);                    // 下注中状态
const bettingStatus = ref('');                   // 状态文本
const orderType = ref<'market' | 'limit'>('market'); // 订单类型
const limitOdds = ref(2.0);                      // 限价单目标赔率
const kmarkBalance = ref(0);                     // KMARK 余额
const oddsChange = ref({ home: 0, away: 0 });    // 赔率变化方向
```

### 4.3 API 接口

| 接口 | 方法 | 路径 | 功能 |
|------|------|------|------|
| 获取签名模板 | GET | `/api/v1/orders/sign-message` | 获取下注消息签名模板 |
| 创建订单 | POST | `/api/v1/orders/address` | 按钱包地址创建订单 |
| 获取余额 | GET | `/api/v1/wallets/{address}/kmark_balance` | 获取 KMARK 余额 |
| 实时视图 | GET | `/api/v1/sports/live/view` | 获取市场实时数据 |
| SSE 流 | GET | `/api/v1/sports/live/stream` | 实时赔率/比分推送 |
| 历史赔率 | GET | `/api/v1/sports/live/history/odds` | 获取赔率历史 |

---

## 5. 赛前阶段逻辑

### 5.1 状态判定

```typescript
// 前端判定逻辑
const isPreMatch = matchData.status === 'upcoming' || 
                   matchData.status === 'pre' ||
                   liveView.status === 'pre';

// 后端判定逻辑
const is_pre = market.status == MarketStatus::Pending ||
               (market.start_time > Utc::now());
```

### 5.2 面板行为

| 功能 | 赛前状态 | 说明 |
|------|----------|------|
| 下注按钮 | ✅ 可用 | 可以正常下注 |
| 赔率显示 | 📊 固定赔率 | 显示 `preOdds`，不实时变化 |
| 赔率选择 | ✅ 可点击 | 可选择主队/客队 |
| 市价单 | ✅ 可用 | 按当前赔率成交 |
| 限价单 | ✅ 可用 | 设置目标赔率等待成交 |
| 杠杆设置 | ✅ 可调节 | 1x - 10x |
| 平仓按钮 | ❌ 禁用 | 无持仓可平 |
| 比分显示 | `0 : 0` | 比赛未开始 |
| 时间显示 | 开赛时间 | 如 `20:30` |

### 5.3 赛前特殊逻辑

```typescript
// 赛前使用 preOdds
if (liveView.liveOdds.home <= 0 || liveView.liveOdds.away <= 0) {
  matchData.value.odds.home = liveView.preOdds.home;
  matchData.value.odds.away = liveView.preOdds.away;
}
```

### 5.4 赛前订单流程

```mermaid
sequenceDiagram
    participant U as 用户
    participant F as 前端
    participant B as 后端
    participant C as 链上

    U->>F: 1. 选择下注方向
    U->>F: 2. 输入金额/杠杆
    U->>F: 3. 点击确认下注
    F->>B: 4. GET /orders/sign-message
    B-->>F: 5. 返回签名模板
    F->>U: 6. 弹出钱包签名请求
    U->>F: 7. 签名确认
    F->>B: 8. POST /orders/address
    B->>B: 9. 验证签名+余额
    B->>B: 10. 锁定保证金
    B-->>F: 11. 返回订单ID
    F->>U: 12. 显示下注成功
```

---

## 6. 赛中阶段逻辑

### 6.1 状态判定

```typescript
// 前端判定逻辑
const isLive = matchData.status === 'live' || liveView.status === 'live';

// 后端判定逻辑
const is_live = market.status == MarketStatus::Active ||
                (market.start_time <= Utc::now() && market.end_time > Utc::now());
```

### 6.2 面板行为

| 功能 | 赛中状态 | 说明 |
|------|----------|------|
| 下注按钮 | ✅ 可用 | 可实时下注（滚球盘） |
| 赔率显示 | 📈 实时变化 | 显示 `liveOdds`，SSE 推送更新 |
| 赔率选择 | ✅ 可点击 | 赔率变化时有动画指示 |
| 市价单 | ✅ 可用 | 按实时赔率成交，可能有滑点 |
| 限价单 | ✅ 可用 | 赔率达到目标时触发 |
| 杠杆设置 | ✅ 可调节 | 赛中杠杆风险更高 |
| 平仓按钮 | ⚠️ 开发中 | 当前显示"开发中" |
| 比分显示 | 实时更新 | SSE 推送比分变化 |
| 时间显示 | 已进行时间 | 如 `12:34`（第X节）|

### 6.3 赛中实时更新机制

```typescript
// SSE 连接与处理
const closeFunc = createLiveStream(
  liveView.market_id,
  (data: SSEUpdateMessage) => {
    if (data.kind === 'odds') {
      // 追踪赔率变化方向
      oddsChange.value = {
        home: data.home > prevHome ? 1 : (data.home < prevHome ? -1 : 0),
        away: data.away > prevAway ? 1 : (data.away < prevAway ? -1 : 0)
      };
      
      // 更新赔率
      matchData.value.odds.home = data.home;
      matchData.value.odds.away = data.away;
      
      // 2秒后重置变化指示器
      setTimeout(() => { oddsChange.value = { home: 0, away: 0 }; }, 2000);
    }
    
    if (data.kind === 'scores') {
      matchData.value.score.home = data.home;
      matchData.value.score.away = data.away;
    }
  }
);
```

### 6.4 赛中赔率变化 UI

```vue
<div 
  class="odd-item" 
  :class="{ 
    'selected': selectedOption === 1,
    'odds-up': oddsChange.home > 0,    // 赔率上涨 - 绿色箭头
    'odds-down': oddsChange.home < 0   // 赔率下跌 - 红色箭头
  }"
>
  <span class="odd-value">{{ matchData.odds.home.toFixed(2) }}</span>
  <span v-if="oddsChange.home !== 0" class="odds-indicator">
    {{ oddsChange.home > 0 ? '▲' : '▼' }}
  </span>
</div>
```

### 6.5 赛中下注验证

```typescript
// 赛中下注额外验证
if (matchData.value.status === 'live') {
  // 1. 验证赔率时效性（防止过期赔率）
  const oddsTs = Date.now();
  
  // 2. 赔率可能在下注过程中变化
  // 后端会验证 oddsTs 时间戳是否在允许范围内
}
```

---

## 7. 赛后阶段逻辑

### 7.1 状态判定

```typescript
// 前端判定逻辑
const isFinished = matchData.status === 'finished' || 
                   matchData.status === 'final' ||
                   liveView.status === 'final';

// 后端判定逻辑
const is_settled = market.status == MarketStatus::Settled ||
                   market.status == MarketStatus::Closed;
```

### 7.2 面板行为

| 功能 | 赛后状态 | 说明 |
|------|----------|------|
| 下注按钮 | ❌ 禁用 | 市场已关闭 |
| 赔率显示 | 📊 最终赔率 | 显示比赛结束时的赔率 |
| 赔率选择 | ❌ 不可点击 | 高亮显示获胜方 |
| 市价单 | ❌ 禁用 | 无法下注 |
| 限价单 | ❌ 禁用 | 未成交限价单自动取消 |
| 杠杆设置 | ❌ 禁用 | 无法调节 |
| 平仓按钮 | ❌ 隐藏 | 无持仓 |
| 比分显示 | 最终比分 | 如 `108 : 102` |
| 时间显示 | `Final` | 表示比赛结束 |

### 7.3 赛后面板建议新增功能

> [!IMPORTANT]
> 当前赛后面板功能较为简单，建议增加以下内容：

| 功能 | 描述 | 优先级 |
|------|------|--------|
| 我的订单结果 | 显示用户在该比赛的下注结果 | P0 |
| 领取收益按钮 | 获胜订单可领取 KMARK 收益 | P0 |
| 盈亏统计 | 显示本场盈亏金额和百分比 | P1 |
| 回放赔率走势 | 显示完整的赔率变化历史 | P2 |

### 7.4 赛后订单结算流程

```mermaid
sequenceDiagram
    participant A as 管理员
    participant B as 后端
    participant C as 链上
    participant U as 用户

    A->>B: 1. 触发结算 POST /admin/markets/{id}/settle
    B->>B: 2. 设置 winning_option
    B->>B: 3. 更新 market.status = Settled
    B->>B: 4. 批量更新订单状态
    loop 每个获胜订单
        B->>B: 5. 计算收益 payout = amount * odds
        B->>B: 6. order.status = Settled
    end
    B->>C: 7. 链上结算（可选）
    B-->>U: 8. 前端显示可领取收益
    U->>B: 9. POST /orders/{id}/claim
    B->>C: 10. Mint KMARK 到用户钱包
    C-->>B: 11. 返回 txHash
    B-->>U: 12. 显示领取成功
```

---

## 8. 订单生命周期

### 8.1 状态流转图

```mermaid
stateDiagram-v2
    [*] --> Placed: 用户下注
    Placed --> Cancelled: 用户取消/市场取消
    Placed --> Settled: 比赛结束结算
    Placed --> Liquidated: 风控清算
    Settled --> [*]: 用户领取收益/确认亏损
    Cancelled --> [*]
    Liquidated --> [*]
```

### 8.2 订单状态详解

| 状态 | 说明 | 触发条件 | 后续操作 |
|------|------|----------|----------|
| `Placed` | 已下单 | 用户完成下注 | 等待比赛结束 |
| `Cancelled` | 已取消 | 用户取消/市场取消 | 退还保证金 |
| `Settled` | 已结算 | 比赛结束，结果确定 | 可领取收益 |
| `Liquidated` | 已清算 | 触发清算线 | 损失保证金 |

### 8.3 订单字段说明

```typescript
interface UserOrder {
  id: number;
  type: string;           // 下注方向（球队名称）
  status: string;         // 订单状态
  amount: number;         // 下注金额
  odds: number;           // 成交赔率
  leverage: number;       // 杠杆倍数
  potentialProfit: number; // 潜在收益
  time: string;           // 下单时间
}
```

---

## 9. 赔率机制

### 9.1 赔率类型

| 类型 | 字段 | 使用阶段 | 说明 |
|------|------|----------|------|
| 赛前赔率 | `preOdds` | 赛前 | 开盘初始赔率 |
| 实时赔率 | `liveOdds` | 赛中 | 根据下注量/比分动态调整 |
| 综合赔率 | `odds` | 全阶段 | 前端显示用，优先取 liveOdds |

### 9.2 赔率更新逻辑

```typescript
// 赔率优先级
if (liveView.liveOdds.home > 0 || liveView.liveOdds.away > 0) {
  // 使用实时赔率
  matchData.value.odds = liveView.liveOdds;
} else {
  // 回退到赛前赔率
  matchData.value.odds = liveView.preOdds;
}
```

### 9.3 赔率验证（后端）

```rust
// 赔率时效性验证
const ODDS_VALIDITY_MS: i64 = 5000; // 5秒有效期

if (req.odds_ts.is_some()) {
    let odds_age = Utc::now().timestamp_millis() - req.odds_ts.unwrap();
    if odds_age > ODDS_VALIDITY_MS {
        return Err(ApiError::new("ODDS_EXPIRED", "赔率已过期"));
    }
}
```

---

## 10. 现有问题与优化建议

### 10.1 功能缺失 🔴

| 问题 | 当前状态 | 影响 | 建议 |
|------|----------|------|------|
| 赛后无法领取收益 | 前端未实现 | 用户无法提取盈利 | 增加领取按钮和状态显示 |
| 平仓功能 | 显示"开发中" | 用户无法提前退出 | 实现平仓逻辑 |
| 赛后面板禁用 | 未实现 | 赛后仍可点击下注 | 添加状态禁用逻辑 |
| 限价单状态 | 未显示 | 用户不知道挂单情况 | 显示挂单列表和取消按钮 |

### 10.2 体验优化 🟡

| 问题 | 当前状态 | 建议 |
|------|----------|------|
| 余额刷新 | 手动点击 | 下注后自动刷新 |
| 下注确认 | 使用 `alert()` | 改用 Element Plus 消息组件 |
| 签名状态 | 简单文本 | 添加进度指示器 |
| 赔率变化 | 2秒后消失 | 添加历史记录悬浮提示 |

### 10.3 数据问题 🟢

| 问题 | 说明 | 建议 |
|------|------|------|
| 比分同步 | NBA API 与后端可能不一致 | 统一数据源 |
| 赔率精度 | 使用 `toFixed(2)` | 后端返回保留精度 |
| 时区处理 | 前端本地化显示 | 统一 UTC 存储，前端转换 |

### 10.4 赛前/赛中/赛后差异化需求汇总

| 功能 | 赛前 | 赛中 | 赛后 |
|------|------|------|------|
| **下注按钮** | ✅ 显示"确认下注" | ✅ 显示"确认下注" | ❌ 显示"市场已关闭" |
| **赔率选择** | ✅ 可点击 | ✅ 可点击+动态指示 | ❌ 禁用，高亮胜方 |
| **市价单** | ✅ 可用 | ✅ 可用 | ❌ 禁用 |
| **限价单** | ✅ 可用 | ✅ 可用 | ❌ 禁用，未成交取消 |
| **金额输入** | ✅ 可输入 | ✅ 可输入 | ❌ 禁用 |
| **杠杆滑块** | ✅ 可调节 | ✅ 可调节 | ❌ 禁用 |
| **收益显示** | ✅ 计算潜在收益 | ✅ 计算潜在收益 | 📊 显示实际盈亏 |
| **平仓按钮** | ❌ 隐藏 | ⚠️ 开发中 | ❌ 隐藏 |
| **领取按钮** | ❌ 隐藏 | ❌ 隐藏 | ✅ 显示（如有收益）|
| **赔率来源** | `preOdds` | `liveOdds` (SSE) | 最终赔率 |
| **比分显示** | `0:0` | 实时更新 | 最终比分 |
| **时间显示** | 开赛时间 | 已进行时间 | `Final` |

---

## 附录 A: 前端组件参考

### 下注面板核心代码位置

| 功能 | 文件 | 行号范围 |
|------|------|----------|
| 面板模板 | `SportDetailView.vue` | 71-210 |
| 下注逻辑 | `SportDetailView.vue` | 982-1072 |
| 赔率更新 | `SportDetailView.vue` | 900-945 |
| 状态定义 | `SportDetailView.vue` | 584-607 |

### API 接口定义

| 功能 | 文件 | 说明 |
|------|------|------|
| 订单 API | `api/orders.ts` | `createOrder`, `getSignMessageTemplate` |
| 实时 API | `api/sportsLive.ts` | `getLiveView`, `createLiveStream` |

---

## 附录 B: 后端接口参考

### 订单相关 API

| 方法 | 路径 | 处理函数 |
|------|------|----------|
| GET | `/orders/sign-message` | `get_sign_message_template` |
| POST | `/orders/address` | `create_order_by_address` |
| POST | `/orders/{id}/claim` | `claim_order` |
| GET | `/orders/{id}/claim-status` | `get_claim_status` |

### 实时数据 API

| 方法 | 路径 | 处理函数 |
|------|------|----------|
| GET | `/sports/live/view` | `view` |
| GET | `/sports/live/stream` | `stream` (SSE) |
| GET | `/sports/live/history/odds` | `get_history_odds` |

---

*文档结束*
