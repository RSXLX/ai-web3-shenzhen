# 限价单管理需求分析

> 版本：1.0  
> 更新日期：2026-01-09  
> 目标：定义限价单生命周期管理的完整功能需求

---

## 1. 概述

### 1.1 功能定位

限价单（Limit Order）允许用户设定目标赔率，当市场赔率达到或优于该目标时自动成交。这为用户提供了更灵活的下注策略，无需持续盯盘。

### 1.2 与市价单对比

| 特性 | 市价单 | 限价单 |
|------|--------|--------|
| 成交时机 | 立即 | 达到目标赔率时 |
| 成交赔率 | 当前市场赔率 | 目标赔率或更优 |
| 资金锁定 | 立即扣除 | 预锁定（冻结） |
| 取消机制 | 不适用 | 可随时取消 |
| 适用场景 | 即时下注 | 策略性埋单 |

### 1.3 业务价值

- **用户便利**：无需持续关注赔率变化
- **提高转化**：降低因犹豫导致的流失
- **增加深度**：为市场提供更多流动性

---

## 2. 限价单生命周期

### 2.1 状态流转

```mermaid
stateDiagram-v2
    [*] --> Pending: 用户提交
    Pending --> Matched: 赔率达到目标
    Pending --> Cancelled: 用户取消
    Pending --> Expired: 比赛结束/超时
    Matched --> Settled: 比赛结算
    Matched --> Liquidated: 风控清算
    Cancelled --> [*]
    Expired --> [*]
    Settled --> [*]
    Liquidated --> [*]
```

### 2.2 状态定义

| 状态 | 说明 | 资金操作 |
|------|------|----------|
| `pending` | 挂单中，等待成交 | 冻结保证金 |
| `matched` | 已成交，等待比赛结束 | 保证金转为下注金 |
| `cancelled` | 用户主动取消 | 退还冻结金额 |
| `expired` | 比赛结束未成交 | 退还冻结金额 |
| `settled` | 比赛结束，已结算 | 根据结果处理 |
| `liquidated` | 触发清算线 | 损失保证金 |

---

## 3. 数据结构

### 3.1 订单扩展字段

```rust
// apps/backend/src/models/order.rs
pub struct Order {
    // ... 现有字段 ...
    
    pub order_type: OrderType,        // market / limit
    pub limit_odds: Option<String>,   // 目标赔率
    pub limit_status: Option<LimitStatus>, // 限价单状态
    pub expires_at: Option<DateTime<Utc>>, // 过期时间
    pub matched_at: Option<DateTime<Utc>>, // 成交时间
}

pub enum OrderType {
    Market,
    Limit,
}

pub enum LimitStatus {
    Pending,    // 挂单中
    Matched,    // 已成交
    Cancelled,  // 已取消
    Expired,    // 已过期
}
```

### 3.2 前端类型定义

```typescript
interface LimitOrder {
  id: number;
  marketId: number;
  option: 1 | 2;            // 1=主队, 2=客队
  amount: number;           // 下注金额
  targetOdds: number;       // 目标赔率
  currentOdds: number;      // 当前市场赔率
  status: 'pending' | 'matched' | 'cancelled' | 'expired';
  createdAt: string;
  expiresAt: string;
}
```

---

## 4. API 接口

### 4.1 创建限价单

```http
POST /api/v1/orders/address
Content-Type: application/json

{
  "walletAddress": "0x...",
  "marketId": 123,
  "amount": 100,
  "option": 1,
  "orderType": "limit",
  "limitOdds": 2.50,
  "signature": "0x..."
}
```

**响应**：
```json
{
  "success": true,
  "data": {
    "orderId": 456,
    "orderType": "limit",
    "limitOdds": 2.50,
    "status": "pending",
    "expiresAt": "2026-01-09T12:00:00Z"
  }
}
```

### 4.2 获取用户限价单

```http
GET /api/v1/users/{address}/limit-orders?status=pending
```

**响应**：
```json
{
  "success": true,
  "data": [
    {
      "id": 456,
      "marketId": 123,
      "marketTitle": "Lakers vs Warriors",
      "option": 1,
      "optionName": "Lakers",
      "amount": 100,
      "targetOdds": 2.50,
      "currentOdds": 2.35,
      "status": "pending",
      "createdAt": "2026-01-09T08:00:00Z",
      "expiresAt": "2026-01-09T12:00:00Z"
    }
  ]
}
```

### 4.3 取消限价单

```http
DELETE /api/v1/orders/{orderId}
Authorization: Bearer <token>
```

**响应**：
```json
{
  "success": true,
  "message": "限价单已取消",
  "refundAmount": 100
}
```

---

## 5. 前端交互需求

### 5.1 限价单创建

| 需求 | 优先级 | 说明 |
|------|--------|------|
| 目标赔率输入 | P0 | 已实现，`limitOdds` 字段 |
| 赔率比较提示 | P0 | 显示"当前 2.35，目标 2.50" |
| 保证金预估 | P1 | 显示将冻结的金额 |
| 有效期设置 | P2 | 可选择过期时间 |

### 5.2 限价单管理面板

```vue
<template>
  <div class="limit-orders-panel">
    <h3>📋 我的挂单</h3>
    
    <div v-for="order in pendingLimitOrders" :key="order.id" class="limit-order-card">
      <div class="order-info">
        <span class="order-team">{{ order.optionName }}</span>
        <span class="order-target">目标 {{ order.targetOdds }}</span>
        <span class="order-current">当前 {{ order.currentOdds }}</span>
      </div>
      
      <div class="order-amount">
        {{ order.amount }} KMARK
      </div>
      
      <div class="order-progress">
        <!-- 距离目标赔率的进度条 -->
        <div class="progress-bar" :style="{ width: progressPercent + '%' }"></div>
      </div>
      
      <button class="btn-cancel" @click="cancelOrder(order.id)">
        取消
      </button>
    </div>
    
    <div v-if="pendingLimitOrders.length === 0" class="empty-state">
      暂无挂单
    </div>
  </div>
</template>
```

### 5.3 UI 位置建议

| 方案 | 位置 | 优点 | 缺点 |
|------|------|------|------|
| A | 下注面板下方 | 用户容易发现 | 页面变长 |
| B | 独立 Tab | 信息集中 | 需要切换 |
| C | 侧边浮窗 | 不占主区 | 移动端不友好 |

**推荐方案 A**：在"我的预测"区域上方添加"我的挂单"模块。

---

## 6. 后端服务需求

### 6.1 限价单撮合引擎

```rust
/// 检查并撮合限价单
async fn match_limit_orders(market_id: i64, new_odds: (f64, f64)) {
    // 1. 查询该市场所有 pending 限价单
    let pending_orders = get_pending_limit_orders(market_id).await;
    
    for order in pending_orders {
        let target = order.limit_odds.parse::<f64>().unwrap();
        let current = if order.option == 1 { new_odds.0 } else { new_odds.1 };
        
        // 2. 判断是否达到目标赔率
        // 对于看涨方(赔率下降更有利): current <= target 时成交
        // 对于看跌方(赔率上升更有利): current >= target 时成交
        let should_match = current >= target;
        
        if should_match {
            // 3. 执行成交
            order.status = OrderStatus::Placed;
            order.limit_status = LimitStatus::Matched;
            order.matched_at = Some(Utc::now());
            order.odds = current.to_string();  // 实际成交赔率
            
            // 4. 通知用户
            send_notification(order.user_id, "限价单已成交");
        }
    }
}
```

### 6.2 过期清理任务

```rust
/// 定时任务：清理过期限价单
#[tokio::main]
async fn cleanup_expired_orders() {
    loop {
        // 每分钟执行
        tokio::time::sleep(Duration::from_secs(60)).await;
        
        // 查找已过期的限价单
        let expired = sqlx::query_as!(
            Order,
            r#"
            SELECT * FROM orders 
            WHERE order_type = 'limit' 
            AND limit_status = 'pending'
            AND (expires_at < NOW() OR market_status = 'finished')
            "#
        ).fetch_all(&pool).await?;
        
        for order in expired {
            // 更新状态
            order.limit_status = LimitStatus::Expired;
            
            // 退还冻结金额
            refund_frozen_amount(order.user_id, order.amount).await;
        }
    }
}
```

### 6.3 资金冻结机制

```sql
-- 用户余额表
ALTER TABLE user_balances ADD COLUMN frozen_amount DECIMAL(20,8) DEFAULT 0;

-- 限价单创建时
UPDATE user_balances 
SET available = available - amount,
    frozen = frozen + amount
WHERE user_id = ?;

-- 限价单成交/取消/过期时
UPDATE user_balances 
SET frozen = frozen - amount,
    available = available + amount  -- 取消/过期时
    -- 或 不加 available（成交时转为下注）
WHERE user_id = ?;
```

---

## 7. 通知机制

### 7.1 通知类型

| 事件 | 通知方式 | 内容 |
|------|----------|------|
| 限价单成交 | App 推送 + 站内信 | "您的限价单已成交，赔率 2.50" |
| 限价单即将过期 | 站内信 | "限价单将在1小时后过期" |
| 限价单取消 | 站内信 | "限价单已取消，已退还 100 KMARK" |
| 接近目标赔率 | App 推送 | "当前赔率 2.48，距离目标 2.50 仅差 0.02" |

### 7.2 WebSocket 实时通知

```typescript
// 前端订阅
wsClient.subscribe('limit-order-update', (data) => {
  if (data.type === 'matched') {
    ElMessage.success(`🎉 限价单已成交！赔率 ${data.matchedOdds}`);
    refreshOrders();
  }
});
```

---

## 8. 风险控制

### 8.1 限价单限制

| 限制项 | 规则 | 原因 |
|--------|------|------|
| 单笔金额上限 | 10,000 KMARK | 控制单笔风险 |
| 同时挂单数量 | 最多10笔 | 防止资金过度冻结 |
| 目标赔率范围 | 当前赔率 ±50% | 避免极端无效挂单 |
| 有效期上限 | 24小时 | 减少资金占用 |

### 8.2 市场操纵防范

- 检测同一用户大量相似限价单
- 检测多用户协同挂单行为
- 异常订单人工审核

---

## 9. 待实现功能清单

| 功能 | 状态 | 说明 |
|------|------|------|
| 限价单创建 | ✅ 已实现 | `orderType: 'limit'` |
| 目标赔率输入 | ✅ 已实现 | `limitOdds` 字段 |
| 限价单列表 API | ❌ 未实现 | 需新增接口 |
| 限价单取消 API | ❌ 未实现 | 需新增接口 |
| 撮合引擎 | ✅ 已实现 | `match_limit_orders_for_market` |
| 过期清理任务 | ❌ 未实现 | 定时任务 |
| 资金冻结逻辑 | ❌ 未实现 | 余额表改造 |
| 前端管理面板 | ❌ 未实现 | UI 组件 |
| 通知系统 | ❌ 未实现 | 推送服务 |

---

## 附录 A: 数据库迁移

```sql
-- 限价单相关字段
ALTER TABLE orders ADD COLUMN order_type VARCHAR(20) DEFAULT 'market';
ALTER TABLE orders ADD COLUMN limit_odds DECIMAL(10,4);
ALTER TABLE orders ADD COLUMN limit_status VARCHAR(20);
ALTER TABLE orders ADD COLUMN expires_at TIMESTAMP;
ALTER TABLE orders ADD COLUMN matched_at TIMESTAMP;

-- 索引
CREATE INDEX idx_orders_limit_pending ON orders(market_id, limit_status) 
WHERE order_type = 'limit' AND limit_status = 'pending';
```

---

*文档结束*
