//! 赔率Tick Repository - 管理odds_ticks表的CRUD操作
//!
//! 此模块提供赔率数据的持久化和查询功能

use anyhow::Result;
use chrono::{DateTime, Utc};
use sqlx::PgPool;

use crate::models::odds_tick::{OddsTick, OddsTickSource};

/// 插入新的赔率Tick
///
/// 使用 UPSERT 语义：如果 (match_id, ts) 已存在则更新
pub async fn insert(pool: &PgPool, tick: &OddsTick) -> Result<i64> {
    let row = sqlx::query_scalar::<_, i64>(
        r#"
        INSERT INTO public.odds_ticks 
            (match_id, ts, home_odds, away_odds, draw_odds, liquidation, 
             period, clock_seconds, source, sport_code, meta)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        ON CONFLICT (match_id, ts) DO UPDATE SET
            home_odds = EXCLUDED.home_odds,
            away_odds = EXCLUDED.away_odds,
            draw_odds = EXCLUDED.draw_odds,
            liquidation = EXCLUDED.liquidation,
            period = EXCLUDED.period,
            clock_seconds = EXCLUDED.clock_seconds,
            source = EXCLUDED.source,
            meta = COALESCE(EXCLUDED.meta, odds_ticks.meta)
        RETURNING id
        "#,
    )
    .bind(&tick.match_id)
    .bind(tick.ts)
    .bind(tick.home_odds)
    .bind(tick.away_odds)
    .bind(tick.draw_odds)
    .bind(tick.liquidation)
    .bind(tick.period)
    .bind(tick.clock_seconds)
    .bind(tick.source.to_string())
    .bind(&tick.sport_code)
    .bind(&tick.meta)
    .fetch_one(pool)
    .await?;

    Ok(row)
}

/// 批量插入赔率Ticks（用于历史数据导入）
pub async fn batch_insert(pool: &PgPool, ticks: &[OddsTick]) -> Result<usize> {
    if ticks.is_empty() {
        return Ok(0);
    }

    let mut count = 0;
    for tick in ticks {
        if insert(pool, tick).await.is_ok() {
            count += 1;
        }
    }
    Ok(count)
}

/// 获取最新的赔率Tick
pub async fn get_latest(pool: &PgPool, match_id: &str) -> Result<Option<OddsTick>> {
    let row = sqlx::query_as::<_, (i64, String, DateTime<Utc>, f64, f64, Option<f64>, Option<f64>, Option<i32>, Option<i32>, Option<String>, Option<String>, Option<serde_json::Value>)>(
        r#"
        SELECT id, match_id, ts, home_odds, away_odds, draw_odds, liquidation,
               period, clock_seconds, source, sport_code, meta
        FROM public.odds_ticks
        WHERE match_id = $1
        ORDER BY ts DESC
        LIMIT 1
        "#,
    )
    .bind(match_id)
    .fetch_optional(pool)
    .await?;

    Ok(row.map(|r| OddsTick {
        id: Some(r.0),
        match_id: r.1,
        ts: r.2,
        home_odds: r.3,
        away_odds: r.4,
        draw_odds: r.5,
        liquidation: r.6,
        period: r.7,
        clock_seconds: r.8,
        source: OddsTickSource::from(r.9),
        sport_code: r.10,
        meta: r.11,
    }))
}

/// 获取赔率历史序列
///
/// # 参数
/// - `match_id`: 比赛/市场ID
/// - `limit`: 最大返回条数
/// - `from_ts`: 起始时间（可选）
/// - `to_ts`: 结束时间（可选）
pub async fn get_history(
    pool: &PgPool,
    match_id: &str,
    limit: i64,
    from_ts: Option<DateTime<Utc>>,
    to_ts: Option<DateTime<Utc>>,
) -> Result<Vec<OddsTick>> {
    let mut sql = String::from(
        r#"
        SELECT id, match_id, ts, home_odds, away_odds, draw_odds, liquidation,
               period, clock_seconds, source, sport_code, meta
        FROM public.odds_ticks
        WHERE match_id = $1
        "#,
    );

    let mut param_idx = 2;
    if from_ts.is_some() {
        sql.push_str(&format!(" AND ts >= ${}", param_idx));
        param_idx += 1;
    }
    if to_ts.is_some() {
        sql.push_str(&format!(" AND ts <= ${}", param_idx));
        param_idx += 1;
    }
    sql.push_str(" ORDER BY ts ASC LIMIT $");
    sql.push_str(&param_idx.to_string());

    let mut query = sqlx::query_as::<_, (i64, String, DateTime<Utc>, f64, f64, Option<f64>, Option<f64>, Option<i32>, Option<i32>, Option<String>, Option<String>, Option<serde_json::Value>)>(&sql)
        .bind(match_id);

    if let Some(ft) = from_ts {
        query = query.bind(ft);
    }
    if let Some(tt) = to_ts {
        query = query.bind(tt);
    }
    query = query.bind(limit);

    let rows = query.fetch_all(pool).await?;

    Ok(rows
        .into_iter()
        .map(|r| OddsTick {
            id: Some(r.0),
            match_id: r.1,
            ts: r.2,
            home_odds: r.3,
            away_odds: r.4,
            draw_odds: r.5,
            liquidation: r.6,
            period: r.7,
            clock_seconds: r.8,
            source: OddsTickSource::from(r.9),
            sport_code: r.10,
            meta: r.11,
        })
        .collect())
}

/// 获取指定时间范围内的赔率统计
pub async fn get_stats(
    pool: &PgPool,
    match_id: &str,
    from_ts: Option<DateTime<Utc>>,
    to_ts: Option<DateTime<Utc>>,
) -> Result<OddsStats> {
    let mut sql = String::from(
        r#"
        SELECT 
            COUNT(*) as tick_count,
            MIN(home_odds) as min_home,
            MAX(home_odds) as max_home,
            AVG(home_odds) as avg_home,
            MIN(away_odds) as min_away,
            MAX(away_odds) as max_away,
            AVG(away_odds) as avg_away,
            MIN(ts) as first_ts,
            MAX(ts) as last_ts
        FROM public.odds_ticks
        WHERE match_id = $1
        "#,
    );

    let mut param_idx = 2;
    if from_ts.is_some() {
        sql.push_str(&format!(" AND ts >= ${}", param_idx));
        param_idx += 1;
    }
    if to_ts.is_some() {
        sql.push_str(&format!(" AND ts <= ${}", param_idx));
    }

    let mut query = sqlx::query_as::<_, (i64, Option<f64>, Option<f64>, Option<f64>, Option<f64>, Option<f64>, Option<f64>, Option<DateTime<Utc>>, Option<DateTime<Utc>>)>(&sql)
        .bind(match_id);

    if let Some(ft) = from_ts {
        query = query.bind(ft);
    }
    if let Some(tt) = to_ts {
        query = query.bind(tt);
    }

    let row = query.fetch_one(pool).await?;

    Ok(OddsStats {
        tick_count: row.0,
        min_home: row.1.unwrap_or(0.0),
        max_home: row.2.unwrap_or(0.0),
        avg_home: row.3.unwrap_or(0.0),
        min_away: row.4.unwrap_or(0.0),
        max_away: row.5.unwrap_or(0.0),
        avg_away: row.6.unwrap_or(0.0),
        first_ts: row.7,
        last_ts: row.8,
    })
}

/// 删除指定时间之前的旧数据（用于数据清理）
pub async fn delete_before(pool: &PgPool, before_ts: DateTime<Utc>) -> Result<u64> {
    let result = sqlx::query("DELETE FROM public.odds_ticks WHERE ts < $1")
        .bind(before_ts)
        .execute(pool)
        .await?;

    Ok(result.rows_affected())
}

/// 赔率统计信息
#[derive(Debug, Clone, serde::Serialize)]
pub struct OddsStats {
    pub tick_count: i64,
    pub min_home: f64,
    pub max_home: f64,
    pub avg_home: f64,
    pub min_away: f64,
    pub max_away: f64,
    pub avg_away: f64,
    pub first_ts: Option<DateTime<Utc>>,
    pub last_ts: Option<DateTime<Utc>>,
}
