use anyhow::Result;
use sqlx::PgPool;
use chrono::{DateTime, Utc};

#[derive(Debug, Clone, sqlx::FromRow)]
pub struct PayoutClaim {
    pub id: i64,
    pub order_id: i64,
    pub user_address: String,
    pub amount_wei: String,
    pub status: String,
    pub tx_hash: Option<String>,
    pub error: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

/// 创建新的 payout claim 请求
pub async fn create_claim(
    pool: &PgPool,
    order_id: i64,
    user_address: &str,
    amount_wei: &str,
) -> Result<PayoutClaim> {
    let claim = sqlx::query_as::<_, PayoutClaim>(
        r#"
        INSERT INTO payout_claims (order_id, user_address, amount_wei, status)
        VALUES ($1, $2, $3, 'pending')
        ON CONFLICT (order_id) DO UPDATE 
        SET updated_at = NOW()
        WHERE payout_claims.status = 'failed'  -- 只允许重试失败的 claim
        RETURNING id, order_id, user_address, amount_wei, status, tx_hash, error, created_at, updated_at
        "#
    )
    .bind(order_id)
    .bind(user_address)
    .bind(amount_wei)
    .fetch_one(pool)
    .await?;
    
    Ok(claim)
}

/// 获取待处理的 claim 请求（限制数量避免过载）
pub async fn get_pending_claims(pool: &PgPool, limit: i64) -> Result<Vec<PayoutClaim>> {
    let claims = sqlx::query_as::<_, PayoutClaim>(
        r#"
        SELECT id, order_id, user_address, amount_wei, status, tx_hash, error, created_at, updated_at
        FROM payout_claims
        WHERE status = 'pending'
        ORDER BY created_at ASC
        LIMIT $1
        "#
    )
    .bind(limit)
    .fetch_all(pool)
    .await?;
    
    Ok(claims)
}

/// 更新 claim 状态
pub async fn update_claim_status(
    pool: &PgPool,
    claim_id: i64,
    status: &str,
    tx_hash: Option<&str>,
    error: Option<&str>,
) -> Result<()> {
    sqlx::query(
        r#"
        UPDATE payout_claims
        SET status = $1, tx_hash = $2, error = $3, updated_at = NOW()
        WHERE id = $4
        "#
    )
    .bind(status)
    .bind(tx_hash)
    .bind(error)
    .bind(claim_id)
    .execute(pool)
    .await?;
    
    Ok(())
}

/// 根据订单 ID 查询 claim 状态
pub async fn get_claim_by_order_id(pool: &PgPool, order_id: i64) -> Result<Option<PayoutClaim>> {
    let claim = sqlx::query_as::<_, PayoutClaim>(
        r#"
        SELECT id, order_id, user_address, amount_wei, status, tx_hash, error, created_at, updated_at
        FROM payout_claims
        WHERE order_id = $1
        ORDER BY created_at DESC
        LIMIT 1
        "#
    )
    .bind(order_id)
    .fetch_optional(pool)
    .await?;
    
    Ok(claim)
}
