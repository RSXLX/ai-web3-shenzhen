use anyhow::Result;
use sqlx::{PgPool, Row};

use crate::models::market::{Market, MarketStats, MarketStatus};
use crate::models::dto::FrontendMarket;
use crate::utils::errors::{DataAccessError, translate_sqlx_error};

pub struct MarketRepository {
    db_pool: PgPool,
}

impl MarketRepository {
    pub fn new(db_pool: PgPool) -> Self { Self { db_pool } }

    pub async fn get_active_markets(&self, limit: i64, offset: i64) -> Result<Vec<Market>, DataAccessError> {
        if limit <= 0 || offset < 0 { return Err(DataAccessError::InvalidArgument("limit/offset".into())); }
        let rows = sqlx::query(
            r#"
            SELECT id, market_id, title, description, option_a, option_b,
                   api_match_id, start_time, end_time, status::TEXT AS status_text, winning_option, version,
                   created_at, updated_at,
                   home_name, away_name, home_code, away_code,
                   home_score, away_score, odds_home_bps, odds_away_bps,
                   live_odds_home_bps, live_odds_away_bps, sim_started_at, sim_ends_at
            FROM markets
            ORDER BY created_at DESC
            LIMIT $1 OFFSET $2
            "#
        )
        .bind(limit)
        .bind(offset)
        .fetch_all(&self.db_pool)
        .await
        .map_err(translate_sqlx_error)?;

        let items: Vec<Market> = rows.into_iter().map(|row| {
            let status_raw: String = row.try_get("status_text").unwrap_or_else(|_| "pending".into());
            let status = match status_raw.as_str() { "active" => MarketStatus::Active, "settled" => MarketStatus::Settled, "cancelled" => MarketStatus::Cancelled, _ => MarketStatus::Pending };
            Market {
                id: row.try_get("id").unwrap_or_default(),
                market_id: row.try_get("market_id").unwrap_or_default(),
                title: row.try_get("title").unwrap_or_default(),
                description: row.try_get("description").ok(),
                option_a: row.try_get("option_a").unwrap_or_default(),
                option_b: row.try_get("option_b").unwrap_or_default(),
                api_match_id: row.try_get("api_match_id").ok(),
                start_time: row.try_get("start_time").unwrap(),
                end_time: row.try_get("end_time").unwrap(),
                status,
                winning_option: row.try_get("winning_option").ok(),
                version: row.try_get("version").unwrap_or_default(),
                created_at: row.try_get("created_at").unwrap(),
                updated_at: row.try_get("updated_at").unwrap(),
                home_name: row.try_get("home_name").ok(),
                away_name: row.try_get("away_name").ok(),
                home_code: row.try_get("home_code").ok(),
                away_code: row.try_get("away_code").ok(),
                home_score: row.try_get("home_score").ok(),
                away_score: row.try_get("away_score").ok(),
                odds_home_bps: row.try_get("odds_home_bps").ok(),
                odds_away_bps: row.try_get("odds_away_bps").ok(),
                live_odds_home_bps: row.try_get("live_odds_home_bps").ok(),
                live_odds_away_bps: row.try_get("live_odds_away_bps").ok(),
                sim_started_at: row.try_get("sim_started_at").ok(),
                sim_ends_at: row.try_get("sim_ends_at").ok(),
            }
        }).collect();

        Ok(items)
    }

    pub async fn find_by_market_id(&self, market_id: i64) -> Result<Option<Market>, DataAccessError> {
        if market_id <= 0 { return Err(DataAccessError::InvalidArgument("market_id".into())); }
        let row = sqlx::query(
            r#"
            SELECT id, market_id, title, description, option_a, option_b,
                   api_match_id, start_time, end_time, status::TEXT AS status_text, winning_option, version,
                   created_at, updated_at,
                   home_name, away_name, home_code, away_code,
                   home_score, away_score, odds_home_bps, odds_away_bps,
                   live_odds_home_bps, live_odds_away_bps, sim_started_at, sim_ends_at
            FROM markets
            WHERE market_id = $1
            "#
        )
        .bind(market_id)
        .fetch_optional(&self.db_pool)
        .await
        .map_err(translate_sqlx_error)?;
        let out = row.map(|row| {
            let status_raw: String = row.try_get("status_text").unwrap_or_else(|_| "pending".into());
            let status = match status_raw.as_str() { "active" => MarketStatus::Active, "settled" => MarketStatus::Settled, "cancelled" => MarketStatus::Cancelled, _ => MarketStatus::Pending };
            Market {
                id: row.try_get("id").unwrap_or_default(),
                market_id: row.try_get("market_id").unwrap_or_default(),
                title: row.try_get("title").unwrap_or_default(),
                description: row.try_get("description").ok(),
                option_a: row.try_get("option_a").unwrap_or_default(),
                option_b: row.try_get("option_b").unwrap_or_default(),
                api_match_id: row.try_get("api_match_id").ok(),
                start_time: row.try_get("start_time").unwrap(),
                end_time: row.try_get("end_time").unwrap(),
                status,
                winning_option: row.try_get("winning_option").ok(),
                version: row.try_get("version").unwrap_or_default(),
                created_at: row.try_get("created_at").unwrap(),
                updated_at: row.try_get("updated_at").unwrap(),
                home_name: row.try_get("home_name").ok(),
                away_name: row.try_get("away_name").ok(),
                home_code: row.try_get("home_code").ok(),
                away_code: row.try_get("away_code").ok(),
                home_score: row.try_get("home_score").ok(),
                away_score: row.try_get("away_score").ok(),
                odds_home_bps: row.try_get("odds_home_bps").ok(),
                odds_away_bps: row.try_get("odds_away_bps").ok(),
                live_odds_home_bps: row.try_get("live_odds_home_bps").ok(),
                live_odds_away_bps: row.try_get("live_odds_away_bps").ok(),
                sim_started_at: row.try_get("sim_started_at").ok(),
                sim_ends_at: row.try_get("sim_ends_at").ok(),
            }
        });
        Ok(out)
    }

    pub async fn get_market_stats(&self, market_id: i64) -> Result<MarketStats, DataAccessError> {
        if market_id <= 0 { return Err(DataAccessError::InvalidArgument("market_id".into())); }
        let row = sqlx::query(
            r#"
            SELECT
                COUNT(*) FILTER (WHERE option = 0) as bets_a,
                COUNT(*) FILTER (WHERE option = 1) as bets_b,
                COALESCE(SUM(amount) FILTER (WHERE option = 0), 0)::TEXT as amount_a,
                COALESCE(SUM(amount) FILTER (WHERE option = 1), 0)::TEXT as amount_b,
                COUNT(*) as total_orders
            FROM orders WHERE market_id = $1
            "#
        )
        .bind(market_id)
        .fetch_one(&self.db_pool)
        .await
        .map_err(translate_sqlx_error)?;

        Ok(MarketStats {
            bets_a: row.try_get::<i64, _>("bets_a").unwrap_or(0),
            bets_b: row.try_get::<i64, _>("bets_b").unwrap_or(0),
            amount_a: row.try_get::<String, _>("amount_a").unwrap_or_else(|_| "0".into()),
            amount_b: row.try_get::<String, _>("amount_b").unwrap_or_else(|_| "0".into()),
            total_orders: row.try_get::<i64, _>("total_orders").unwrap_or(0),
        })
    }

    pub async fn create(&self, m: CreateMarketRequest) -> Result<Market, DataAccessError> {
        if m.market_id <= 0 || m.title.trim().is_empty() { return Err(DataAccessError::InvalidArgument("market fields".into())); }
        let rec = sqlx::query(
            r#"
            INSERT INTO markets (market_id, title, description, option_a, option_b, start_time, end_time, status, home_name, away_name, home_code, away_code, league, api_match_id)
            VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending', $8, $9, $10, $11, $12, $13)
            RETURNING id, market_id, title, description, option_a, option_b,
                      api_match_id, start_time, end_time, status::TEXT AS status_text, winning_option, version,
                      created_at, updated_at,
                      home_name, away_name, home_code, away_code,
                      home_score, away_score, odds_home_bps, odds_away_bps,
                      live_odds_home_bps, live_odds_away_bps, sim_started_at, sim_ends_at
            "#
        )
        .bind(m.market_id)
        .bind(m.title)
        .bind(m.description)
        .bind(m.option_a)
        .bind(m.option_b)
        .bind(m.start_time)
        .bind(m.end_time)
        .bind(m.home_name)
        .bind(m.away_name)
        .bind(m.home_code)
        .bind(m.away_code)
        .bind(m.league)
        .bind(m.api_match_id)
        .fetch_one(&self.db_pool)
        .await
        .map_err(translate_sqlx_error)?;

        let status_raw: String = rec.try_get("status_text").unwrap_or_else(|_| "pending".into());
        let status = match status_raw.as_str() { "active" => MarketStatus::Active, "settled" => MarketStatus::Settled, "cancelled" => MarketStatus::Cancelled, _ => MarketStatus::Pending };
        Ok(Market {
            id: rec.try_get("id").unwrap_or_default(),
            market_id: rec.try_get("market_id").unwrap_or_default(),
            title: rec.try_get("title").unwrap_or_default(),
            description: rec.try_get("description").ok(),
            option_a: rec.try_get("option_a").unwrap_or_default(),
            option_b: rec.try_get("option_b").unwrap_or_default(),
            api_match_id: rec.try_get("api_match_id").ok(),
            start_time: rec.try_get("start_time").unwrap(),
            end_time: rec.try_get("end_time").unwrap(),
            status,
            winning_option: rec.try_get("winning_option").ok(),
            version: rec.try_get("version").unwrap_or_default(),
            created_at: rec.try_get("created_at").unwrap(),
            updated_at: rec.try_get("updated_at").unwrap(),
            home_name: rec.try_get("home_name").ok(),
            away_name: rec.try_get("away_name").ok(),
            home_code: rec.try_get("home_code").ok(),
            away_code: rec.try_get("away_code").ok(),
            home_score: rec.try_get("home_score").ok(),
            away_score: rec.try_get("away_score").ok(),
            odds_home_bps: rec.try_get("odds_home_bps").ok(),
            odds_away_bps: rec.try_get("odds_away_bps").ok(),
            live_odds_home_bps: rec.try_get("live_odds_home_bps").ok(),
            live_odds_away_bps: rec.try_get("live_odds_away_bps").ok(),
            sim_started_at: rec.try_get("sim_started_at").ok(),
            sim_ends_at: rec.try_get("sim_ends_at").ok(),
        })
    }

    pub async fn update_status_with_version(&self, id: i64, expected_version: i32, new_status: MarketStatus, end_time: Option<chrono::DateTime<chrono::Utc>>, game_status_text: Option<String>, period: Option<i32>, clock_seconds: Option<i32>, home_tricode: Option<String>, away_tricode: Option<String>, is_neutral: Option<bool>, leaders: Option<serde_json::Value>, periods: Option<serde_json::Value>) -> Result<Market, DataAccessError> {
        if id <= 0 { return Err(DataAccessError::InvalidArgument("id".into())); }
        let status_str = match new_status { MarketStatus::Active => "active", MarketStatus::Settled => "settled", MarketStatus::Cancelled => "cancelled", _ => "pending" };
        let rec = sqlx::query(
            r#"
            UPDATE markets
            SET status = $1,
                version = version + 1,
                end_time = COALESCE($4, end_time),
                game_status_text = COALESCE($5, game_status_text),
                period = COALESCE($6, period),
                clock_seconds = COALESCE($7, clock_seconds),
                home_tricode = COALESCE($8, home_tricode),
                away_tricode = COALESCE($9, away_tricode),
                is_neutral = COALESCE($10, is_neutral),
                leaders = COALESCE($11, leaders),
                periods = COALESCE($12, periods)
            WHERE id = $2 AND version = $3
            RETURNING id, market_id, title, description, option_a, option_b,
                      api_match_id, start_time, end_time, status::TEXT AS status_text, winning_option, version,
                      created_at, updated_at,
                      home_name, away_name, home_code, away_code,
                      home_score, away_score, odds_home_bps, odds_away_bps,
                      live_odds_home_bps, live_odds_away_bps, sim_started_at, sim_ends_at
            "#
        )
        .bind(status_str)
        .bind(id)
        .bind(expected_version)
        .bind(end_time)
        .bind(game_status_text)
        .bind(period)
        .bind(clock_seconds)
        .bind(home_tricode)
        .bind(away_tricode)
        .bind(is_neutral)
        .bind(leaders)
        .bind(periods)
        .fetch_optional(&self.db_pool)
        .await
        .map_err(translate_sqlx_error)?
        .ok_or(DataAccessError::ConcurrencyConflict("markets".into()))?;

        let status_raw: String = rec.try_get("status_text").unwrap_or_else(|_| "pending".into());
        let status = match status_raw.as_str() { "active" => MarketStatus::Active, "settled" => MarketStatus::Settled, "cancelled" => MarketStatus::Cancelled, _ => MarketStatus::Pending };
        Ok(Market {
            id: rec.try_get("id").unwrap_or_default(),
            market_id: rec.try_get("market_id").unwrap_or_default(),
            title: rec.try_get("title").unwrap_or_default(),
            description: rec.try_get("description").ok(),
            option_a: rec.try_get("option_a").unwrap_or_default(),
            option_b: rec.try_get("option_b").unwrap_or_default(),
            api_match_id: rec.try_get("api_match_id").ok(),
            start_time: rec.try_get("start_time").unwrap(),
            end_time: rec.try_get("end_time").unwrap(),
            status,
            winning_option: rec.try_get("winning_option").ok(),
            version: rec.try_get("version").unwrap_or_default(),
            created_at: rec.try_get("created_at").unwrap(),
            updated_at: rec.try_get("updated_at").unwrap(),
            home_name: rec.try_get("home_name").ok(),
            away_name: rec.try_get("away_name").ok(),
            home_code: rec.try_get("home_code").ok(),
            away_code: rec.try_get("away_code").ok(),
            home_score: rec.try_get("home_score").ok(),
            away_score: rec.try_get("away_score").ok(),
            odds_home_bps: rec.try_get("odds_home_bps").ok(),
            odds_away_bps: rec.try_get("odds_away_bps").ok(),
            live_odds_home_bps: rec.try_get("live_odds_home_bps").ok(),
            live_odds_away_bps: rec.try_get("live_odds_away_bps").ok(),
            sim_started_at: rec.try_get("sim_started_at").ok(),
            sim_ends_at: rec.try_get("sim_ends_at").ok(),
        })
    }

    pub async fn delete_by_id(&self, id: i64) -> Result<(), DataAccessError> {
        if id <= 0 { return Err(DataAccessError::InvalidArgument("id".into())); }
        let mut tx = self.db_pool.begin().await.map_err(translate_sqlx_error)?;
        // Orders reference markets with ON DELETE CASCADE; delete market in transaction
        let rows_affected = sqlx::query("DELETE FROM markets WHERE id = $1")
            .bind(id)
            .execute(&mut *tx)
            .await
            .map_err(translate_sqlx_error)?
            .rows_affected();
        if rows_affected == 0 { return Err(DataAccessError::Database("market not found".into())); }
        tx.commit().await.map_err(translate_sqlx_error)?;
        Ok(())
    }

    pub async fn list_frontend_markets(&self, page: i64, page_size: i64) -> Result<Vec<FrontendMarket>, DataAccessError> {
        let page = page.max(1);
        let page_size = page_size.min(100).max(1);
        let offset = (page - 1) * page_size;
        let rows = sqlx::query(
            r#"
            SELECT
                id,
                NULL::TEXT AS market_id_seed,
                market_address,
                home_code, away_code, home_name, away_name,
                start_time, close_time, state, result,
                odds_home_bps, odds_away_bps,
                COALESCE(max_exposure, 0)::DOUBLE PRECISION AS max_exposure,
                COALESCE(current_exposure, 0)::DOUBLE PRECISION AS current_exposure,
                COALESCE(total_volume, 0)::DOUBLE PRECISION AS total_volume,
                COALESCE(total_bets, 0) AS total_bets,
                created_at, updated_at, resolved_at
            FROM markets
            WHERE (state = 1 OR state IS NULL) AND (close_time IS NULL OR close_time > NOW())
            ORDER BY created_at DESC
            LIMIT $1 OFFSET $2
            "#
        )
        .bind(page_size)
        .bind(offset)
        .fetch_all(&self.db_pool)
        .await
        .map_err(translate_sqlx_error)?;

        let out: Vec<FrontendMarket> = rows.into_iter().map(|row| FrontendMarket {
            id: row.try_get("id").unwrap_or(0),
            market_id_seed: None,
            market_address: row.try_get::<Option<String>, _>("market_address").ok().flatten(),
            home_code: row.try_get::<Option<i32>, _>("home_code").ok().flatten(),
            away_code: row.try_get::<Option<i32>, _>("away_code").ok().flatten(),
            home_name: row.try_get::<Option<String>, _>("home_name").ok().flatten(),
            away_name: row.try_get::<Option<String>, _>("away_name").ok().flatten(),
            start_time: row.try_get("start_time").unwrap(),
            close_time: row.try_get::<Option<_>, _>("close_time").ok().flatten(),
            state: row.try_get("state").unwrap_or(1),
            result: row.try_get("result").unwrap_or(0),
            odds_home_bps: row.try_get::<Option<i32>, _>("odds_home_bps").ok().flatten(),
            odds_away_bps: row.try_get::<Option<i32>, _>("odds_away_bps").ok().flatten(),
            max_exposure: row.try_get("max_exposure").unwrap_or(0.0),
            current_exposure: row.try_get("current_exposure").unwrap_or(0.0),
            total_volume: row.try_get("total_volume").unwrap_or(0.0),
            total_bets: row.try_get("total_bets").unwrap_or(0),
            created_at: row.try_get("created_at").unwrap(),
            updated_at: row.try_get("updated_at").unwrap(),
            resolved_at: row.try_get::<Option<_>, _>("resolved_at").ok().flatten(),
        }).collect();

        Ok(out)
    }
}

#[derive(Debug, Clone)]
pub struct CreateMarketRequest {
    pub market_id: i64,
    pub title: String,
    pub description: Option<String>,
    pub option_a: String,
    pub option_b: String,
    pub start_time: chrono::DateTime<chrono::Utc>,
    pub end_time: chrono::DateTime<chrono::Utc>,
    pub status: crate::models::market::MarketStatus,
    pub home_name: Option<String>,
    pub away_name: Option<String>,
    pub home_code: Option<i32>,
    pub away_code: Option<i32>,
    pub league: Option<String>,
    pub api_match_id: Option<i64>,
}
