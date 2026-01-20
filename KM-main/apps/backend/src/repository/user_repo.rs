use anyhow::Result;
use sqlx::PgPool;

use crate::models::user::User;
use crate::utils::errors::{DataAccessError, translate_sqlx_error};

pub struct UserRepository { db_pool: PgPool }

impl UserRepository {
    pub fn new(db_pool: PgPool) -> Self { Self { db_pool } }

    pub async fn create(&self, req: CreateUserRequest) -> Result<User, DataAccessError> {
        if req.address.trim().is_empty() { return Err(DataAccessError::InvalidArgument("address".into())); }
        let rec = sqlx::query_as::<_, User>(
            r#"
            INSERT INTO users (address, username, email, password_hash, salt, status, twitter_username, social_connections)
            VALUES ($1, $2, $3, $4, $5, COALESCE($6, 'active'), $7, $8)
            RETURNING id, address, username, email, password_hash, salt, status, version, created_at, updated_at, twitter_username, social_connections, avatar_url
            "#
        )
        .bind(normalize_address(&req.address))
        .bind(req.username)
        .bind(req.email)
        .bind(req.password_hash)
        .bind(req.salt)
        .bind(req.status)
        .bind(req.twitter_username)
        .bind(&req.social_connections)
        .fetch_one(&self.db_pool)
        .await
        .map_err(translate_sqlx_error)?;
        Ok(rec)
    }

    pub async fn find_by_address(&self, address: &str) -> Result<Option<User>, DataAccessError> {
        if address.trim().is_empty() { return Err(DataAccessError::InvalidArgument("address".into())); }
        let rec = sqlx::query_as::<_, User>(
            r#"
            SELECT id, address, username, email, password_hash, salt, status, version, created_at, updated_at, twitter_username, social_connections, kmark_balance, avatar_url
            FROM users WHERE address = $1
            "#
        )
        .bind(address)
        .fetch_optional(&self.db_pool)
        .await
        .map_err(translate_sqlx_error)?;
        Ok(rec)
    }

    pub async fn update_email_with_version(&self, id: i64, expected_version: i32, new_email: &str) -> Result<User, DataAccessError> {
        if id <= 0 { return Err(DataAccessError::InvalidArgument("id".into())); }
        let rec = sqlx::query_as::<_, User>(
            r#"
            UPDATE users SET email = $1, version = version + 1
            WHERE id = $2 AND version = $3
            RETURNING id, address, username, email, password_hash, salt, status, version, created_at, updated_at, twitter_username, social_connections, avatar_url
            "#
        )
        .bind(new_email)
        .bind(id)
        .bind(expected_version)
        .fetch_optional(&self.db_pool)
        .await
        .map_err(translate_sqlx_error)?
        .ok_or(DataAccessError::ConcurrencyConflict("users".into()))?;
        Ok(rec)
    }

    pub async fn update_profile_with_version_by_address(
        &self,
        address: &str,
        expected_version: i32,
        new_username: Option<String>,
        new_email: Option<String>,
        twitter_username: Option<String>,
    ) -> Result<User, DataAccessError> {
        if address.trim().is_empty() { return Err(DataAccessError::InvalidArgument("address".into())); }
        let rec = sqlx::query_as::<_, User>(
            r#"
            UPDATE users SET
                username = COALESCE($1, username),
                email = COALESCE($2, email),
                twitter_username = COALESCE($3, twitter_username),
                version = version + 1
            WHERE address = $4 AND version = $5
            RETURNING id, address, username, email, password_hash, salt, status, version, created_at, updated_at, twitter_username, social_connections, avatar_url
            "#
        )
        .bind(new_username)
        .bind(new_email)
        .bind(twitter_username)
        .bind(address)
        .bind(expected_version)
        .fetch_optional(&self.db_pool)
        .await
        .map_err(translate_sqlx_error)?
        .ok_or(DataAccessError::ConcurrencyConflict("users".into()))?;
        Ok(rec)
    }

    pub async fn delete_by_id(&self, id: i64) -> Result<(), DataAccessError> {
        if id <= 0 { return Err(DataAccessError::InvalidArgument("id".into())); }
        // Orders have ON DELETE CASCADE; delete user will cascade
        let rows_affected = sqlx::query("DELETE FROM users WHERE id = $1")
            .bind(id)
            .execute(&self.db_pool)
            .await
            .map_err(translate_sqlx_error)?
            .rows_affected();
        if rows_affected == 0 { return Err(DataAccessError::Database("user not found".into())); }
        Ok(())
    }
    pub async fn update_avatar(&self, address: &str, avatar_url: &str) -> Result<User, DataAccessError> {
        let rec = sqlx::query_as::<_, User>(
            r#"
            UPDATE users SET avatar_url = $1, version = version + 1
            WHERE LOWER(address) = LOWER($2)
            RETURNING id, address, username, email, password_hash, salt, status, version, created_at, updated_at, twitter_username, social_connections, kmark_balance, avatar_url
            "#
        )
        .bind(avatar_url)
        .bind(address)
        .fetch_optional(&self.db_pool)
        .await
        .map_err(translate_sqlx_error)?
        .ok_or(DataAccessError::Database("user not found".into()))?;
        Ok(rec)
    }
}

#[derive(Debug, Clone)]
pub struct CreateUserRequest {
    pub address: String,
    pub username: Option<String>,
    pub email: Option<String>,
    pub password_hash: Option<String>,
    pub salt: Option<String>,
    pub status: Option<String>,
    pub twitter_username: Option<String>,
    pub social_connections: Option<serde_json::Value>,
}

impl UserRepository {
    pub async fn get_or_create_by_address(&self, address: &str) -> Result<User, DataAccessError> {
        if address.trim().is_empty() { return Err(DataAccessError::InvalidArgument("address".into())); }
        let addr = normalize_address(address);
        let rec = sqlx::query_as::<_, User>(
            r#"
            INSERT INTO users (address, status)
            VALUES ($1, 'active')
            ON CONFLICT (address) DO UPDATE SET updated_at = NOW()
            RETURNING id, address, username, email, password_hash, salt, status, version, created_at, updated_at, twitter_username, social_connections, avatar_url
            "#
        )
        .bind(addr)
        .fetch_one(&self.db_pool)
        .await
        .map_err(translate_sqlx_error)?;
        Ok(rec)
    }
}

fn normalize_address(addr: &str) -> String { addr.trim().to_ascii_lowercase() }

// ============================================
// 本地KMARK余额操作函数
// ============================================

/// 默认测试余额：100,000 KMARK (Wei单位)
pub const DEFAULT_KMARK_BALANCE: &str = "100000000000000000000000";

/// 获取用户KMARK余额
pub async fn get_kmark_balance(pool: &PgPool, address: &str) -> Result<String> {
    let addr = normalize_address(address);
    let row: Option<(Option<String>,)> = sqlx::query_as(
        "SELECT kmark_balance::TEXT FROM users WHERE LOWER(address) = LOWER($1)"
    )
    .bind(&addr)
    .fetch_optional(pool)
    .await?;
    
    match row {
        Some((Some(balance),)) => Ok(balance),
        Some((None,)) => Ok(DEFAULT_KMARK_BALANCE.to_string()),
        None => Ok(DEFAULT_KMARK_BALANCE.to_string()),
    }
}

/// 扣减用户KMARK余额（原子操作）
/// 返回扣减后的余额
pub async fn deduct_kmark_balance(pool: &PgPool, address: &str, amount: &str) -> Result<String> {
    let addr = normalize_address(address);
    
    // 使用 CTE 确保原子性并检查余额充足
    let row: Option<(String,)> = sqlx::query_as(
        r#"
        WITH updated AS (
            UPDATE users 
            SET kmark_balance = COALESCE(kmark_balance, $3::NUMERIC) - $2::NUMERIC,
                updated_at = NOW()
            WHERE LOWER(address) = LOWER($1) 
              AND COALESCE(kmark_balance, $3::NUMERIC) >= $2::NUMERIC
            RETURNING kmark_balance::TEXT
        )
        SELECT * FROM updated
        "#
    )
    .bind(&addr)
    .bind(amount)
    .bind(DEFAULT_KMARK_BALANCE)
    .fetch_optional(pool)
    .await?;
    
    row.map(|(b,)| b).ok_or_else(|| anyhow::anyhow!("Insufficient balance or user not found"))
}

/// 增加用户KMARK余额（结算时使用）
pub async fn add_kmark_balance(pool: &PgPool, address: &str, amount: &str) -> Result<String> {
    let addr = normalize_address(address);
    
    let row: (String,) = sqlx::query_as(
        r#"
        UPDATE users 
        SET kmark_balance = COALESCE(kmark_balance, 0) + $2::NUMERIC,
            updated_at = NOW()
        WHERE LOWER(address) = LOWER($1)
        RETURNING kmark_balance::TEXT
        "#
    )
    .bind(&addr)
    .bind(amount)
    .fetch_one(pool)
    .await?;
    
    Ok(row.0)
}

/// 重置用户KMARK余额（测试用）
pub async fn reset_kmark_balance(pool: &PgPool, address: &str, amount: Option<&str>) -> Result<String> {
    let addr = normalize_address(address);
    let new_balance = amount.unwrap_or(DEFAULT_KMARK_BALANCE);
    
    let row: (String,) = sqlx::query_as(
        r#"
        UPDATE users 
        SET kmark_balance = $2::NUMERIC,
            updated_at = NOW()
        WHERE LOWER(address) = LOWER($1)
        RETURNING kmark_balance::TEXT
        "#
    )
    .bind(&addr)
    .bind(new_balance)
    .fetch_one(pool)
    .await?;
    
    Ok(row.0)
}

/// 检查余额是否充足
pub async fn check_balance_sufficient(pool: &PgPool, address: &str, required_amount: &str) -> Result<bool> {
    let balance = get_kmark_balance(pool, address).await?;
    
    // 使用字符串比较（需要补齐长度）或转换为 BigInt
    // 简化处理：直接用数据库比较
    let row: Option<(bool,)> = sqlx::query_as(
        r#"
        SELECT COALESCE(kmark_balance, $3::NUMERIC) >= $2::NUMERIC as sufficient
        FROM users 
        WHERE LOWER(address) = LOWER($1)
        "#
    )
    .bind(address)
    .bind(required_amount)
    .bind(DEFAULT_KMARK_BALANCE)
    .fetch_optional(pool)
    .await?;
    
    Ok(row.map(|(s,)| s).unwrap_or(true)) // 新用户默认有余额
}

#[cfg(test)]
mod tests {
    use super::normalize_address;

    #[test]
    fn test_normalize_address_lowercase() {
        assert_eq!(normalize_address(" 0xAbCdEf "), "0xabcdef");
        assert_eq!(normalize_address("0X53C1844Af058fE3B3195e49fEC8f97E0a4F87772"), "0x53c1844af058fe3b3195e49fec8f97e0a4f87772");
    }
}