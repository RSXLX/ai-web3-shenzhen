use sqlx::{PgPool, Row};
use chrono::{NaiveDate, Utc};
use crate::models::rewards::{DailyCheckin, Claim};

pub async fn get_daily_checkin_by_address_and_date(
    db_pool: &PgPool,
    address: &str,
    date: NaiveDate,
) -> Result<Option<DailyCheckin>, sqlx::Error> {
    let row = sqlx::query_as::<_, DailyCheckin>(
        "SELECT id, address, date_utc, status, created_at, updated_at 
         FROM daily_checkins 
         WHERE address = $1 AND date_utc = $2"
    )
    .bind(address)
    .bind(date)
    .fetch_optional(db_pool)
    .await?;

    Ok(row)
}

pub async fn create_daily_checkin(
    db_pool: &PgPool,
    address: &str,
    date: NaiveDate,
) -> Result<DailyCheckin, sqlx::Error> {
    let row = sqlx::query_as::<_, DailyCheckin>(
        "INSERT INTO daily_checkins (address, date_utc, status) 
         VALUES ($1, $2, 'checked') 
         ON CONFLICT (address, date_utc) DO UPDATE SET status = 'checked' 
         RETURNING id, address, date_utc, status, created_at, updated_at"
    )
    .bind(address)
    .bind(date)
    .fetch_one(db_pool)
    .await?;

    Ok(row)
}

pub async fn get_claim_by_address_and_date(
    db_pool: &PgPool,
    address: &str,
    date: NaiveDate,
) -> Result<Option<Claim>, sqlx::Error> {
    let row = sqlx::query_as::<_, Claim>(
        "SELECT id, checkin_id, address, amount_wei, network, status, tx_hash, error, created_at, updated_at
         FROM claims 
         WHERE address = $1 AND DATE(created_at) = $2 AND status = 'succeeded'"
    )
    .bind(address)
    .bind(date)
    .fetch_optional(db_pool)
    .await?;

    Ok(row)
}

pub async fn create_claim(
    db_pool: &PgPool,
    checkin_id: Option<i64>,
    address: &str,
    amount_wei: &str,
    network: &str,
) -> Result<Claim, sqlx::Error> {
    let row = sqlx::query_as::<_, Claim>(
        "INSERT INTO claims (checkin_id, address, amount_wei, network, status) 
         VALUES ($1, $2, CAST($3 AS NUMERIC), $4, 'pending') 
         RETURNING id, checkin_id, address, amount_wei, network, status, tx_hash, error, created_at, updated_at"
    )
    .bind(checkin_id)
    .bind(address)
    .bind(amount_wei)
    .bind(network)
    .fetch_one(db_pool)
    .await?;

    Ok(row)
}

pub async fn update_claim_status(
    db_pool: &PgPool,
    claim_id: i64,
    status: &str,
    tx_hash: Option<&str>,
    error: Option<&str>,
) -> Result<Claim, sqlx::Error> {
    let query = if tx_hash.is_some() {
        "UPDATE claims SET status = $1, tx_hash = $2, updated_at = NOW() WHERE id = $3 RETURNING id, checkin_id, address, amount_wei, network, status, tx_hash, error, created_at, updated_at"
    } else if error.is_some() {
        "UPDATE claims SET status = $1, error = $2, updated_at = NOW() WHERE id = $3 RETURNING id, checkin_id, address, amount_wei, network, status, tx_hash, error, created_at, updated_at"
    } else {
        "UPDATE claims SET status = $1, updated_at = NOW() WHERE id = $3 RETURNING id, checkin_id, address, amount_wei, network, status, tx_hash, error, created_at, updated_at"
    };

    let row = match (tx_hash, error) {
        (Some(hash), _) => {
            sqlx::query_as::<_, Claim>(query)
                .bind(status)
                .bind(hash)
                .bind(claim_id)
                .fetch_one(db_pool)
                .await?
        },
        (_, Some(err)) => {
            sqlx::query_as::<_, Claim>(query)
                .bind(status)
                .bind(err)
                .bind(claim_id)
                .fetch_one(db_pool)
                .await?
        },
        _ => {
            sqlx::query_as::<_, Claim>(query)
                .bind(status)
                .bind(claim_id)
                .fetch_one(db_pool)
                .await?
        }
    };

    Ok(row)
}

pub async fn get_latest_claim_by_address(
    db_pool: &PgPool,
    address: &str,
) -> Result<Option<Claim>, sqlx::Error> {
    let row = sqlx::query_as::<_, Claim>(
        "SELECT id, checkin_id, address, amount_wei, network, status, tx_hash, error, created_at, updated_at
         FROM claims 
         WHERE address = $1 
         ORDER BY created_at DESC 
         LIMIT 1"
    )
    .bind(address)
    .fetch_optional(db_pool)
    .await?;

    Ok(row)
}

pub async fn get_checkins_by_address(
    db_pool: &PgPool,
    address: &str,
    limit: Option<i64>,
) -> Result<Vec<DailyCheckin>, sqlx::Error> {
    let query = if limit.is_some() {
        "SELECT id, address, date_utc, status, created_at, updated_at
         FROM daily_checkins
         WHERE address = $1
         ORDER BY date_utc DESC
         LIMIT $2"
    } else {
        "SELECT id, address, date_utc, status, created_at, updated_at
         FROM daily_checkins
         WHERE address = $1
         ORDER BY date_utc DESC"
    };

    let mut query_builder = sqlx::query_as::<_, DailyCheckin>(query)
        .bind(address);

    if let Some(lim) = limit {
        query_builder = query_builder.bind(lim);
    }

    let rows = query_builder.fetch_all(db_pool).await?;
    Ok(rows)
}

pub async fn get_any_claim_by_address_and_date(
    db_pool: &PgPool,
    address: &str,
    date: NaiveDate,
) -> Result<Option<Claim>, sqlx::Error> {
    let row = sqlx::query_as::<_, Claim>(
        "SELECT id, checkin_id, address, amount_wei, network, status, tx_hash, error, created_at, updated_at
         FROM claims 
         WHERE address = $1 AND DATE(created_at) = $2 
         ORDER BY created_at DESC 
         LIMIT 1"
    )
    .bind(address)
    .bind(date)
    .fetch_optional(db_pool)
    .await?;

    Ok(row)
}

pub async fn create_claim_unique(
    db_pool: &PgPool,
    checkin_id: Option<i64>,
    address: &str,
    amount_wei: &str,
    network: &str,
) -> Result<Option<Claim>, sqlx::Error> {
    let row = sqlx::query_as::<_, Claim>(
        "INSERT INTO claims (checkin_id, address, amount_wei, network, status, claim_date_utc)
         VALUES ($1, $2, CAST($3 AS NUMERIC), $4, 'pending', (NOW() AT TIME ZONE 'UTC')::DATE)
         ON CONFLICT (address, claim_date_utc) DO NOTHING
         RETURNING id, checkin_id, address, amount_wei, network, status, tx_hash, error, created_at, updated_at"
    )
    .bind(checkin_id)
    .bind(address)
    .bind(amount_wei)
    .bind(network)
    .fetch_optional(db_pool)
    .await?;

    Ok(row)
}