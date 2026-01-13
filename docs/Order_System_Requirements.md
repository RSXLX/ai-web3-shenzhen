# KMarket 订单系统完整需求分析

## 概述

本文档定义 KMarket 平台订单系统的完整功能需求，涵盖订单生命周期、交易类型、结算机制、风控规则及用户界面设计。

---

## 1. 订单状态定义

### 1.1 订单状态枚举 (order_status)

| 状态 | 英文 | 说明 | 可转换状态 |
|------|------|------|------------|
| **待成交** | `pending` | 限价单已提交，等待赔率触发 | → placed, cancelled, expired |
| **已下单** | `placed` | 订单已成交，持仓中 | → cancelled, settled, liquidated |
| **已取消** | `cancelled` | 用户主动取消或系统取消 | 终态 |
| **已结算** | `settled` | 比赛结束，根据结果结算盈亏 | 终态 |
| **已强平** | `liquidated` | 触发强平价，强制平仓 | 终态 |
| **已过期** | `expired` | 限价单超时未成交 | 终态 |

### 1.2 状态转换图

```mermaid
stateDiagram-v2
    [*] --> pending: 用户下限价单
    [*] --> placed: 用户下市价单
    
    pending --> placed: 赔率触发成交
    pending --> cancelled: 用户取消
    pending --> expired: 超时未成交
    
    placed --> cancelled: 用户平仓(赛前)
    placed --> settled: 比赛结束结算
    placed --> liquidated: 触发强平价
    
    cancelled --> [*]
    settled --> [*]
    liquidated --> [*]
    expired --> [*]
```

---

## 2. 订单类型

### 2.1 市价单 (Market Order)

| 属性 | 说明 |
|------|------|
| **定义** | 以当前最新赔率立即成交 |
| **成交时机** | 即时 |
| **赔率滑点** | 允许一定范围内的滑点 |
| **适用场景** | 快速建仓，对赔率敏感度低 |

**创建流程**:
1. 用户选择选项(Home/Away)并输入金额
2. 前端展示当前赔率和预期收益
3. 用户确认，钱包签名
4. 后端验证赔率滑点
5. 创建订单，扣减余额
6. 返回订单确认

### 2.2 限价单 (Limit Order)

| 属性 | 说明 |
|------|------|
| **定义** | 在赔率达到指定价格时成交 |
| **成交时机** | 延迟（等待触发） |
| **过期机制** | 可设置有效期，默认比赛开始前失效 |
| **适用场景** | 精确控制入场价格 |

**创建流程**:
1. 用户选择选项并输入金额和**目标赔率**
2. 前端展示目标赔率与当前赔率对比
3. 用户确认，钱包签名
4. 后端创建限价订单（status=pending）
5. 后台任务监控赔率变动
6. 赔率触发 → 成交（status=placed）
7. 超时或比赛开始 → 过期（status=expired）

**限价单触发规则**:
- **买入Home**: 当 `live_odds_home >= limit_odds` 时触发
- **买入Away**: 当 `live_odds_away >= limit_odds` 时触发

---

## 3. 滑点处理

### 3.1 滑点定义

滑点 = 用户提交赔率 与 服务端最新赔率 的偏差。

```
slippage_bps = |submitted_odds - server_odds| / server_odds × 10000
```

### 3.2 滑点配置

| 环境变量 | 默认值 | 说明 |
|----------|--------|------|
| `MAX_SLIPPAGE_BPS` | 300 (3%) | 最大允许滑点(基点) |
| `MAX_ODDS_AGE_SEC` | 10 | 赔率最大过期时间(秒) |

### 3.3 滑点验证流程

```mermaid
flowchart TD
    A[用户提交订单] --> B{检查赔率时间戳}
    B -->|过期| C[拒绝: ODDS_EXPIRED]
    B -->|有效| D{计算滑点}
    D -->|超限| E[拒绝: SLIPPAGE_TOO_HIGH]
    D -->|可接受| F[使用服务端赔率成交]
```

### 3.4 生产环境建议

| 场景 | MAX_SLIPPAGE_BPS |
|------|------------------|
| 赛前稳定期 | 100-300 |
| 赛中实时期 | 500-1000 |
| 模拟/测试 | 5000-10000 |

---

## 4. 平仓机制

### 4.1 赛前平仓 (Pre-Match Cancel)

| 属性 | 说明 |
|------|------|
| **触发条件** | `market.status = active` 且 `now < market.start_time` |
| **退款金额** | 100% 本金退还 |
| **订单状态** | → cancelled |

**业务规则**:
- 完全退款，无手续费
- 余额即时恢复
- 记录审计日志

### 4.2 赛中平仓 (In-Play Cash-Out)

> [!WARNING]  
> 当前版本**禁止赛中平仓**，防止利用比分变化作弊。

| 属性 | 说明 |
|------|------|
| **触发条件** | `now >= market.start_time` |
| **当前处理** | 拒绝操作，返回 `MARKET_LIVE` 错误 |

**未来规划** (V2):
- 根据实时赔率计算 Cash-Out 价值
- Cash-Out 价值 = `amount × current_odds / entry_odds`
- 收取平仓手续费 (1-3%)

### 4.3 平仓权限验证

```rust
// 1. 验证订单所有权
if req.wallet_address != order.owner_address {
    return Err("FORBIDDEN: Not order owner");
}

// 2. 验证市场状态
if market.status != "active" {
    return Err("MARKET_NOT_ACTIVE");
}

// 3. 验证是否赛前
if now >= market.start_time {
    return Err("MARKET_LIVE: Cannot cancel live orders");
}
```

---

## 5. 强平机制

### 5.1 强平价计算

强平价是指当赔率变动到某个阈值时，订单将被系统强制平仓。

**计算公式**:
```
liquidation_odds = entry_odds × (1 - liquidation_threshold)

# 示例
entry_odds = 2.0      # 入场赔率
threshold = 0.8       # 80% 阈值
liquidation_odds = 2.0 × 0.2 = 0.4
```

### 5.2 强平触发条件

| 条件 | 公式 |
|------|------|
| Home订单 | `live_odds_home <= liquidation_odds_home` |
| Away订单 | `live_odds_away <= liquidation_odds_away` |

### 5.3 强平处理流程

```mermaid
sequenceDiagram
    participant OddsMonitor
    participant OrderService
    participant User
    participant Ledger
    
    OddsMonitor->>OrderService: 检测到强平触发
    OrderService->>OrderService: 标记订单 status=liquidated
    OrderService->>Ledger: 记录平仓盈亏 (通常为负)
    OrderService->>User: WebSocket 推送强平通知
```

### 5.4 强平相关字段

| 字段 | 类型 | 说明 |
|------|------|------|
| `liquidation_price` | NUMERIC | 强平价格 |
| `liquidated_at` | TIMESTAMPTZ | 强平时间 |
| `liquidation_reason` | VARCHAR | 强平原因 |

---

## 6. 结算机制

### 6.1 自动结算触发

- 比赛结束事件 (SSE/WebSocket)
- 定时任务扫描已结束市场
- 管理员手动结算

### 6.2 结算逻辑

```rust
fn calculate_payout(order: &Order, winning_option: i16) -> f64 {
    let is_win = (order.option == winning_option);
    let is_draw = (winning_option == 2);  // 平局情况
    
    if is_draw {
        order.amount  // 退还本金
    } else if is_win {
        order.amount * order.odds  // 本金 × 赔率
    } else {
        0.0  // 输掉全部本金
    }
}
```

### 6.3 结算状态更新

| 字段 | 更新值 |
|------|--------|
| `status` | 'settled' |
| `closed_at` | NOW() |
| `close_price` | 计算后的收益 |
| `close_pnl` | close_price - amount |

### 6.4 奖励领取流程

1. 结算完成后，用户可点击"领取奖励"
2. 调用 `/orders/{id}/claim` API
3. 创建 `payout_claims` 记录
4. 后台异步处理链上 mint 操作
5. 更新余额，发送通知

---

## 7. 数据结构

### 7.1 订单表 (orders) 完整结构

```sql
CREATE TABLE orders (
    -- 主键
    id BIGSERIAL PRIMARY KEY,
    order_id BIGINT UNIQUE NOT NULL,
    
    -- 关联
    user_id BIGINT NOT NULL REFERENCES users(id),
    market_id BIGINT NOT NULL REFERENCES markets(id),
    fixture_id BIGINT,  -- 业务级市场ID
    
    -- 订单信息
    amount NUMERIC NOT NULL,
    odds NUMERIC NOT NULL,
    option SMALLINT NOT NULL,  -- 0=Home, 1=Away
    signature VARCHAR,
    
    -- 订单类型
    order_type VARCHAR(20) DEFAULT 'market',  -- market/limit
    limit_odds NUMERIC(10,4),
    limit_expires_at TIMESTAMPTZ,
    filled_at TIMESTAMPTZ,
    
    -- 赔率验证
    submitted_odds NUMERIC(10,4),
    validated_odds NUMERIC(10,4),
    odds_tick_id BIGINT,
    odds_tick_ts TIMESTAMPTZ,
    
    -- 状态
    status ORDER_STATUS DEFAULT 'placed',
    onchain_status VARCHAR,
    
    -- 平仓/结算
    close_price NUMERIC,
    close_pnl NUMERIC,
    closed_at TIMESTAMPTZ,
    
    -- 强平
    liquidation_price NUMERIC,
    liquidated_at TIMESTAMPTZ,
    liquidation_reason VARCHAR,
    
    -- 元数据
    version INT DEFAULT 1,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
```

### 7.2 前端订单对象

```typescript
interface Order {
  id: number;
  orderId: number;
  marketId: number;
  fixtureId: number | null;
  
  // 基础信息
  amount: number;
  odds: number;
  option: 0 | 1;  // 0=Home, 1=Away
  orderType: 'market' | 'limit';
  
  // 状态
  status: 'pending' | 'placed' | 'cancelled' | 'settled' | 'liquidated' | 'expired';
  
  // 限价单
  limitOdds?: number;
  filledAt?: string;
  
  // 结算
  closePrice?: number;
  closePnl?: number;
  closedAt?: string;
  
  // 显示用
  teamName: string;
  potentialProfit: number;
  payout: number;
  claimed: boolean;
  
  // 时间
  createdAt: string;
  updatedAt: string;
}
```

---

## 8. 订单回显标准 (Order Display Standard)

本章节定义订单在前端界面显示时应包含的所有**非敏感**信息字段，确保用户可以清晰了解订单状态。

### 8.1 订单显示对象 (OrderDisplayDTO)

```typescript
/**
 * 订单回显标准数据传输对象
 * 仅包含非敏感、可公开展示的信息
 */
interface OrderDisplayDTO {
  // ==================== 订单标识 ====================
  /** 订单ID（数据库主键） */
  id: number;
  /** 业务订单ID（用于链上） */
  orderId: number;
  /** 订单创建时间 */
  createdAt: string;  // ISO 8601
  /** 订单更新时间 */
  updatedAt: string;
  
  // ==================== 用户信息（脱敏） ====================
  /** 用户钱包地址（脱敏显示） */
  walletAddressMasked: string;  // 如 "0x1234...abcd"
  /** 用户昵称（如有） */
  username?: string;
  /** 用户头像URL */
  avatarUrl?: string;
  
  // ==================== 市场信息 ====================
  /** 市场ID */
  marketId: number;
  /** 业务级市场ID（fixture_id） */
  fixtureId: number | null;
  /** 联赛名称 */
  league: string;  // 如 "NBA"
  /** 比赛标题 */
  matchTitle: string;  // 如 "Lakers vs Warriors"
  /** 比赛开始时间 */
  matchStartTime: string;
  /** 市场状态 */
  marketStatus: 'pending' | 'active' | 'closed' | 'settled' | 'cancelled';
  
  // ==================== 球队信息 ====================
  /** 主队信息 */
  homeTeam: {
    name: string;       // "Los Angeles Lakers"
    shortName: string;  // "Lakers"
    tricode: string;    // "LAL"
    logoUrl?: string;   // 球队Logo
  };
  /** 客队信息 */
  awayTeam: {
    name: string;
    shortName: string;
    tricode: string;
    logoUrl?: string;
  };
  /** 当前比分（进行中/已结束） */
  score?: {
    home: number;
    away: number;
  };
  
  // ==================== 下单方向 ====================
  /** 下注选项 */
  option: 0 | 1;  // 0=Home, 1=Away
  /** 下注方向文字 */
  optionLabel: string;  // "主队" | "客队"
  /** 下注球队名称 */
  betTeamName: string;  // "Lakers"
  /** 下注球队Logo */
  betTeamLogo?: string;
  
  // ==================== 订单金额 ====================
  /** 下注金额 */
  amount: number;
  /** 金额单位 */
  currency: string;  // "KMARK"
  /** 杠杆倍数 */
  leverage: number;  // 默认 1
  /** 实际投入金额（amount × leverage） */
  actualAmount: number;
  
  // ==================== 赔率信息 ====================
  /** 成交赔率 */
  odds: number;
  /** 赔率显示格式 */
  oddsDisplay: string;  // "@ 1.85"
  /** 提交时的赔率 */
  submittedOdds?: number;
  /** 当前实时赔率（持仓时） */
  liveOdds?: number;
  
  // ==================== 订单类型 ====================
  /** 订单类型 */
  orderType: 'market' | 'limit';
  /** 订单类型显示 */
  orderTypeLabel: string;  // "市价单" | "限价单"
  /** 限价单目标赔率 */
  limitOdds?: number;
  /** 限价单有效期 */
  limitExpiresAt?: string;
  /** 限价单成交时间 */
  filledAt?: string;
  
  // ==================== 订单状态 ====================
  /** 订单状态 */
  status: 'pending' | 'placed' | 'cancelled' | 'settled' | 'liquidated' | 'expired';
  /** 状态显示文字 */
  statusLabel: string;  // "进行中" | "已结算" | ...
  /** 状态颜色 */
  statusColor: string;  // "green" | "red" | "gray" | ...
  /** 状态图标 */
  statusIcon: string;  // "🟢" | "❌" | ...
  
  // ==================== 盈亏信息 ====================
  /** 预期收益（未结算时） */
  potentialProfit: number;
  /** 预期总回报 */
  potentialPayout: number;
  /** 实际盈亏（已结算时） */
  closePnl?: number;
  /** 盈亏比例 */
  pnlPercentage?: number;  // 如 +85.00%
  /** 盈亏显示 */
  pnlDisplay?: string;  // "+85.00 KMARK"
  /** 是否盈利 */
  isProfit?: boolean;
  
  // ==================== 结算信息 ====================
  /** 结算时间 */
  closedAt?: string;
  /** 结算价格 */
  closePrice?: number;
  /** 比赛结果 */
  matchResult?: {
    winningOption: 0 | 1 | 2;  // 0=Home, 1=Away, 2=Draw
    winningTeam: string;
    finalScore: string;  // "108 - 102"
  };
  /** 是否可领取 */
  claimable: boolean;
  /** 是否已领取 */
  claimed: boolean;
  /** 领取ID */
  claimId?: number;
  
  // ==================== 强平信息 ====================
  /** 是否已强平 */
  isLiquidated: boolean;
  /** 强平价格 */
  liquidationPrice?: number;
  /** 强平时间 */
  liquidatedAt?: string;
  /** 强平原因 */
  liquidationReason?: string;
  
  // ==================== 操作权限 ====================
  /** 可执行的操作 */
  actions: {
    canCancel: boolean;    // 可取消
    canClaim: boolean;     // 可领取
    canView: boolean;      // 可查看详情
  };
}
```

### 8.2 字段分类汇总

#### A. 用户信息（脱敏显示）

| 字段 | 类型 | 示例 | 说明 |
|------|------|------|------|
| walletAddressMasked | string | "0x1234...abcd" | 钱包地址脱敏，前6后4 |
| username | string? | "Player123" | 用户昵称 |
| avatarUrl | string? | "/avatars/1.png" | 用户头像 |

#### B. 下单方向信息

| 字段 | 类型 | 示例 | 说明 |
|------|------|------|------|
| option | 0 \| 1 | 0 | 0=主队, 1=客队 |
| optionLabel | string | "主队" | 方向中文 |
| betTeamName | string | "Lakers" | 下注球队名 |
| betTeamLogo | string? | "/logos/lal.png" | 球队Logo |

#### C. 球队信息

| 字段 | 类型 | 示例 | 说明 |
|------|------|------|------|
| homeTeam.name | string | "Los Angeles Lakers" | 主队全名 |
| homeTeam.shortName | string | "Lakers" | 主队简称 |
| homeTeam.tricode | string | "LAL" | 主队三字码 |
| awayTeam.* | 同上 | - | 客队信息 |
| score.home | number | 108 | 主队得分 |
| score.away | number | 102 | 客队得分 |

#### D. 金额与赔率

| 字段 | 类型 | 示例 | 说明 |
|------|------|------|------|
| amount | number | 100 | 下注金额 |
| odds | number | 1.85 | 成交赔率 |
| potentialProfit | number | 85 | 预期收益 |
| closePnl | number? | 85 | 实际盈亏 |

#### E. 状态与时间

| 字段 | 类型 | 示例 | 说明 |
|------|------|------|------|
| status | enum | "placed" | 订单状态 |
| statusLabel | string | "进行中" | 状态文字 |
| createdAt | string | "2026-01-12T08:30:00Z" | 创建时间 |
| closedAt | string? | "2026-01-12T10:30:00Z" | 结算时间 |

### 8.3 状态显示映射表

| status | statusLabel | statusColor | statusIcon | 说明 |
|--------|-------------|-------------|------------|------|
| pending | 待成交 | #FFA500 (橙) | ⏳ | 限价单等待触发 |
| placed | 进行中 | #22C55E (绿) | 🟢 | 持仓中，等待结算 |
| cancelled | 已取消 | #9CA3AF (灰) | ⊘ | 用户取消或系统取消 |
| settled (win) | 已结算-胜利 | #22C55E (绿) | ✅ | 预测正确，获得收益 |
| settled (lose) | 已结算-失败 | #EF4444 (红) | ❌ | 预测错误，损失本金 |
| liquidated | 已强平 | #F97316 (橙) | ⚡ | 触发强平线 |
| expired | 已过期 | #9CA3AF (灰) | ⏰ | 限价单超时未成交 |

### 8.4 API 响应示例

```json
{
  "success": true,
  "data": {
    "id": 15,
    "orderId": 1768152369001,
    "createdAt": "2026-01-12T08:30:00Z",
    "updatedAt": "2026-01-12T08:30:00Z",
    
    "walletAddressMasked": "0x1234...abcd",
    "username": "Player123",
    
    "marketId": 255,
    "fixtureId": 1768152369,
    "league": "NBA",
    "matchTitle": "Lakers vs Warriors",
    "matchStartTime": "2026-01-12T08:30:00Z",
    "marketStatus": "active",
    
    "homeTeam": {
      "name": "Los Angeles Lakers",
      "shortName": "Lakers",
      "tricode": "LAL",
      "logoUrl": "/logos/lal.png"
    },
    "awayTeam": {
      "name": "Golden State Warriors",
      "shortName": "Warriors",
      "tricode": "GSW",
      "logoUrl": "/logos/gsw.png"
    },
    "score": {
      "home": 55,
      "away": 48
    },
    
    "option": 0,
    "optionLabel": "主队",
    "betTeamName": "Lakers",
    "betTeamLogo": "/logos/lal.png",
    
    "amount": 100,
    "currency": "KMARK",
    "leverage": 1,
    "actualAmount": 100,
    
    "odds": 1.85,
    "oddsDisplay": "@ 1.85",
    "liveOdds": 1.72,
    
    "orderType": "market",
    "orderTypeLabel": "市价单",
    
    "status": "placed",
    "statusLabel": "进行中",
    "statusColor": "#22C55E",
    "statusIcon": "🟢",
    
    "potentialProfit": 85,
    "potentialPayout": 185,
    
    "claimable": false,
    "claimed": false,
    "isLiquidated": false,
    
    "actions": {
      "canCancel": true,
      "canClaim": false,
      "canView": true
    }
  }
}
```

### 8.5 敏感信息排除清单

以下字段**不应**在订单回显中包含：

| 排除字段 | 原因 |
|----------|------|
| signature | 钱包签名，安全敏感 |
| user_id | 数据库内部ID |
| password_hash | 密码信息 |
| salt | 加密盐值 |
| onchain_status | 链上内部状态 |
| odds_tick_id | 内部关联ID |
| version | 乐观锁版本号 |

---

## 9. 用户界面设计

### 8.1 下注面板

```
┌─────────────────────────────────────┐
│  🏀 Lakers vs Warriors              │
│  2026-01-12 08:30 PM                │
├─────────────────────────────────────┤
│                                     │
│  ┌───────────┐   ┌───────────┐     │
│  │   HOME    │   │   AWAY    │     │
│  │  Lakers   │   │ Warriors  │     │
│  │  @ 1.85   │   │  @ 2.15   │     │
│  └───────────┘   └───────────┘     │
│                 [选中]              │
├─────────────────────────────────────┤
│  订单类型:  ● 市价单  ○ 限价单      │
│                                     │
│  下注金额:  [________] KMARK        │
│                                     │
│  杠杆倍数:  [1x ▼]                  │
│                                     │
│  ─────────────────────────────────  │
│  预期收益:  215.00 KMARK            │
│  手续费:    2.00 KMARK (1%)         │
│  ─────────────────────────────────  │
│                                     │
│  [       确认下注       ]           │
│                                     │
└─────────────────────────────────────┘
```

### 8.2 限价单面板

```
┌─────────────────────────────────────┐
│  订单类型:  ○ 市价单  ● 限价单      │
│                                     │
│  下注金额:  [  100   ] KMARK        │
│                                     │
│  目标赔率:  [  2.50  ]              │
│  当前赔率:  2.15 (需上涨16.3%)      │
│                                     │
│  有效期:    [比赛开始前 ▼]          │
│                                     │
│  ─────────────────────────────────  │
│  触发后收益:  250.00 KMARK          │
│  ─────────────────────────────────  │
│                                     │
│  [       挂单等待       ]           │
│                                     │
└─────────────────────────────────────┘
```

### 8.3 我的订单列表

```
┌─────────────────────────────────────────────────────┐
│  📋 我的预测                                         │
├─────────────────────────────────────────────────────┤
│                                                     │
│  ┌─────────────────────────────────────────────┐   │
│  │ 🟢 Lakers @ 1.85        [进行中]            │   │
│  │ 下注: 100 KMARK  |  预期收益: +85 KMARK     │   │
│  │ 下单时间: 01-12 08:15                       │   │
│  │                           [取消订单]        │   │
│  └─────────────────────────────────────────────┘   │
│                                                     │
│  ┌─────────────────────────────────────────────┐   │
│  │ 🟡 Warriors @ 2.35      [待成交-限价单]      │   │
│  │ 挂单: 50 KMARK  |  目标赔率: @ 2.50         │   │
│  │ 当前赔率: 2.35  |  差距: +6.4%              │   │
│  │                           [取消挂单]        │   │
│  └─────────────────────────────────────────────┘   │
│                                                     │
│  ┌─────────────────────────────────────────────┐   │
│  │ ✅ Lakers @ 1.90        [已结算-胜利]        │   │
│  │ 本金: 100  |  收益: +90 KMARK               │   │
│  │                           [领取奖励]        │   │
│  └─────────────────────────────────────────────┘   │
│                                                     │
│  ┌─────────────────────────────────────────────┐   │
│  │ ❌ Warriors @ 2.10      [已结算-失败]        │   │
│  │ 本金: 50  |  损失: -50 KMARK                │   │
│  │                                             │   │
│  └─────────────────────────────────────────────┘   │
│                                                     │
│  ┌─────────────────────────────────────────────┐   │
│  │ ⚠️ Lakers @ 1.95       [已强平]             │   │
│  │ 本金: 200  |  损失: -180 KMARK              │   │
│  │ 强平原因: 赔率跌破强平线                     │   │
│  └─────────────────────────────────────────────┘   │
│                                                     │
│  ┌─────────────────────────────────────────────┐   │
│  │ ⬜ Warriors @ 2.80      [已取消]            │   │
│  │ 原下注: 100 KMARK  |  已退还                │   │
│  │                                             │   │
│  └─────────────────────────────────────────────┘   │
│                                                     │
└─────────────────────────────────────────────────────┘
```

### 8.4 订单状态颜色编码

| 状态 | 颜色 | 图标 |
|------|------|------|
| pending | 🟡 黄色 | ⏳ |
| placed | 🟢 绿色 | 📊 |
| cancelled | ⬜ 灰色 | ⊘ |
| settled (win) | ✅ 绿色 | ✓ |
| settled (lose) | ❌ 红色 | ✗ |
| liquidated | ⚠️ 橙色 | ⚡ |
| expired | ⬜ 灰色 | ⏰ |

---

## 9. API 接口设计

### 9.1 创建订单

```http
POST /api/v1/orders/address

Request:
{
  "wallet_address": "0x...",
  "market_id": 1234567890,
  "amount": 100,
  "odds": 1.85,
  "option": 0,  // 0=Home, 1=Away
  "signature": "0x...",
  "order_type": "market",  // or "limit"
  "limit_odds": 2.50       // 仅限价单
}

Response:
{
  "success": true,
  "data": {
    "orderId": 1768152369001,
    "userId": 70,
    "status": "placed",
    "message": "Order created successfully"
  }
}
```

### 9.2 取消订单

```http
POST /api/v1/compat/positions/close

Request:
{
  "position_id": 15,
  "wallet_address": "0x..."
}

Response:
{
  "success": true,
  "data": {
    "id": 15,
    "status": "cancelled",
    "close_pnl": 0
  }
}
```

### 9.3 获取用户订单

```http
GET /api/v1/users/{wallet_address}/orders

Response:
{
  "success": true,
  "data": [
    {
      "id": 15,
      "order_id": 1768152369001,
      "market_id": 255,
      "fixture_id": 1768152369,
      "amount": "100",
      "odds": "1.85",
      "option": 0,
      "status": "placed",
      "order_type": "market",
      "created_at": "2026-01-12T08:30:00Z"
    }
  ]
}
```

### 9.4 领取奖励

```http
POST /api/v1/orders/{id}/claim

Request:
{
  "wallet_address": "0x..."
}

Response:
{
  "success": true,
  "data": {
    "claim_id": 123,
    "status": "pending",
    "amount": "185000000000000000000"
  }
}
```

---

## 10. 错误码表

| 错误码 | HTTP状态 | 说明 |
|--------|----------|------|
| INVALID_ARGS | 400 | 参数无效 |
| INSUFFICIENT_BALANCE | 400 | 余额不足 |
| MARKET_NOT_FOUND | 404 | 市场不存在 |
| MARKET_NOT_ACTIVE | 400 | 市场未激活 |
| MARKET_LIVE | 400 | 赛中不可取消 |
| SLIPPAGE_TOO_HIGH | 422 | 滑点超限 |
| ODDS_EXPIRED | 422 | 赔率过期 |
| ORDER_NOT_FOUND | 404 | 订单不存在 |
| FORBIDDEN | 403 | 无权限操作 |
| ALREADY_SETTLED | 400 | 订单已结算 |
| ALREADY_CANCELLED | 400 | 订单已取消 |

---

## 11. 待实现功能

### V2 路线图

| 功能 | 优先级 | 说明 |
|------|--------|------|
| 赛中 Cash-Out | P1 | 根据实时赔率计算退出价值 |
| 部分平仓 | P2 | 允许部分退出持仓 |
| 自动止盈止损 | P2 | 设置目标价自动平仓 |
| 订单撮合 | P3 | 用户间对手盘撮合 |
| 杠杆交易 | P3 | 保证金杠杆机制 |

---

## 12. 附录

### A. 订单流水示例

```
[2026-01-12 08:15:00] 用户下单
  → status: placed
  → amount: 100 KMARK
  → odds: 1.85
  → option: Home (Lakers)

[2026-01-12 10:30:00] 比赛结束 (Lakers 胜)
  → status: settled
  → close_price: 185 KMARK
  → close_pnl: +85 KMARK

[2026-01-12 10:35:00] 用户领取奖励
  → payout_claims.status: pending → succeeded
  → 余额增加: 185 KMARK
```

### B. 关键配置项

| 配置 | 环境变量 | 默认值 |
|------|----------|--------|
| 最大滑点 | MAX_SLIPPAGE_BPS | 300 |
| 赔率过期时间 | MAX_ODDS_AGE_SEC | 10 |
| 限价单默认有效期 | LIMIT_ORDER_TTL_SEC | 86400 |
| 强平阈值 | LIQUIDATION_THRESHOLD | 0.8 |

---

*文档版本: 1.0.0*  
*最后更新: 2026-01-12*
