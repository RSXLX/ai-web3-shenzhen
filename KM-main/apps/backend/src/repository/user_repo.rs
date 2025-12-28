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
            RETURNING id, address, username, email, password_hash, salt, status, version, created_at, updated_at, twitter_username, social_connections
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
            SELECT id, address, username, email, password_hash, salt, status, version, created_at, updated_at, twitter_username, social_connections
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
            RETURNING id, address, username, email, password_hash, salt, status, version, created_at, updated_at, twitter_username, social_connections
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
            RETURNING id, address, username, email, password_hash, salt, status, version, created_at, updated_at, twitter_username, social_connections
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
            RETURNING id, address, username, email, password_hash, salt, status, version, created_at, updated_at, twitter_username, social_connections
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

#[cfg(test)]
mod tests {
    use super::normalize_address;

    #[test]
    fn test_normalize_address_lowercase() {
        assert_eq!(normalize_address(" 0xAbCdEf "), "0xabcdef");
        assert_eq!(normalize_address("0X53C1844Af058fE3B3195e49fEC8f97E0a4F87772"), "0x53c1844af058fe3b3195e49fec8f97e0a4f87772");
    }
}