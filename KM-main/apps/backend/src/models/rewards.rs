use serde::{Deserialize, Serialize};
use chrono::{DateTime, Utc};
use sqlx::FromRow;

#[derive(Serialize, Deserialize, FromRow, Clone)]
pub struct DailyCheckin {
    pub id: i64,
    pub address: String,
    pub date_utc: chrono::NaiveDate,
    pub status: String,
    pub created_at: DateTime<Utc>,
    pub updated_at: Option<DateTime<Utc>>,
}

#[derive(Serialize, Deserialize, FromRow, Clone)]
pub struct Claim {
    pub id: i64,
    pub checkin_id: Option<i64>,
    pub address: String,
    pub amount_wei: bigdecimal::BigDecimal,
    pub network: String,
    pub status: String,
    pub tx_hash: Option<String>,
    pub error: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: Option<DateTime<Utc>>,
}