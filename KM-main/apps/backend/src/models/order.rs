use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::Type;

#[derive(Debug, Clone, Copy, Serialize, Deserialize, Type)]
#[sqlx(type_name = "order_status", rename_all = "lowercase")]
pub enum OrderStatus {
    Placed,
    Cancelled,
    Settled,
    Liquidated,
}

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct Order {
    pub id: i64,
    pub order_id: i64,
    pub user_id: i64,
    pub market_id: i64,
    #[sqlx(default)]
    pub fixture_id: Option<i64>,  // 业务市场ID，用于链上合约
    pub amount: String, // NUMERIC as String to avoid precision issues
    pub odds: String,
    pub option: i16,
    pub status: OrderStatus,
    pub version: i32,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub signature: Option<String>,
    pub onchain_status: Option<String>,
    
    // 订单类型扩展字段
    #[sqlx(default)]
    pub order_type: Option<String>,      // market/limit
    #[sqlx(default)]
    pub limit_odds: Option<String>,      // 限价单目标赔率
    
    // 平仓结算字段
    #[sqlx(default)]
    pub close_price: Option<String>,     // 结算金额
    #[sqlx(default)]
    pub close_pnl: Option<String>,       // 平仓盈亏
    #[sqlx(default)]
    pub closed_at: Option<DateTime<Utc>>, // 平仓时间
    
    // 杠杆字段
    #[sqlx(default)]
    pub leverage: Option<i16>,           // 杠杆倍数
    #[sqlx(default)]
    pub margin: Option<String>,          // 保证金
    #[sqlx(default)]
    pub liquidation_price: Option<String>, // 爆仓价
    
    // 强平字段
    #[sqlx(default)]
    pub liquidated_at: Option<DateTime<Utc>>, // 强平时间
    #[sqlx(default)]
    pub liquidation_reason: Option<String>,   // 强平原因
    
    // 止盈止损字段
    #[sqlx(default)]
    pub take_profit_odds: Option<String>,     // 止盈目标赔率
    #[sqlx(default)]
    pub stop_loss_odds: Option<String>,       // 止损目标赔率
    #[sqlx(default)]
    pub tp_sl_status: Option<String>,         // none, tp_triggered, sl_triggered
}