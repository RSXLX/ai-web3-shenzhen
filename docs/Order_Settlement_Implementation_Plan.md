# 订单平仓与结算实现计划

## 目标

实现完整的订单平仓（取消/Cash-Out）和结算功能，涵盖前端UI、后端API、数据库操作的全链路。

---

## 系统架构

```mermaid
flowchart TB
    subgraph Frontend["前端 (Vue.js)"]
        A1[SportDetailView.vue]
        A2[订单列表组件]
        A3[取消/领取按钮]
    end
    
    subgraph Backend["后端 (Rust/Actix)"]
        B1[routes/compat.rs]
        B2[routes/orders.rs]
        B3[repository/order_repo.rs]
        B4[结算服务]
    end
    
    subgraph Database["数据库 (PostgreSQL)"]
        C1[(orders)]
        C2[(users)]
        C3[(payout_claims)]
        C4[(order_audits)]
    end
    
    A3 -->|POST /compat/positions/close| B1
    A3 -->|POST /orders/id/claim| B2
    B1 --> B3
    B2 --> B3
    B3 --> C1
    B3 --> C2
    B3 --> C3
    B3 --> C4
    B4 -->|比赛结束| B3
```

---

## Phase 1: 数据库准备

### 1.1 订单表字段确认

确保 `orders` 表包含以下字段：

```sql
-- 检查并添加缺失字段
ALTER TABLE orders ADD COLUMN IF NOT EXISTS fixture_id BIGINT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS order_type VARCHAR(20) DEFAULT 'market';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS limit_odds NUMERIC(10,4);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS close_price NUMERIC;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS close_pnl NUMERIC;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS closed_at TIMESTAMPTZ;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS leverage SMALLINT DEFAULT 1;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS margin NUMERIC;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS liquidation_price NUMERIC;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS liquidated_at TIMESTAMPTZ;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS liquidation_reason VARCHAR;
```

### 1.2 创建索引优化查询

```sql
-- 加速用户订单查询
CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_market_id ON orders(market_id);
CREATE INDEX IF NOT EXISTS idx_orders_fixture_id ON orders(fixture_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);

-- 加速结算查询
CREATE INDEX IF NOT EXISTS idx_orders_market_status ON orders(market_id, status);
```

### 1.3 迁移文件

**文件**: `apps/backend/migrations/20260112_order_settlement_fields.sql`

```sql
-- 订单平仓结算字段迁移
BEGIN;

-- 添加平仓相关字段
ALTER TABLE orders ADD COLUMN IF NOT EXISTS close_price NUMERIC;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS close_pnl NUMERIC;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS closed_at TIMESTAMPTZ;

-- 添加杠杆相关字段
ALTER TABLE orders ADD COLUMN IF NOT EXISTS leverage SMALLINT DEFAULT 1;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS margin NUMERIC;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS liquidation_price NUMERIC;

-- 添加强平相关字段
ALTER TABLE orders ADD COLUMN IF NOT EXISTS liquidated_at TIMESTAMPTZ;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS liquidation_reason VARCHAR;

COMMIT;
```

---

## Phase 2: 后端实现

### 2.1 Order 模型扩展

**文件**: `apps/backend/src/models/order.rs`

```rust
#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct Order {
    pub id: i64,
    pub order_id: i64,
    pub user_id: i64,
    pub market_id: i64,
    #[sqlx(default)]
    pub fixture_id: Option<i64>,
    pub amount: String,
    pub odds: String,
    pub option: i16,
    pub status: OrderStatus,
    pub version: i32,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub signature: Option<String>,
    pub onchain_status: Option<String>,
    
    // 订单类型
    #[sqlx(default)]
    pub order_type: Option<String>,
    #[sqlx(default)]
    pub limit_odds: Option<String>,
    
    // 平仓结算
    #[sqlx(default)]
    pub close_price: Option<String>,
    #[sqlx(default)]
    pub close_pnl: Option<String>,
    #[sqlx(default)]
    pub closed_at: Option<DateTime<Utc>>,
    
    // 杠杆
    #[sqlx(default)]
    pub leverage: Option<i16>,
    #[sqlx(default)]
    pub margin: Option<String>,
    #[sqlx(default)]
    pub liquidation_price: Option<String>,
    
    // 强平
    #[sqlx(default)]
    pub liquidated_at: Option<DateTime<Utc>>,
    #[sqlx(default)]
    pub liquidation_reason: Option<String>,
}
```

### 2.2 平仓 API (compat.rs)

**文件**: `apps/backend/src/routes/compat.rs`

```rust
/// POST /api/v1/compat/positions/close
pub async fn close_frontend_position(
    state: web::Data<AppState>,
    body: web::Json<CloseFrontendPositionRequest>
) -> Result<HttpResponse> {
    let req = body.into_inner();
    
    // 1. 查询订单及关联信息
    let order_info = sqlx::query(r#"
        SELECT o.id, o.version, o.amount::DOUBLE PRECISION as amount, o.status,
               u.address as owner_address,
               m.status::TEXT as market_status, m.start_time
        FROM orders o
        LEFT JOIN users u ON o.user_id = u.id
        LEFT JOIN markets m ON o.market_id = m.id
        WHERE o.id = $1
    "#)
    .bind(req.position_id)
    .fetch_optional(&state.db_pool)
    .await?;
    
    let row = match order_info {
        Some(r) => r,
        None => return Ok(HttpResponse::NotFound().json(
            ApiResponse::<()>::error("ORDER_NOT_FOUND", "Order not found")
        )),
    };
    
    // 2. 验证订单所有者
    let owner_address: String = row.try_get("owner_address").unwrap_or_default();
    if let Some(req_addr) = &req.wallet_address {
        if !req_addr.eq_ignore_ascii_case(&owner_address) {
            return Ok(HttpResponse::Forbidden().json(
                ApiResponse::<()>::error("FORBIDDEN", "Not order owner")
            ));
        }
    }
    
    // 3. 验证市场状态
    let market_status: String = row.try_get("market_status").unwrap_or_default();
    if market_status.to_lowercase() != "active" {
        return Ok(HttpResponse::BadRequest().json(
            ApiResponse::<()>::error("MARKET_NOT_ACTIVE", "Market is not active")
        ));
    }
    
    // 4. 验证是否赛前
    let start_time: DateTime<Utc> = row.try_get("start_time").unwrap_or(Utc::now());
    if Utc::now() >= start_time {
        return Ok(HttpResponse::BadRequest().json(
            ApiResponse::<()>::error("MARKET_LIVE", "Cannot cancel live orders")
        ));
    }
    
    // 5. 验证订单状态
    let order_status: String = row.try_get("status").unwrap_or_default();
    if order_status != "placed" && order_status != "pending" {
        return Ok(HttpResponse::BadRequest().json(
            ApiResponse::<()>::error("INVALID_STATUS", &format!("Order status is {}", order_status))
        ));
    }
    
    // 6. 执行平仓
    let amount: f64 = row.try_get("amount").unwrap_or(0.0);
    let version: i32 = row.try_get("version").unwrap_or(0);
    
    let repo = OrderRepository::new(state.db_pool.clone());
    let result = repo.cancel_with_refund(
        req.position_id,
        version,
        amount,
        &owner_address,
        serde_json::json!({
            "actor": req.wallet_address,
            "reason": "user_cancel",
            "refund_amount": amount
        })
    ).await?;
    
    Ok(HttpResponse::Ok().json(ApiResponse::success(result)))
}
```

### 2.3 订单仓库平仓方法

**文件**: `apps/backend/src/repository/order_repo.rs`

```rust
/// 取消订单并退款
pub async fn cancel_with_refund(
    &self,
    id: i64,
    expected_version: i32,
    refund_amount: f64,
    user_address: &str,
    audit_detail: serde_json::Value
) -> Result<Order, DataAccessError> {
    let mut tx = self.db_pool.begin().await.map_err(translate_sqlx_error)?;
    
    // 1. 更新订单状态
    let order = sqlx::query_as::<_, Order>(r#"
        UPDATE orders
        SET status = 'cancelled', 
            version = version + 1,
            close_price = amount,
            close_pnl = 0,
            closed_at = NOW()
        WHERE id = $1 AND version = $2
        RETURNING id, order_id, user_id, market_id, fixture_id,
                  amount::TEXT as amount, odds::TEXT as odds,
                  option, status, version, created_at, updated_at,
                  signature, onchain_status, order_type, limit_odds::TEXT as limit_odds,
                  close_price::TEXT as close_price, close_pnl::TEXT as close_pnl, closed_at,
                  leverage, margin::TEXT as margin, liquidation_price::TEXT as liquidation_price,
                  liquidated_at, liquidation_reason
    "#)
    .bind(id)
    .bind(expected_version)
    .fetch_optional(&mut *tx)
    .await
    .map_err(translate_sqlx_error)?
    .ok_or(DataAccessError::ConcurrencyConflict("orders".into()))?;
    
    // 2. 退还余额
    sqlx::query(r#"
        UPDATE users 
        SET kmark_balance = COALESCE(kmark_balance, 0) + $2::NUMERIC,
            updated_at = NOW()
        WHERE LOWER(address) = LOWER($1)
    "#)
    .bind(user_address)
    .bind(refund_amount)
    .execute(&mut *tx)
    .await
    .map_err(translate_sqlx_error)?;
    
    // 3. 写入审计日志
    sqlx::query(r#"
        INSERT INTO order_audits (order_id, action, detail) 
        VALUES ($1, 'cancelled', $2::jsonb)
    "#)
    .bind(order.order_id)
    .bind(audit_detail)
    .execute(&mut *tx)
    .await
    .map_err(translate_sqlx_error)?;
    
    tx.commit().await.map_err(translate_sqlx_error)?;
    Ok(order)
}

/// 结算订单
pub async fn settle_order(
    &self,
    id: i64,
    winning_option: i16,
    audit_detail: serde_json::Value
) -> Result<Order, DataAccessError> {
    let mut tx = self.db_pool.begin().await.map_err(translate_sqlx_error)?;
    
    // 1. 获取订单信息
    let order_row = sqlx::query(r#"
        SELECT id, order_id, amount::DOUBLE PRECISION as amount, 
               odds::DOUBLE PRECISION as odds, option, user_id
        FROM orders WHERE id = $1 AND status = 'placed'
    "#)
    .bind(id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(translate_sqlx_error)?
    .ok_or(DataAccessError::NotFound("order".into()))?;
    
    let amount: f64 = order_row.try_get("amount").unwrap_or(0.0);
    let odds: f64 = order_row.try_get("odds").unwrap_or(1.0);
    let option: i16 = order_row.try_get("option").unwrap_or(0);
    let user_id: i64 = order_row.try_get("user_id").unwrap_or(0);
    
    // 2. 计算盈亏
    let is_draw = winning_option == 2;
    let is_win = option == winning_option;
    
    let (close_price, close_pnl) = if is_draw {
        (amount, 0.0)
    } else if is_win {
        let payout = amount * odds;
        (payout, payout - amount)
    } else {
        (0.0, -amount)
    };
    
    // 3. 更新订单
    let order = sqlx::query_as::<_, Order>(r#"
        UPDATE orders
        SET status = 'settled',
            version = version + 1,
            close_price = $2,
            close_pnl = $3,
            closed_at = NOW()
        WHERE id = $1
        RETURNING id, order_id, user_id, market_id, fixture_id,
                  amount::TEXT as amount, odds::TEXT as odds,
                  option, status, version, created_at, updated_at,
                  signature, onchain_status, order_type, limit_odds::TEXT as limit_odds,
                  close_price::TEXT as close_price, close_pnl::TEXT as close_pnl, closed_at,
                  leverage, margin::TEXT as margin, liquidation_price::TEXT as liquidation_price,
                  liquidated_at, liquidation_reason
    "#)
    .bind(id)
    .bind(close_price)
    .bind(close_pnl)
    .fetch_one(&mut *tx)
    .await
    .map_err(translate_sqlx_error)?;
    
    // 4. 如果胜利，更新余额并创建领取记录
    if is_win {
        sqlx::query(r#"
            UPDATE users SET kmark_balance = COALESCE(kmark_balance, 0) + $2::NUMERIC
            WHERE id = $1
        "#)
        .bind(user_id)
        .bind(close_price)
        .execute(&mut *tx)
        .await
        .map_err(translate_sqlx_error)?;
    }
    
    // 5. 写入审计日志
    sqlx::query(r#"
        INSERT INTO order_audits (order_id, action, detail) 
        VALUES ($1, 'settled', $2::jsonb)
    "#)
    .bind(order.order_id)
    .bind(audit_detail)
    .execute(&mut *tx)
    .await
    .map_err(translate_sqlx_error)?;
    
    tx.commit().await.map_err(translate_sqlx_error)?;
    Ok(order)
}
```

### 2.4 批量结算 API

**文件**: `apps/backend/src/routes/admin_markets.rs`

```rust
/// POST /api/v1/admin/markets/{id}/settle-and-orders
pub async fn settle_market_and_orders(
    req: HttpRequest,
    state: web::Data<AppState>,
    path: web::Path<i64>,
    body: web::Json<SettleMarketRequest>
) -> Result<HttpResponse> {
    let market_id = path.into_inner();
    let payload = body.into_inner();
    
    // 1. 更新市场状态
    sqlx::query(r#"
        UPDATE markets 
        SET status = 'settled', 
            winning_option = $2,
            resolved_at = NOW()
        WHERE id = $1
    "#)
    .bind(market_id)
    .bind(payload.winning_option)
    .execute(&state.db_pool)
    .await?;
    
    // 2. 获取所有待结算订单
    let orders: Vec<(i64,)> = sqlx::query_as(r#"
        SELECT id FROM orders WHERE market_id = $1 AND status = 'placed'
    "#)
    .bind(market_id)
    .fetch_all(&state.db_pool)
    .await?;
    
    // 3. 逐个结算
    let repo = OrderRepository::new(state.db_pool.clone());
    let mut settled_count = 0;
    let mut total_payout = 0.0;
    
    for (order_id,) in orders {
        if let Ok(order) = repo.settle_order(
            order_id,
            payload.winning_option,
            serde_json::json!({"market_id": market_id})
        ).await {
            settled_count += 1;
            if let Some(pnl) = &order.close_pnl {
                if let Ok(v) = pnl.parse::<f64>() {
                    if v > 0.0 { total_payout += v; }
                }
            }
        }
    }
    
    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "market_id": market_id,
        "winning_option": payload.winning_option,
        "orders_settled": settled_count,
        "total_payout": total_payout
    }))))
}
```

---

## Phase 3: 前端实现

### 3.1 订单API封装

**文件**: `apps/web/src/api/orders.ts`

```typescript
/**
 * 取消订单（平仓）
 */
export async function cancelOrder(
  orderId: number,
  walletAddress: string,
  token?: string
): Promise<CancelOrderResponse> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}/compat/positions/close`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      position_id: orderId,
      wallet_address: walletAddress,
    }),
  });

  const result = await response.json();
  
  if (!result.success) {
    throw new Error(result.error?.message || 'Failed to cancel order');
  }

  return result.data;
}

/**
 * 领取订单奖励
 */
export async function claimOrder(
  orderId: number,
  walletAddress: string,
  token?: string
): Promise<ClaimOrderResponse> {
  const response = await fetch(`${API_BASE}/orders/${orderId}/claim`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ wallet_address: walletAddress }),
  });

  const result = await response.json();
  
  if (!result.success) {
    throw new Error(result.error?.message || 'Failed to claim order');
  }

  return result.data;
}
```

### 3.2 订单操作组件

**文件**: `apps/web/src/views/sport/SportDetailView.vue`

```typescript
// 取消订单
async function handleCancelOrder(orderId: number) {
  if (!userStore.walletAddress) {
    ElMessage.warning('请先连接钱包');
    return;
  }

  try {
    ElMessageBox.confirm(
      '确定要取消此订单吗？取消后本金将返还到您的余额。',
      '取消订单',
      { confirmButtonText: '确定', cancelButtonText: '取消', type: 'warning' }
    ).then(async () => {
      const result = await cancelOrder(
        orderId,
        userStore.walletAddress,
        userStore.token || undefined
      );
      
      ElMessage.success(`订单已取消，${result.close_price} KMARK 已返还`);
      
      // 刷新订单列表和余额
      await fetchKmarkBalance();
      await fetchUserOrders(realMarketId.value);
    });
  } catch (error: any) {
    ElMessage.error(error.message || '取消订单失败');
  }
}

// 领取奖励
async function handleClaimOrder(orderId: number) {
  if (!userStore.walletAddress) {
    ElMessage.warning('请先连接钱包');
    return;
  }

  claimingOrderId.value = orderId;

  try {
    const result = await claimOrder(
      orderId,
      userStore.walletAddress,
      userStore.token || undefined
    );

    ElMessage.success(`领取成功！${result.amount} KMARK 已到账`);
    
    // 刷新余额和订单
    await fetchKmarkBalance();
    await fetchUserOrders(realMarketId.value);
  } catch (error: any) {
    ElMessage.error(error.message || '领取失败');
  } finally {
    claimingOrderId.value = null;
  }
}
```

### 3.3 订单列表模板

```vue
<template>
  <div class="order-list">
    <div v-for="order in userOrders" :key="order.id" class="order-card">
      <!-- 状态图标和标签 -->
      <div class="order-header">
        <span class="status-icon">{{ order.statusIcon }}</span>
        <span class="team-name">{{ order.betTeamName }}</span>
        <span class="odds">@ {{ order.odds.toFixed(2) }}</span>
        <span 
          class="status-label"
          :style="{ color: order.statusColor }"
        >
          [{{ order.statusLabel }}]
        </span>
      </div>
      
      <!-- 订单详情 -->
      <div class="order-details">
        <span>下注: {{ order.amount }} KMARK</span>
        <span v-if="order.status === 'placed'">
          | 预期收益: +{{ order.potentialProfit }} KMARK
        </span>
        <span v-if="order.closePnl !== null">
          | {{ order.pnlDisplay }}
        </span>
      </div>
      
      <!-- 操作按钮 -->
      <div class="order-actions">
        <el-button
          v-if="order.actions.canCancel"
          type="warning"
          size="small"
          @click="handleCancelOrder(order.id)"
        >
          取消订单
        </el-button>
        
        <el-button
          v-if="order.actions.canClaim"
          type="success"
          size="small"
          :loading="claimingOrderId === order.id"
          @click="handleClaimOrder(order.id)"
        >
          领取奖励
        </el-button>
      </div>
    </div>
  </div>
</template>
```

---

## Phase 4: 测试验证

### 4.1 测试矩阵

| 测试项 | 测试步骤 | 预期结果 |
|--------|----------|----------|
| 赛前取消 | 创建市场→下单→取消 | 余额返还，状态=cancelled |
| 赛中取消 | 等待比赛开始→取消 | 拒绝，提示MARKET_LIVE |
| 结算-胜利 | 市场结算→检查胜利订单 | close_pnl>0，可领取 |
| 结算-失败 | 市场结算→检查失败订单 | close_pnl<0，无操作 |
| 领取奖励 | 结算后→领取 | 余额增加，claimed=true |

### 4.2 测试命令

```bash
# 创建测试市场
cd apps/nba-service && python create_test_market.py

# 监控后端日志
cargo run --bin kmarket-backend 2>&1 | grep -E "order|settle|cancel"
```

---

## 实现时间表

| 阶段 | 任务 | 预估时间 |
|------|------|----------|
| Phase 1 | 数据库迁移 | 15分钟 |
| Phase 2 | 后端API实现 | 60分钟 |
| Phase 3 | 前端组件实现 | 45分钟 |
| Phase 4 | 测试验证 | 30分钟 |
| **总计** | | **~2.5小时** |

---

## 文件修改清单

### 后端

| 文件 | 操作 |
|------|------|
| `models/order.rs` | 扩展字段 |
| `repository/order_repo.rs` | 添加 cancel_with_refund, settle_order |
| `routes/compat.rs` | 更新 close_frontend_position |
| `routes/orders.rs` | 确保 claim_order 正常 |
| `routes/admin_markets.rs` | 添加 settle_market_and_orders |

### 前端

| 文件 | 操作 |
|------|------|
| `api/orders.ts` | 添加 cancelOrder, claimOrder |
| `views/sport/SportDetailView.vue` | 添加取消/领取处理函数和UI |

### 数据库

| 文件 | 操作 |
|------|------|
| `migrations/20260112_*.sql` | 添加平仓结算字段 |

---

*创建时间: 2026-01-12*
*版本: 1.0*
