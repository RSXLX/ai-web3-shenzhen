use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct User {
    pub id: i64,
    pub address: String,
    pub username: Option<String>,
    pub email: Option<String>,
    pub password_hash: Option<String>,
    pub salt: Option<String>,
    pub status: String,
    pub version: i32,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub twitter_username: Option<String>,
    pub social_connections: Option<Value>,
    /// 本地KMARK测试余额（Wei单位字符串，避免溢出）
    #[sqlx(default)]
    pub kmark_balance: Option<String>,
    pub avatar_url: Option<String>,
}