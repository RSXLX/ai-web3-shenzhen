# 订单平仓与结算详细需求

## 概述

本文档定义 KMarket 平台订单的平仓（Close Position）和结算（Settlement）功能的完整需求，包括业务规则、触发条件、盈亏计算、API接口和用户交互流程。

---

## 1. 术语定义

| 术语 | 英文 | 说明 |
|------|------|------|
| **平仓** | Close Position | 用户主动退出持仓，提前结束订单 |
| **结算** | Settlement | 比赛结束后，系统根据结果自动计算盈亏 |
| **强平** | Liquidation | 因赔率变动触发强平线，系统强制平仓 |
| **Cash-Out** | Cash-Out | 赛中平仓，根据当前赔率计算退出价值 |

---

## 2. 平仓功能

### 2.1 平仓类型

| 类型 | 阶段 | 触发方 | 退款规则 |
|------|------|--------|----------|
| **赛前取消** | Pre-Match | 用户 | 100% 本金退还 |
| **赛中Cash-Out** | In-Play | 用户 | 按当前赔率计算价值 |
| **系统强平** | In-Play | 系统 | 按强平价计算残值 |
| **订单过期** | Pre-Match | 系统 | 100% 本金退还（限价单） |

### 2.2 赛前取消 (Pre-Match Cancel)

#### 2.2.1 业务规则

```yaml
触发条件:
  - 市场状态: active
  - 当前时间: < market.start_time
  - 订单状态: placed 或 pending
  - 请求者: 订单所有者

退款金额: 订单本金 × 100%
手续费: 0
订单状态: cancelled
余额操作: 立即返还到用户 KMARK 余额
```

#### 2.2.2 处理流程

```mermaid
sequenceDiagram
    participant User as 用户
    participant Frontend as 前端
    participant Backend as 后端
    participant DB as 数据库
    
    User->>Frontend: 点击"取消订单"
    Frontend->>Backend: POST /compat/positions/close
    Backend->>DB: 验证订单所有权
    Backend->>DB: 验证市场状态
    Backend->>DB: 验证是否赛前
    
    alt 验证通过
        Backend->>DB: UPDATE orders SET status='cancelled'
        Backend->>DB: UPDATE users SET kmark_balance += amount
        Backend->>DB: INSERT order_audits (action='cancelled')
        Backend->>Frontend: 200 OK { status: 'cancelled' }
        Frontend->>User: 显示"订单已取消，余额已退还"
    else 验证失败
        Backend->>Frontend: 400 Error (MARKET_LIVE / FORBIDDEN)
        Frontend->>User: 显示错误信息
    end
```

#### 2.2.3 API 接口

```http
POST /api/v1/compat/positions/close

Request:
{
  "position_id": 15,          // 订单ID
  "wallet_address": "0x...",  // 用户钱包地址
  "close_price": null         // 可选，默认等于本金
}

Response (成功):
{
  "success": true,
  "data": {
    "id": 15,
    "order_id": 1768154156001,
    "status": "cancelled",
    "close_price": 100,
    "close_pnl": 0,
    "closed_at": "2026-01-12T09:30:00Z"
  }
}

Response (失败 - 赛中):
{
  "success": false,
  "error": {
    "code": "MARKET_LIVE",
    "message": "Cannot cancel live orders"
  }
}
```

### 2.3 赛中Cash-Out (V2 规划)

> [!NOTE]
> 当前版本禁止赛中平仓。以下为 V2 规划。

#### 2.3.1 Cash-Out 价值计算

```
cash_out_value = amount × (current_odds / entry_odds) × (1 - fee_rate)

示例:
  entry_odds = 2.0      # 入场赔率
  current_odds = 2.5    # 当前赔率（对我方有利）
  amount = 100          # 本金
  fee_rate = 0.02       # 2% 手续费
  
  cash_out_value = 100 × (2.5 / 2.0) × 0.98 = 122.5 KMARK
```

#### 2.3.2 Cash-Out 规则

| 条件 | 说明 |
|------|------|
| 赔率有利 | `current_odds > entry_odds` → 可获利退出 |
| 赔率不利 | `current_odds < entry_odds` → 亏损退出 |
| 最小间隔 | 两次 Cash-Out 操作间隔 >= 30秒 |
| 手续费 | 1-3% (可配置) |
| 比分限制 | 比赛最后5分钟可能禁止 Cash-Out |

---

## 3. 结算功能

### 3.1 结算触发条件

| 触发方式 | 说明 |
|----------|------|
| **自动结算** | 比赛结束事件触发（SSE/WebSocket） |
| **定时扫描** | 定时任务扫描已结束但未结算的市场 |
| **手动结算** | 管理员在后台手动触发 |

### 3.2 结算逻辑

#### 3.2.1 结果判定

```rust
enum MatchResult {
    HomeWin = 0,   // 主队胜
    AwayWin = 1,   // 客队胜
    Draw = 2,      // 平局（如适用）
}

fn determine_result(market: &Market) -> MatchResult {
    if market.home_score > market.away_score {
        MatchResult::HomeWin
    } else if market.away_score > market.home_score {
        MatchResult::AwayWin
    } else {
        MatchResult::Draw
    }
}
```

#### 3.2.2 盈亏计算

```rust
struct SettlementResult {
    order_id: i64,
    is_win: bool,
    close_price: f64,   // 结算金额
    close_pnl: f64,     // 盈亏 = close_price - amount
}

fn calculate_settlement(order: &Order, winning_option: i16) -> SettlementResult {
    let is_draw = winning_option == 2;
    let is_win = order.option == winning_option;
    
    let (close_price, close_pnl) = if is_draw {
        // 平局: 退还本金
        (order.amount, 0.0)
    } else if is_win {
        // 胜利: 本金 × 赔率
        let payout = order.amount * order.odds;
        (payout, payout - order.amount)
    } else {
        // 失败: 损失全部本金
        (0.0, -order.amount)
    };
    
    SettlementResult {
        order_id: order.id,
        is_win,
        close_price,
        close_pnl,
    }
}
```

#### 3.2.3 结算示例

| 场景 | 本金 | 赔率 | 结果 | Close Price | Close PnL |
|------|------|------|------|-------------|-----------|
| 预测正确 | 100 | 1.85 | Win | 185 | +85 |
| 预测错误 | 100 | 1.85 | Lose | 0 | -100 |
| 平局 | 100 | 1.85 | Draw | 100 | 0 |

### 3.3 结算处理流程

```mermaid
sequenceDiagram
    participant SSE as SSE/定时任务
    participant Settler as 结算服务
    participant DB as 数据库
    participant User as 用户余额
    participant Notify as 通知服务
    
    SSE->>Settler: 比赛结束事件
    Settler->>DB: 查询市场 & 关联订单
    
    loop 每个订单
        Settler->>Settler: 计算盈亏
        Settler->>DB: UPDATE orders SET status='settled', close_pnl=...
        
        alt 用户胜利
            Settler->>User: 增加余额 (close_price)
            Settler->>DB: INSERT payout_claims (status='pending')
        end
        
        Settler->>DB: INSERT order_audits (action='settled')
    end
    
    Settler->>DB: UPDATE markets SET status='settled'
    Settler->>Notify: 推送结算通知
```

### 3.4 结算 API

#### 3.4.1 管理员手动结算

```http
POST /api/v1/admin/markets/{id}/settle

Request:
{
  "winning_option": 0,      // 0=Home, 1=Away, 2=Draw
  "home_score": 108,
  "away_score": 102
}

Response:
{
  "success": true,
  "data": {
    "market_id": 255,
    "status": "settled",
    "winning_option": 0,
    "orders_settled": 15,
    "total_payout": 2850.50
  }
}
```

#### 3.4.2 批量结算（含订单）

```http
POST /api/v1/admin/markets/{id}/settle-and-orders

Request:
{
  "winning_option": 0,
  "auto_payout": true      // 是否自动触发链上发放
}
```

---

## 4. 奖励领取

### 4.1 领取流程

```mermaid
stateDiagram-v2
    [*] --> Settled: 比赛结算
    Settled --> Claimable: 用户胜利
    Settled --> NotClaimable: 用户失败
    
    Claimable --> ClaimPending: 用户点击领取
    ClaimPending --> Processing: 后台处理
    Processing --> Succeeded: 链上交易成功
    Processing --> Failed: 链上交易失败
    
    Succeeded --> [*]
    Failed --> Claimable: 可重试
    NotClaimable --> [*]
```

### 4.2 领取 API

```http
POST /api/v1/orders/{id}/claim

Request:
{
  "wallet_address": "0x..."
}

Response (成功):
{
  "success": true,
  "data": {
    "claim_id": 123,
    "order_id": 15,
    "amount_wei": "185000000000000000000",
    "status": "pending",
    "estimated_time": "30s"
  }
}

Response (失败):
{
  "success": false,
  "error": {
    "code": "NOT_CLAIMABLE",
    "message": "Order is not in claimable state"
  }
}
```

### 4.3 领取状态查询

```http
GET /api/v1/orders/{id}/claim-status

Response:
{
  "success": true,
  "data": {
    "claim_id": 123,
    "status": "succeeded",
    "tx_hash": "0x...",
    "amount": "185",
    "completed_at": "2026-01-12T10:35:00Z"
  }
}
```

---

## 5. 数据库字段更新

### 5.1 平仓/结算时更新的字段

| 字段 | 平仓时 | 结算时 | 说明 |
|------|--------|--------|------|
| `status` | 'cancelled' | 'settled' | 订单状态 |
| `close_price` | amount | 计算值 | 结算金额 |
| `close_pnl` | 0 | 计算值 | 盈亏金额 |
| `closed_at` | NOW() | NOW() | 关闭时间 |

### 5.2 SQL 示例

```sql
-- 平仓（取消订单）
UPDATE orders 
SET status = 'cancelled',
    close_price = amount,
    close_pnl = 0,
    closed_at = NOW(),
    version = version + 1
WHERE id = $1 AND version = $2;

-- 结算订单
UPDATE orders 
SET status = 'settled',
    close_price = $1,      -- 计算后的结算金额
    close_pnl = $2,        -- 盈亏
    closed_at = NOW(),
    version = version + 1
WHERE id = $3 AND status = 'placed';
```

---

## 6. 杠杆与爆仓线机制

### 6.1 杠杆概念

| 术语 | 说明 |
|------|------|
| **杠杆倍数** (Leverage) | 用户投入的资金放大倍数 |
| **保证金** (Margin) | 用户实际投入的本金 |
| **名义价值** (Notional Value) | 保证金 × 杠杆倍数 |
| **维持保证金** (Maintenance Margin) | 维持仓位所需的最低保证金 |
| **爆仓线** (Liquidation Price) | 触发强制平仓的赔率阈值 |

### 6.2 杠杆计算公式

```
名义价值 = 保证金 × 杠杆倍数
实际下注金额 = 名义价值

示例:
  保证金 = 100 KMARK
  杠杆倍数 = 3x
  名义价值 = 100 × 3 = 300 KMARK (实际下注)
```

### 6.3 盈亏计算（含杠杆）

```
盈亏 = 名义价值 × (结算赔率 - 1) × 方向系数
实际收益率 = 盈亏 / 保证金 × 100%

方向系数:
  - 预测正确: +1
  - 预测错误: -1 (最大亏损 = 保证金)

示例 (3x杠杆，预测正确):
  保证金 = 100 KMARK
  名义价值 = 300 KMARK
  入场赔率 = 2.0
  
  盈利 = 300 × (2.0 - 1) × 1 = 300 KMARK
  实际收益率 = 300 / 100 = 300%
  
  总回收 = 保证金 + 盈利 = 100 + 300 = 400 KMARK
```

### 6.4 爆仓线计算

爆仓线是指当赔率变动到某个阈值时，用户的保证金将被完全损失，系统触发强制平仓。

#### 6.4.1 爆仓条件

```
当: 浮动亏损 >= 保证金 × (1 - 维持保证金率)
则: 触发强制平仓
```

#### 6.4.2 爆仓价格公式

```
对于做多(预测赔率上涨)的订单:
  爆仓赔率 = 入场赔率 × (1 - 1/杠杆 + 维持保证金率/杠杆)

对于KMarket体育博彩场景:
  爆仓赔率 = 入场赔率 × (1 - 1/杠杆)

简化公式 (维持保证金率=0):
  爆仓赔率 = 入场赔率 × (杠杆-1) / 杠杆
```

#### 6.4.3 爆仓价格示例

| 杠杆 | 入场赔率 | 爆仓赔率 | 距爆仓跌幅 |
|------|----------|----------|------------|
| 1x | 2.00 | 0 (无爆仓) | - |
| 2x | 2.00 | 1.00 | -50% |
| 3x | 2.00 | 1.33 | -33% |
| 5x | 2.00 | 1.60 | -20% |
| 10x | 2.00 | 1.80 | -10% |

### 6.5 强平处理流程

```mermaid
sequenceDiagram
    participant Monitor as 赔率监控
    participant Engine as 强平引擎
    participant DB as 数据库
    participant User as 用户

    loop 每2秒
        Monitor->>DB: 获取最新赔率
        Monitor->>Monitor: 遍历所有杠杆订单
        
        alt 赔率 <= 爆仓线
            Monitor->>Engine: 触发强平 (order_id)
            Engine->>DB: UPDATE orders SET status='liquidated'
            Engine->>DB: 记录强平日志
            Engine->>User: 推送强平通知
        end
    end
```

### 6.6 杠杆相关数据字段

#### 6.6.1 订单表扩展字段

```sql
ALTER TABLE orders ADD COLUMN IF NOT EXISTS
  leverage SMALLINT DEFAULT 1,              -- 杠杆倍数
  margin NUMERIC,                           -- 保证金
  notional_value NUMERIC,                   -- 名义价值
  liquidation_price NUMERIC,                -- 爆仓价
  maintenance_margin_rate NUMERIC(5,4) DEFAULT 0.05;  -- 维持保证金率 5%
```

#### 6.6.2 字段说明

| 字段 | 类型 | 说明 |
|------|------|------|
| leverage | SMALLINT | 杠杆倍数，1-10 |
| margin | NUMERIC | 用户实际投入的保证金 |
| notional_value | NUMERIC | 名义价值 = margin × leverage |
| liquidation_price | NUMERIC | 触发强平的赔率 |
| maintenance_margin_rate | NUMERIC | 维持保证金率 |

### 6.7 创建杠杆订单

```rust
fn create_leveraged_order(
    margin: f64,           // 保证金
    leverage: u8,          // 杠杆倍数
    entry_odds: f64,       // 入场赔率
    option: i16,           // 0=Home, 1=Away
) -> Order {
    let notional_value = margin * leverage as f64;
    
    // 计算爆仓价 (简化: 不考虑维持保证金)
    let liquidation_price = if leverage == 1 {
        0.0  // 不杠杆不爆仓
    } else {
        entry_odds * (leverage - 1) as f64 / leverage as f64
    };
    
    Order {
        amount: notional_value,
        margin: Some(margin),
        leverage: Some(leverage as i16),
        notional_value: Some(notional_value),
        liquidation_price: Some(liquidation_price),
        odds: entry_odds,
        option,
        ..Default::default()
    }
}
```

### 6.8 杠杆结算示例

| 场景 | 保证金 | 杠杆 | 名义价值 | 入场赔率 | 结果 | 最终收益 | 收益率 |
|------|--------|------|----------|----------|------|----------|--------|
| 3x胜 | 100 | 3x | 300 | 2.0 | Win | +300 | +300% |
| 3x负 | 100 | 3x | 300 | 2.0 | Lose | -100 | -100% |
| 3x爆 | 100 | 3x | 300 | 2.0 | Liq@1.4 | -100 | -100% |

### 6.9 风控规则

| 规则 | 值 | 说明 |
|------|-----|------|
| 最大杠杆 | 10x | 用户可选最大杠杆 |
| 单笔最大保证金 | 10000 KMARK | 风险控制 |
| 单市场最大敞口 | 50000 KMARK | 防止过度集中 |
| 维持保证金率 | 5% | 爆仓缓冲 |
| 强平费率 | 1% | 强平时扣除 |

### 6.10 前端杠杆选择器

```
┌─────────────────────────────────────┐
│  杠杆倍数:                          │
│                                     │
│  [1x] [2x] [3x] [5x] [10x]         │
│                                     │
│  ─────────────────────────────────  │
│  保证金:     100 KMARK              │
│  实际下注:   300 KMARK (3x)         │
│  预期收益:   +255 KMARK (+255%)     │
│  爆仓赔率:   1.33 (-33.5%)          │
│  ─────────────────────────────────  │
│                                     │
│  ⚠️ 高杠杆伴随高风险，请谨慎操作    │
└─────────────────────────────────────┘
```

---

## 7. 错误处理

### 7.1 平仓错误码

| 错误码 | HTTP | 说明 | 用户提示 |
|--------|------|------|----------|
| MARKET_LIVE | 400 | 赛中不可取消 | "比赛进行中，无法取消订单" |
| MARKET_NOT_ACTIVE | 400 | 市场未激活 | "市场状态异常" |
| FORBIDDEN | 403 | 非订单所有者 | "无权操作此订单" |
| ALREADY_CANCELLED | 400 | 已取消 | "订单已取消" |
| ALREADY_SETTLED | 400 | 已结算 | "订单已结算" |

### 7.2 结算错误码

| 错误码 | HTTP | 说明 |
|--------|------|------|
| MARKET_NOT_ENDED | 400 | 比赛未结束 |
| INVALID_RESULT | 400 | 无效的结果选项 |
| ALREADY_SETTLED | 400 | 市场已结算 |

---

## 8. 前端交互

### 8.1 取消订单按钮状态

```typescript
function canCancelOrder(order: Order, market: Market): boolean {
  return (
    (order.status === 'placed' || order.status === 'pending') &&
    market.status === 'active' &&
    new Date() < new Date(market.start_time)
  );
}
```

### 8.2 领取奖励按钮状态

```typescript
function canClaimOrder(order: Order): boolean {
  return (
    order.status === 'settled' &&
    order.close_pnl > 0 &&
    !order.claimed
  );
}
```

### 8.3 UI 状态展示

```
┌─────────────────────────────────────────────┐
│ 🟢 Lakers @ 1.85        [进行中]            │
│ 下注: 100 KMARK  |  预期收益: +85 KMARK     │
│                           [取消订单]        │  ← 赛前可见
└─────────────────────────────────────────────┘

┌─────────────────────────────────────────────┐
│ ✅ Lakers @ 1.85        [已结算-胜利]        │
│ 本金: 100  |  收益: +85 KMARK              │
│                           [领取奖励]        │  ← 胜利可见
└─────────────────────────────────────────────┘

┌─────────────────────────────────────────────┐
│ ❌ Warriors @ 2.10      [已结算-失败]        │
│ 本金: 50  |  损失: -50 KMARK               │
│                   (无操作按钮)              │
└─────────────────────────────────────────────┘
```

---

## 9. 测试用例

### 9.1 平仓测试

| 用例 | 前置条件 | 操作 | 预期结果 |
|------|----------|------|----------|
| TC-C1 | 赛前+placed | 取消订单 | 成功，余额返还 |
| TC-C2 | 赛中+placed | 取消订单 | 失败，MARKET_LIVE |
| TC-C3 | 非所有者 | 取消订单 | 失败，FORBIDDEN |
| TC-C4 | 已取消 | 再次取消 | 失败，ALREADY_CANCELLED |

### 9.2 结算测试

| 用例 | 订单方向 | 比赛结果 | 预期 |
|------|----------|----------|------|
| TC-S1 | Home (0) | 主队胜 | 胜利，+盈利 |
| TC-S2 | Away (1) | 主队胜 | 失败，-本金 |
| TC-S3 | Home (0) | 平局 | 平局，退本金 |

---

*文档版本: 1.0.0*  
*最后更新: 2026-01-12*
