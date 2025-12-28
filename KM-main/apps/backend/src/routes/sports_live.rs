use actix_web::{web, HttpResponse, HttpRequest};
use tokio_stream::StreamExt;
use serde::Deserialize;
use crate::state::AppState;
use sqlx::Row;
use chrono::Utc;
use rand::Rng;
use tokio::time::{sleep, Duration};
use jsonwebtoken::{Header, EncodingKey, Algorithm, encode};
use chrono::{DateTime, Utc as ChronoUtc};

#[derive(Deserialize)]
pub struct ScoresBody { pub fixture_id: Option<String>, pub market_id: Option<String>, pub ts: i64, pub home: i32, pub away: i32, pub period: Option<i32>, pub clock_seconds: Option<i32> }
#[derive(Deserialize)]
pub struct OddsBody { pub fixture_id: Option<String>, pub market_id: Option<String>, pub ts: i64, pub home: f64, pub away: f64, pub draw: Option<f64>, pub period: Option<i32>, pub clock_seconds: Option<i32>, pub meta: Option<serde_json::Value> }
#[derive(Deserialize)]
pub struct EventBody { pub fixture_id: Option<String>, pub market_id: Option<String>, pub ts: i64, pub r#type: String }

fn sse_format(event: &str, data: &str) -> String { format!("event: {}\ndata: {}\n\n", event, data) }

pub async fn post_scores(state: web::Data<AppState>, body: web::Json<ScoresBody>) -> HttpResponse {
    let fid = body.market_id.clone().or(body.fixture_id.clone()).unwrap_or_default();
    let id_row = sqlx::query("SELECT id FROM markets WHERE CAST(market_id AS TEXT) = $1 ORDER BY id DESC LIMIT 1")
        .bind(&fid)
        .fetch_optional(&state.db_pool)
        .await
        .ok()
        .flatten();
    let target_id: i64 = id_row.and_then(|r| r.try_get::<i64, _>("id").ok()).unwrap_or(0);
    if target_id > 0 {
        let up = sqlx::query(
            "UPDATE markets SET home_score = $2, away_score = $3, period = COALESCE($4, period), clock_seconds = COALESCE($5, clock_seconds), updated_at = NOW() WHERE id = $1"
        )
            .bind(target_id)
            .bind(body.home)
            .bind(body.away)
            .bind(body.period)
            .bind(body.clock_seconds)
            .execute(&state.db_pool)
            .await;
        if let Ok(done) = up { tracing::info!(target: "sports_live_write", "scores_update id={} rows={} home={} away={} period={:?}", target_id, done.rows_affected(), body.home, body.away, body.period); }
    }
    
    // Insert into match_events for history tracking
    let _ = sqlx::query(
        "INSERT INTO match_events (match_id, ts, home_score, away_score, event_type, details) VALUES ($1, to_timestamp($2), $3, $4, 'GOAL', $5)"
    )
        .bind(&fid)
        .bind(body.ts as f64)
        .bind(body.home)
        .bind(body.away)
        .bind(serde_json::json!({"home": body.home, "away": body.away, "period": body.period, "clock": body.clock_seconds}))
        .execute(&state.db_pool)
        .await;

    let msg = serde_json::json!({ "kind": "scores", "fixture_id": fid, "ts": body.ts, "home": body.home, "away": body.away, "period": body.period, "clock": body.clock_seconds }).to_string();
    publish(&state, &fid, sse_format("update", &msg)).await;
    HttpResponse::Ok().json(serde_json::json!({"ok": true}))
}

pub async fn post_odds(state: web::Data<AppState>, body: web::Json<OddsBody>) -> HttpResponse {
    // Persist live odds into markets for consistent view/stream consumption
    let fid2 = body.market_id.clone().or(body.fixture_id.clone()).unwrap_or_default();
    let id_row = sqlx::query("SELECT id FROM markets WHERE CAST(market_id AS TEXT) = $1 ORDER BY id DESC LIMIT 1")
        .bind(&fid2)
        .fetch_optional(&state.db_pool)
        .await
        .ok()
        .flatten();
    let target_id: i64 = id_row.and_then(|r| r.try_get::<i64, _>("id").ok()).unwrap_or(0);
    if target_id > 0 {
        let st_row = sqlx::query("SELECT status FROM markets WHERE id = $1")
            .bind(target_id)
            .fetch_optional(&state.db_pool)
            .await
            .ok()
            .flatten();
        let st = st_row.and_then(|r| r.try_get::<String, _>("status").ok()).unwrap_or_default().to_lowercase();
        if st == "settled" || st == "cancelled" {
            return HttpResponse::Ok().json(serde_json::json!({"ok": true, "skipped": true, "reason": "market_closed"}));
        }
    }
    
    // Directly persist decimal odds into markets (scaled by 10000)
    // Assumes input body.home/away are Decimal Odds (e.g. 1.50, 2.45)

    if target_id > 0 {
        let up = sqlx::query(
            "UPDATE markets SET live_odds_home_dec = $2, live_odds_away_dec = $3, live_odds_home_bps = ROUND($2 * 10000)::INT, live_odds_away_bps = ROUND($3 * 10000)::INT, period = COALESCE($4, period), clock_seconds = COALESCE($5, clock_seconds), live_odds_updated_at = NOW(), updated_at = NOW() WHERE id = $1"
        )
            .bind(target_id)
            .bind(body.home)
            .bind(body.away)
            .bind(body.period)
            .bind(body.clock_seconds)
            .execute(&state.db_pool)
            .await;
        if let Ok(done) = up { tracing::info!(target: "sports_live_write", "odds_update id={} rows={} home_odd={:.2} away_odd={:.2} period={:?} clock={:?}", target_id, done.rows_affected(), body.home, body.away, body.period, body.clock_seconds); }

        
        let match_id = match body.market_id.clone().or(body.fixture_id.clone()) {
            Some(x) if !x.is_empty() => x,
            _ => return HttpResponse::BadRequest().json(serde_json::json!({"ok": false, "error": "market_id_required"})),
        };
        let res = sqlx::query(
            r#"INSERT INTO public.odds_ticks (match_id, ts, home_odds, away_odds, draw_odds, source, period, clock_seconds, meta)
                VALUES ($1, NOW(), $2, $3, $4, 'sse', $5, $6, $7)
                ON CONFLICT (match_id, ts)
                DO UPDATE SET home_odds = EXCLUDED.home_odds,
                              away_odds = EXCLUDED.away_odds,
                              draw_odds = EXCLUDED.draw_odds,
                              source = EXCLUDED.source,
                              period = EXCLUDED.period,
                              clock_seconds = EXCLUDED.clock_seconds,
                              meta = EXCLUDED.meta"#
        )
            .bind(&match_id)
            .bind(body.home)
            .bind(body.away)
            .bind(body.draw)
            .bind(body.period)
            .bind(body.clock_seconds)
            .bind(body.meta.clone())
            .execute(&state.db_pool)
            .await;
        
        if let Err(e) = res {
            tracing::error!(target: "sports_live_write", "odds_ticks_insert_failed match_id={} err={}", match_id, e);
        } else {
            tracing::info!(target: "sports_live_write", "odds_ticks_inserted match_id={} home={}", match_id, body.home);
        }
    }

    // Broadcast SSE update to listeners
    let fid = body.market_id.clone().or(body.fixture_id.clone()).unwrap_or_default();
    let msg = serde_json::json!({ "kind": "odds", "fixture_id": fid, "ts": body.ts, "home": body.home, "away": body.away, "draw": body.draw }).to_string();
    publish(&state, &fid, sse_format("update", &msg)).await;
    HttpResponse::Ok().json(serde_json::json!({"ok": true}))
}

pub async fn ensure_odds_ticks_table(state: &AppState) -> Result<(), sqlx::Error> {
    let _ = sqlx::query(
        r#"CREATE TABLE IF NOT EXISTS public.odds_ticks (
            id BIGSERIAL PRIMARY KEY,
            match_id TEXT NOT NULL,
            ts TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            home_odds NUMERIC(6,2) NOT NULL CHECK (home_odds >= 1.01),
            away_odds NUMERIC(6,2) NOT NULL CHECK (away_odds >= 1.01),
            draw_odds NUMERIC(6,2),
            liquidation NUMERIC(6,2),
            sport_code TEXT,
            period INT,
            clock_seconds INT,
            source TEXT DEFAULT 'sse',
            meta JSONB,
            UNIQUE (match_id, ts)
        )"#
    ).execute(&state.db_pool).await?;
    let _ = sqlx::query("ALTER TABLE public.odds_ticks ADD COLUMN IF NOT EXISTS draw_odds NUMERIC(6,2)")
        .execute(&state.db_pool)
        .await?;
    let _ = sqlx::query(
        "CREATE INDEX IF NOT EXISTS idx_odds_ticks_match_ts ON public.odds_ticks (match_id, ts DESC)"
    ).execute(&state.db_pool).await?;
    
    // Attempt to drop restrictive constraints if they exist (from previous versions)
    let _ = sqlx::query("ALTER TABLE public.odds_ticks DROP CONSTRAINT IF EXISTS odds_ticks_home_odds_check").execute(&state.db_pool).await;
    let _ = sqlx::query("ALTER TABLE public.odds_ticks DROP CONSTRAINT IF EXISTS odds_ticks_away_odds_check").execute(&state.db_pool).await;

    Ok(())
}

async fn write_odds_tick(
    state: &AppState,
    match_id: &str,
    home: f64,
    away: f64,
    liquidation: Option<f64>,
    meta: Option<serde_json::Value>,
    source: &str,
) -> Result<(), sqlx::Error> {
    
    let _ = sqlx::query(
        r#"INSERT INTO public.odds_ticks (match_id, ts, home_odds, away_odds, liquidation, source, sport_code, period, clock_seconds, meta)
            VALUES ($1, date_trunc('second', NOW()), $2, $3, $4, $5, NULL, NULL, NULL, $6)
            ON CONFLICT (match_id, ts)
            DO UPDATE SET home_odds = EXCLUDED.home_odds,
                          away_odds = EXCLUDED.away_odds,
                          liquidation = EXCLUDED.liquidation,
                          source = EXCLUDED.source,
                          meta = COALESCE(EXCLUDED.meta, public.odds_ticks.meta)"#
    )
        .bind(match_id)
        .bind(home)
        .bind(away)
        .bind(liquidation)
        .bind(source)
        .bind(meta)
        .execute(&state.db_pool)
        .await?;
    Ok(())
}

pub async fn get_history_events(state: web::Data<AppState>, query: web::Query<std::collections::HashMap<String, String>>) -> HttpResponse {
    let match_or_fixture = query.get("match_id").cloned().or_else(|| query.get("fixture_id").cloned()).or_else(|| query.get("market_id").cloned()).unwrap_or_default();
    if match_or_fixture.is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({"ok": false, "error": "match_id_or_fixture_id_required"}));
    }
    
    let fid = {
        let s = match_or_fixture.replace("%3F", "?");
        let s2 = s.split('?').next().unwrap_or("");
        let s3 = s2.split('&').next().unwrap_or("");
        s3.to_string()
    };

    let rows = sqlx::query(
        "SELECT ts, event_type, home_score, away_score, details FROM match_events WHERE match_id = $1 ORDER BY ts ASC"
    )
    .bind(&fid)
    .fetch_all(&state.db_pool)
    .await;

    match rows {
        Ok(list) => {
            let mut events: Vec<serde_json::Value> = Vec::with_capacity(list.len());
            for r in list {
                let ts: chrono::DateTime<chrono::Utc> = r.try_get("ts").unwrap_or(chrono::Utc::now());
                let event_type: String = r.try_get("event_type").unwrap_or_default();
                let home_score: i32 = r.try_get("home_score").unwrap_or(0);
                let away_score: i32 = r.try_get("away_score").unwrap_or(0);
                let details: serde_json::Value = r.try_get("details").unwrap_or(serde_json::json!({}));
                
                events.push(serde_json::json!({
                    "ts": ts,
                    "type": event_type,
                    "homeScore": home_score,
                    "awayScore": away_score,
                    "details": details
                }));
            }
            HttpResponse::Ok().json(serde_json::json!({
                "ok": true,
                "match_id": fid,
                "events": events
            }))
        },
        Err(e) => {
            tracing::error!(target: "sports_history_events", "query_failed err={}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({"ok": false, "error": e.to_string()}))
        }
    }
}

pub async fn get_history_odds(state: web::Data<AppState>, query: web::Query<std::collections::HashMap<String, String>>) -> HttpResponse {
    let match_or_fixture = query.get("match_id").cloned().or_else(|| query.get("fixture_id").cloned()).or_else(|| query.get("market_id").cloned()).unwrap_or_default();
    if match_or_fixture.is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({"ok": false, "error": "match_id_or_fixture_id_required"}));
    }
    
    let fid = {
        let s = match_or_fixture.replace("%3F", "?");
        let s2 = s.split('?').next().unwrap_or("");
        let s3 = s2.split('&').next().unwrap_or("");
        s3.to_string()
    };
    let limit_q: i64 = query.get("limit").and_then(|v| v.parse::<i64>().ok()).unwrap_or(10_000).clamp(100, 100_000);
    let from_q = query.get("from").cloned().or_else(|| query.get("from_ts").cloned());
    let to_q = query.get("to").cloned().or_else(|| query.get("to_ts").cloned());
    let bucket_raw = query.get("bucket").cloned().unwrap_or_else(|| "1s".to_string());
    let bucket_sec: i64 = {
        let s = bucket_raw.trim().to_lowercase();
        if s.ends_with('s') { s.trim_end_matches('s').parse::<i64>().unwrap_or(1).max(1) } else { s.parse::<i64>().unwrap_or(1).max(1) }
    };
    let from_ts: Option<DateTime<ChronoUtc>> = from_q.and_then(|s| s.parse::<DateTime<ChronoUtc>>().ok());
    let to_ts: Option<DateTime<ChronoUtc>> = to_q.and_then(|s| s.parse::<DateTime<ChronoUtc>>().ok());

    let (rows, last_sql) = if bucket_sec <= 1 {
        let mut sql = String::from(r#"
WITH ordered AS (
  SELECT ts, home_odds, away_odds, period, clock_seconds,
         CASE WHEN ts - LAG(ts) OVER (ORDER BY ts) > INTERVAL '2 hours' THEN 1 ELSE 0 END AS new_seg
  FROM public.odds_ticks WHERE match_id = $1"#);
        let mut idx = 2;
        if from_ts.is_some() { sql.push_str(&format!(" AND ts >= ${}", idx)); idx += 1; }
        if to_ts.is_some() { sql.push_str(&format!(" AND ts <= ${}", idx)); idx += 1; }
        sql.push_str(r#"
) , seg AS (
  SELECT ts, home_odds, away_odds, period, clock_seconds,
         SUM(new_seg) OVER (ORDER BY ts ROWS UNBOUNDED PRECEDING) AS segment_id
  FROM ordered
), maxseg AS (SELECT MAX(segment_id) AS max_id FROM seg)
SELECT ts, home_odds, away_odds, period, clock_seconds FROM seg, maxseg
WHERE seg.segment_id = maxseg.max_id
ORDER BY ts ASC LIMIT $"#);
        sql.push_str(&idx.to_string());
        let mut q = sqlx::query(&sql).bind(&fid);
        if let Some(ft) = from_ts { q = q.bind(ft); }
        if let Some(tt) = to_ts { q = q.bind(tt); }
        q = q.bind(limit_q);
        (q.fetch_all(&state.db_pool).await, sql)
    } else {
        let mut sql = String::from(r#"
WITH src AS (
  SELECT to_timestamp(floor(extract(epoch from ts)::int / $2) * $2) AS bucket_ts, ts, home_odds, away_odds, period, clock_seconds
  FROM public.odds_ticks WHERE match_id = $1"#);
        let mut idx = 3;
        if from_ts.is_some() { sql.push_str(&format!(" AND ts >= ${}", idx)); idx += 1; }
        if to_ts.is_some() { sql.push_str(&format!(" AND ts <= ${}", idx)); idx += 1; }
        sql.push_str(r#"
) , buck AS (
  SELECT bucket_ts AS ts, home_odds, away_odds, period, clock_seconds FROM (
    SELECT DISTINCT ON (bucket_ts) bucket_ts, ts, home_odds, away_odds, period, clock_seconds
    FROM src ORDER BY bucket_ts, ts DESC
  ) x ORDER BY bucket_ts ASC
), ordered AS (
  SELECT ts, home_odds, away_odds, period, clock_seconds,
         CASE WHEN ts - LAG(ts) OVER (ORDER BY ts) > INTERVAL '2 hours' THEN 1 ELSE 0 END AS new_seg
  FROM buck
), seg AS (
  SELECT ts, home_odds, away_odds, period, clock_seconds,
         SUM(new_seg) OVER (ORDER BY ts ROWS UNBOUNDED PRECEDING) AS segment_id
  FROM ordered
), maxseg AS (SELECT MAX(segment_id) AS max_id FROM seg)
SELECT ts, home_odds, away_odds, period, clock_seconds FROM seg, maxseg
WHERE seg.segment_id = maxseg.max_id
ORDER BY ts ASC LIMIT $"#);
        sql.push_str(&idx.to_string());
        let mut q = sqlx::query(&sql).bind(&fid).bind(bucket_sec);
        if let Some(ft) = from_ts { q = q.bind(ft); }
        if let Some(tt) = to_ts { q = q.bind(tt); }
        q = q.bind(limit_q);
        (q.fetch_all(&state.db_pool).await, sql)
    };
    match rows {
        Ok(list) => {
            let mut series: Vec<serde_json::Value> = Vec::with_capacity(list.len());
            for r in list {
                let ts: chrono::DateTime<chrono::Utc> = r.try_get("ts").unwrap_or(chrono::Utc::now());
                let home: f64 = r.try_get("home_odds").unwrap_or(0.0);
                let away: f64 = r.try_get("away_odds").unwrap_or(0.0);
                let period: Option<i32> = r.try_get("period").ok();
                let clock_seconds: Option<i32> = r.try_get("clock_seconds").ok();
                series.push(serde_json::json!({ "ts": ts, "home": home, "away": away, "period": period, "clock": clock_seconds }));
            }
            HttpResponse::Ok().json(serde_json::json!({
                "ok": true,
                "match_id": fid,
                "series": series,
                "bucketSec": bucket_sec
            }))
        },
        Err(e) => {
            tracing::error!(target: "sports_history_odds", "query_failed sql_len={} err={}", last_sql.len(), e);
            let mut sql = String::from("SELECT ts, home_odds, away_odds, period, clock_seconds FROM public.odds_ticks WHERE match_id = $1");
            let mut idx = 2;
            if from_ts.is_some() { sql.push_str(&format!(" AND ts >= ${}", idx)); idx += 1; }
            if to_ts.is_some() { sql.push_str(&format!(" AND ts <= ${}", idx)); idx += 1; }
            sql.push_str(" ORDER BY ts ASC LIMIT $");
            sql.push_str(&idx.to_string());
            let mut q = sqlx::query(&sql).bind(&fid);
            if let Some(ft) = from_ts { q = q.bind(ft); }
            if let Some(tt) = to_ts { q = q.bind(tt); }
            q = q.bind(limit_q);
            match q.fetch_all(&state.db_pool).await {
                Ok(list) => {
                    let mut series: Vec<serde_json::Value> = Vec::with_capacity(list.len());
                    for r in list {
                        let ts: chrono::DateTime<chrono::Utc> = r.try_get("ts").unwrap_or(chrono::Utc::now());
                        let home: f64 = r.try_get("home_odds").unwrap_or(0.0);
                        let away: f64 = r.try_get("away_odds").unwrap_or(0.0);
                        let period: Option<i32> = r.try_get("period").ok();
                        let clock_seconds: Option<i32> = r.try_get("clock_seconds").ok();
                        series.push(serde_json::json!({ "ts": ts, "home": home, "away": away, "period": period, "clock": clock_seconds }));
                    }
                    HttpResponse::Ok().json(serde_json::json!({
                        "ok": true,
                        "match_id": fid,
                        "series": series,
                        "bucketSec": bucket_sec
                    }))
                },
                Err(e2) => {
                    tracing::error!(target: "sports_history_odds", "fallback_query_failed sql_len={} err={}", sql.len(), e2);
                    HttpResponse::InternalServerError().json(serde_json::json!({"ok": false, "error": e2.to_string()}))
                }
            }
        }
    }
}

pub async fn get_odds_ticks_history(state: web::Data<AppState>, query: web::Query<std::collections::HashMap<String, String>>) -> HttpResponse {
    let fixture_id = query.get("match_id").cloned().or_else(|| query.get("market_id").cloned()).or_else(|| query.get("fixture_id").cloned()).unwrap_or_default();
    if fixture_id.is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({"ok": false, "error": "match_id_required"}));
    }
    let fid = {
        let s = fixture_id.replace("%3F", "?");
        let s2 = s.split('?').next().unwrap_or("");
        let s3 = s2.split('&').next().unwrap_or("");
        s3.to_string()
    };
    let limit_q: i64 = query.get("limit").and_then(|v| v.parse::<i64>().ok()).unwrap_or(500).clamp(50, 100_000);
    let from_q = query.get("from_ts").cloned();
    let to_q = query.get("to_ts").cloned();
    let from_ts: Option<DateTime<ChronoUtc>> = from_q.and_then(|s| s.parse::<DateTime<ChronoUtc>>().ok());
    let to_ts: Option<DateTime<ChronoUtc>> = to_q.and_then(|s| s.parse::<DateTime<ChronoUtc>>().ok());

    let mut sql = String::from("SELECT ts, home_odds, away_odds, liquidation FROM public.odds_ticks WHERE match_id = $1");
    let mut idx = 2;
    if from_ts.is_some() { sql.push_str(&format!(" AND ts >= ${}", idx)); idx += 1; }
    if to_ts.is_some() { sql.push_str(&format!(" AND ts <= ${}", idx)); idx += 1; }
    sql.push_str(" ORDER BY ts ASC LIMIT $");
    sql.push_str(&idx.to_string());

    let mut q = sqlx::query(&sql).bind(&fid);
    if let Some(ft) = from_ts { q = q.bind(ft); }
    if let Some(tt) = to_ts { q = q.bind(tt); }
    q = q.bind(limit_q);

    match q.fetch_all(&state.db_pool).await {
        Ok(list) => {
            let mut series = Vec::with_capacity(list.len());
            for r in list {
                let ts: chrono::DateTime<chrono::Utc> = r.try_get("ts").unwrap_or(chrono::Utc::now());
                let home: f64 = r.try_get::<f64, _>("home_odds").unwrap_or(0.0);
                let away: f64 = r.try_get::<f64, _>("away_odds").unwrap_or(0.0);
                let liq: Option<f64> = r.try_get::<Option<f64>, _>("liquidation").ok().flatten();
                series.push(serde_json::json!({ "ts": ts, "home": home, "away": away, "liquidation": liq }));
            }
            HttpResponse::Ok().json(serde_json::json!({ "ok": true, "match_id": fid, "series": series }))
        }
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({"ok": false, "error": e.to_string()}))
    }
}

pub async fn get_odds_ticks_latest(state: web::Data<AppState>, query: web::Query<std::collections::HashMap<String, String>>) -> HttpResponse {
    let fixture_id = query.get("match_id").cloned().or_else(|| query.get("market_id").cloned()).or_else(|| query.get("fixture_id").cloned()).unwrap_or_default();
    if fixture_id.is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({"ok": false, "error": "match_id_required"}));
    }
    let fid = {
        let s = fixture_id.replace("%3F", "?");
        let s2 = s.split('?').next().unwrap_or("");
        let s3 = s2.split('&').next().unwrap_or("");
        s3.to_string()
    };
    let row = sqlx::query("SELECT ts, home_odds, away_odds, liquidation FROM public.odds_ticks WHERE match_id = $1 ORDER BY ts DESC LIMIT 1")
        .bind(&fid)
        .fetch_optional(&state.db_pool)
        .await;
    match row {
        Ok(Some(r)) => {
            let ts: chrono::DateTime<chrono::Utc> = r.try_get("ts").unwrap_or(chrono::Utc::now());
            let home: f64 = r.try_get::<f64, _>("home_odds").unwrap_or(0.0);
            let away: f64 = r.try_get::<f64, _>("away_odds").unwrap_or(0.0);
            let liq: Option<f64> = r.try_get::<Option<f64>, _>("liquidation").ok().flatten();
            HttpResponse::Ok().json(serde_json::json!({ "ok": true, "match_id": fid, "ts": ts, "home": home, "away": away, "liquidation": liq }))
        }
        Ok(None) => HttpResponse::NotFound().json(serde_json::json!({"ok": false, "error": "not_found"})),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({"ok": false, "error": e.to_string()}))
    }
}

pub async fn post_events(state: web::Data<AppState>, body: web::Json<EventBody>) -> HttpResponse {
    let fid = body.market_id.clone().or(body.fixture_id.clone()).unwrap_or_default();
    tracing::info!(target: "sports_live_sse_publish", "publish event kind=event fixture_id={}", fid);
    
    // Persist event to match_events
    let _ = sqlx::query(
        "INSERT INTO match_events (match_id, ts, event_type, details) VALUES ($1, to_timestamp($2), $3, $4)"
    )
        .bind(&fid)
        .bind(body.ts as f64)
        .bind(&body.r#type)
        .bind(serde_json::json!({"type": body.r#type}))
        .execute(&state.db_pool)
        .await;

    let msg = serde_json::json!({ "kind": "event", "fixture_id": fid, "ts": body.ts, "type": body.r#type }).to_string();
    publish(&state, &fid, sse_format("update", &msg)).await;
    HttpResponse::Ok().json(serde_json::json!({"ok": true}))
}

async fn publish(state: &AppState, key: &str, payload: String) {
    let mut map = state.live_channels.write().await;
    let tx = map.entry(key.to_string()).or_insert_with(|| tokio::sync::broadcast::channel::<String>(1024).0.clone());
    tracing::info!(target: "sports_live_sse_publish", "send key={} payload_len={}", key, payload.len());
    let _ = tx.send(payload);
}

pub async fn stream(state: web::Data<AppState>, query: web::Query<std::collections::HashMap<String, String>>, req: HttpRequest) -> HttpResponse {
    let fixture_id = query.get("market_id").cloned().or_else(|| query.get("fixture_id").cloned()).unwrap_or_default();
    tracing::info!(target: "sports_live_sse_stream", "subscribe fixture_id={}", fixture_id);
    let rx = {
        let mut map = state.live_channels.write().await;
        let tx = map.entry(fixture_id.clone()).or_insert_with(|| tokio::sync::broadcast::channel::<String>(1024).0.clone());
        tx.subscribe()
    };
    let stream = tokio_stream::wrappers::BroadcastStream::new(rx)
        .filter_map(|m| match m {
            Ok(payload) => Some(payload),
            Err(_) => None,
        })
        .map(|payload| Ok::<_, actix_web::Error>(web::Bytes::from(payload)));
    let origin_hdr = req.headers().get("Origin").and_then(|v| v.to_str().ok());
    let dev_origin = std::env::var("DEV_ORIGIN").ok();
    let allow_origin = origin_hdr.map(|s| s.to_string()).or(dev_origin).unwrap_or_else(|| "*".to_string());
    HttpResponse::Ok()
        .append_header(("Content-Type", "text/event-stream"))
        .append_header(("Cache-Control", "no-cache"))
        .append_header(("Connection", "keep-alive"))
        .append_header(("Access-Control-Allow-Origin", allow_origin))
        .append_header(("Access-Control-Allow-Credentials", "true"))
        .append_header(("Vary", "Origin"))
        .streaming(stream)
}

pub async fn view(state: web::Data<AppState>, query: web::Query<std::collections::HashMap<String, String>>) -> HttpResponse {
    // 📋 记录原始请求参数
    tracing::info!(target: "sports_live_view", "📥 Incoming request - query_params: {:?}", query.0);

    let raw_fixture_id = query.get("market_id").cloned().or_else(|| query.get("fixture_id").cloned()).unwrap_or_default();
    tracing::info!(target: "sports_live_view", "🔍 Raw fixture_id extracted: '{}'", raw_fixture_id);

    let fixture_id = {
        let s = raw_fixture_id.replace("%3F", "?");
        let s2 = s.split('?').next().unwrap_or("");
        let s3 = s2.split('&').next().unwrap_or("");
        let cleaned = s3.to_string();
        
        // 尝试解析为数字以去除前导零，确保与数据库中的数值ID (BIGINT) 匹配
        // 例如: "0022500432" -> "22500432"
        let normalized = if let Ok(num) = cleaned.parse::<i64>() {
            num.to_string()
        } else {
            cleaned.clone()
        };
        
        tracing::info!(target: "sports_live_view", "🧹 Cleaned fixture_id: '{}' -> normalized: '{}' (original: '{}')", cleaned, normalized, raw_fixture_id);
        normalized
    };

    let is_dev = std::env::var("APP_DEBUG").unwrap_or_else(|_| "false".to_string()) == "true";

    if fixture_id.is_empty() {
        tracing::warn!(target: "sports_live_view", "❌ 400 Bad Request - fixture_id is empty. Query params: {:?}", query.0);
        return HttpResponse::BadRequest().json(serde_json::json!({
            "ok": false,
            "error": "fixture_id_required",
            "details": "Missing 'market_id' or 'fixture_id' parameter"
        }));
    }

    tracing::info!(target: "sports_live_view", "✅ Valid fixture_id: '{}', querying database...", fixture_id);
    let row = sqlx::query(
        "SELECT 
            m.id, m.market_id, m.title, m.option_a, m.option_b, m.home_name, m.away_name, 
            m.home_code, m.away_code, m.odds_home_bps, m.odds_away_bps, m.status, m.start_time, m.end_time,
            COALESCE(m.home_score,0) AS home_score,
            COALESCE(m.away_score,0) AS away_score,
            COALESCE(NULLIF(m.live_odds_home_bps,0), m.odds_home_bps) AS live_odds_home_bps,
            COALESCE(NULLIF(m.live_odds_away_bps,0), m.odds_away_bps) AS live_odds_away_bps,
            m.sim_started_at, m.sim_ends_at,
            -- 获取真实的NBA球队team_id
            home_nba.team_id AS home_team_id,
            away_nba.team_id AS away_team_id
         FROM markets m
         LEFT JOIN nba_teams home_nba ON (
            LOWER(m.home_name) = LOWER(home_nba.full_name) OR
            LOWER(m.home_name) = LOWER(home_nba.city) OR
            UPPER(CAST(m.home_code AS TEXT)) = UPPER(home_nba.abbreviation) OR
            LOWER(home_nba.full_name) LIKE '%' || LOWER(m.home_name) || '%' OR
            LOWER(m.home_name) LIKE '%' || LOWER(home_nba.city) || '%'
         )
         LEFT JOIN nba_teams away_nba ON (
            LOWER(m.away_name) = LOWER(away_nba.full_name) OR
            LOWER(m.away_name) = LOWER(away_nba.city) OR
            UPPER(CAST(m.away_code AS TEXT)) = UPPER(away_nba.abbreviation) OR
            LOWER(away_nba.full_name) LIKE '%' || LOWER(m.away_name) || '%' OR
            LOWER(m.away_name) LIKE '%' || LOWER(away_nba.city) || '%'
         )
         WHERE (CAST(m.market_id AS TEXT) = $1 OR CAST(m.api_match_id AS TEXT) = $1)
         ORDER BY (m.sim_started_at IS NOT NULL AND NOW() BETWEEN m.sim_started_at AND m.sim_ends_at) DESC,
                  m.sim_started_at DESC NULLS LAST,
                  m.id DESC
         LIMIT 1"
    )
        .bind(&fixture_id)
        .fetch_optional(&state.db_pool)
        .await;

    tracing::info!(target: "sports_live_view", "🗄️ Database query executed for fixture_id: '{}'", fixture_id);

    match row {
        Ok(Some(r)) => {
            tracing::info!(target: "sports_live_view", "✅ Found market record for fixture_id: '{}'", fixture_id);
            let id_sel: i64 = r.try_get("id").unwrap_or(0);
            let title: String = r.try_get("title").unwrap_or_else(|_| "Fixture".to_string());
            let option_a: String = r.try_get("option_a").unwrap_or_else(|_| "Home".to_string());
            let option_b: String = r.try_get("option_b").unwrap_or_else(|_| "Away".to_string());
            let home_name: String = r.try_get::<Option<String>, _>("home_name").ok().flatten().unwrap_or(option_a.clone());
            let away_name: String = r.try_get::<Option<String>, _>("away_name").ok().flatten().unwrap_or(option_b.clone());
            let home_code: Option<i32> = r.try_get("home_code").ok();
            let away_code: Option<i32> = r.try_get("away_code").ok();
            let home_team_id: Option<i64> = r.try_get("home_team_id").ok();
            let away_team_id: Option<i64> = r.try_get("away_team_id").ok();
            
            // 添加调试日志查看team_id的值
            tracing::info!(target: "sports_live_view", 
                "🔍 Team IDs for fixture_id '{}': home_name='{}' away_name='{}' home_code={:?} away_code={:?} home_team_id={:?} away_team_id={:?}", 
                fixture_id, home_name, away_name, home_code, away_code, home_team_id, away_team_id
            );
            
            // 如果team_id为空，查询nba_teams表看看有什么数据
            if home_team_id.is_none() || away_team_id.is_none() {
                let debug_rows = sqlx::query("SELECT team_id, full_name, abbreviation, city FROM nba_teams WHERE full_name ILIKE '%warriors%' OR abbreviation ILIKE '%war%' OR city ILIKE '%golden%' LIMIT 5")
                    .fetch_all(&state.db_pool)
                    .await
                    .unwrap_or_default();
                
                for row in debug_rows {
                    let dbg_id: i64 = row.try_get("team_id").unwrap_or(0);
                    let dbg_name: String = row.try_get("full_name").unwrap_or_default();
                    let dbg_abbr: String = row.try_get("abbreviation").unwrap_or_default();
                    let dbg_city: String = row.try_get("city").unwrap_or_default();
                    tracing::info!(target: "sports_live_view", "📊 NBA Teams Debug: id={}, name='{}', abbr='{}', city='{}'", dbg_id, dbg_name, dbg_abbr, dbg_city);
                }
            }
            let odds_home_bps: i64 = r.try_get("odds_home_bps").unwrap_or(0);
            let odds_away_bps: i64 = r.try_get("odds_away_bps").unwrap_or(0);
            let live_odds_home_bps: i64 = r.try_get("live_odds_home_bps").unwrap_or(0);
            let live_odds_away_bps: i64 = r.try_get("live_odds_away_bps").unwrap_or(0);
            let status_raw: String = r.try_get("status").unwrap_or_else(|_| "pre".to_string());
            let kickoff_time: Option<chrono::DateTime<chrono::Utc>> = r.try_get("start_time").ok();
            let end_time: Option<chrono::DateTime<chrono::Utc>> = r.try_get("end_time").ok();
            let beijing_offset = chrono::FixedOffset::east_opt(8 * 3600).unwrap();
            let kickoff_time_local = kickoff_time.map(|dt| dt.with_timezone(&beijing_offset));
            let end_time_local = end_time.map(|dt| dt.with_timezone(&beijing_offset));
            let home_score: i64 = r.try_get("home_score").unwrap_or(0);
            let away_score: i64 = r.try_get("away_score").unwrap_or(0);
            let sim_started_at: Option<chrono::DateTime<chrono::Utc>> = r.try_get("sim_started_at").ok();
            let sim_ends_at: Option<chrono::DateTime<chrono::Utc>> = r.try_get("sim_ends_at").ok();
            if is_dev {
                tracing::info!(target: "sports_live_view",
                    "row fixture_id={} id={} status_raw={} home_score={} away_score={} odds_home_bps={} odds_away_bps={} live_home_bps={} live_away_bps={} kickoff_time={:?} end_time={:?} sim_started_at={:?} sim_ends_at={:?}",
                    fixture_id, id_sel, status_raw, home_score, away_score, odds_home_bps, odds_away_bps, live_odds_home_bps, live_odds_away_bps, kickoff_time, end_time, sim_started_at, sim_ends_at
                );
            }
            let mut home_odds = (odds_home_bps as f64) / 10000.0;
            let mut away_odds = (odds_away_bps as f64) / 10000.0;
            let mut live_home_odds = (live_odds_home_bps as f64) / 10000.0;
            let mut live_away_odds = (live_odds_away_bps as f64) / 10000.0;
            if home_odds <= 0.0 && away_odds <= 0.0 {
                home_odds = 1.9;
                away_odds = 1.95;
            }
            // 移除后端模拟逻辑：如果 live_odds 为 0，则保持为 0，等待前端处理或 SSE 更新
            // if live_home_odds <= 0.0 || live_away_odds <= 0.0 {
            //     let d = (home_score - away_score) as f64;
            //     let k = 0.08f64;
            //     let p_home = 1.0 / (1.0 + (-k * d).exp());
            //     live_home_odds = (1.0 / p_home).clamp(1.5, 3.5);
            //     live_away_odds = (1.0 / (1.0 - p_home)).clamp(1.5, 3.5);
            // }
            let mut out_status = match status_raw.as_str() { "active" => "live", "pending" => "pre", "settled" | "cancelled" | "closed" => "final", _ => status_raw.as_str() };
            let now = Utc::now();
            if out_status != "final" {
                if let (Some(st), Some(et)) = (sim_started_at, sim_ends_at) {
                    if now >= st && now <= et { out_status = "live"; }
                } else if let (Some(st), Some(et)) = (kickoff_time, end_time) {
                    if now >= st && now <= et { out_status = "live"; }
                }
            }
            let finished_at = end_time.or(sim_ends_at);
            let (result_code, winning_option) = if out_status == "final" {
                if home_score > away_score { ("home", Some("home")) }
                else if home_score < away_score { ("away", Some("away")) }
                else { ("draw", Some("draw")) }
            } else { ("", None) };
            if is_dev {
                tracing::info!(target: "sports_live_view",
                    "resp fixture_id={} status={} home_odds={:.4} away_odds={:.4} live_home={:.4} live_away={:.4} home_score={} away_score={}",
                    fixture_id, out_status, home_odds, away_odds, live_home_odds, live_away_odds, home_score, away_score
                );
            }
            let resp = serde_json::json!({
                "ok": true,
                "fixture_id": fixture_id,
                "market_id": fixture_id,
                "title": title,
                "teams": { "home": {"name": home_name}, "away": {"name": away_name} },
                "homeCode": home_code,
                "awayCode": away_code,
                "odds": { "home": home_odds, "away": away_odds },
                "status": out_status,
                "kickoff_time": kickoff_time,
                "kickoff_time_local": kickoff_time_local,
                "end_time": end_time,
                "end_time_local": end_time_local,
                "id": fixture_id,
                "homeTeam": home_name,
                "awayTeam": away_name,
                // 使用真实的NBA team_id，如果找不到则回退到home_code
                "homeTeamId": home_team_id.or_else(|| home_code.map(|c| c as i64)),
                "awayTeamId": away_team_id.or_else(|| away_code.map(|c| c as i64)),
                "preOdds": { "home": home_odds, "away": away_odds },
                "liveOdds": { "home": live_home_odds, "away": live_away_odds },
                "homeScore": home_score,
                "awayScore": away_score,
                "simStartedAt": sim_started_at,
                "simEndsAt": sim_ends_at,
                "elapsedSecs": sim_started_at.and_then(|st| Some((Utc::now() - st).num_seconds())).unwrap_or(0),
                // Post‑match extended fields for final view
                "finishedAt": finished_at,
                "settlementStatus": status_raw,
                "resultCode": if result_code.is_empty() { serde_json::Value::Null } else { serde_json::Value::from(result_code) },
                "winningOption": winning_option.map(|v| serde_json::Value::from(v)).unwrap_or(serde_json::Value::Null),
                "highlights": serde_json::json!([]),
                "stats": serde_json::Value::Null,
            });
            tracing::info!(target: "sports_live_view", "📤 200 OK - Returning view response for fixture_id: '{}'", fixture_id);
            HttpResponse::Ok().json(resp)
        }
        Ok(None) => {
            tracing::warn!(target: "sports_live_view", "❌ 404 Not Found - No market found for fixture_id: '{}'", fixture_id);
            HttpResponse::NotFound().json(serde_json::json!({
                "ok": false,
                "error": "fixture_not_found",
                "details": format!("No market found with market_id or api_match_id = '{}'", fixture_id)
            }))
        }
        Err(e) => {
            tracing::error!(target: "sports_live_view", "❌ 500 Database Error for fixture_id: '{}' - Error: {}", fixture_id, e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "ok": false,
                "error": "database_error",
                "details": e.to_string()
            }))
        }
    }
}

pub async fn get_random_odds(state: web::Data<AppState>, query: web::Query<std::collections::HashMap<String, String>>) -> HttpResponse {
    let fixture_id = query.get("fixture_id").cloned().unwrap_or_default();
    if fixture_id.is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({"ok": false, "error": "fixture_id_required"}));
    }
    let id_row = sqlx::query("SELECT id FROM markets WHERE CAST(market_id AS TEXT) = $1 ORDER BY id DESC LIMIT 1")
        .bind(&fixture_id)
        .fetch_optional(&state.db_pool)
        .await
        .ok()
        .flatten();
    let target_id: i64 = id_row.and_then(|r| r.try_get::<i64, _>("id").ok()).unwrap_or(0);
    let row = sqlx::query(
        "SELECT odds_home_bps, odds_away_bps FROM markets WHERE id = $1 LIMIT 1"
    )
        .bind(target_id)
        .fetch_optional(&state.db_pool)
        .await;
    match row {
        Ok(Some(r)) => {
            let odds_home_bps: i64 = r.try_get("odds_home_bps").unwrap_or(0);
            let odds_away_bps: i64 = r.try_get("odds_away_bps").unwrap_or(0);
            let mut base_home = (odds_home_bps as f64) / 10000.0;
            let mut base_away = (odds_away_bps as f64) / 10000.0;
            if base_home <= 0.0 && base_away <= 0.0 { base_home = 1.9; base_away = 1.95; }
            let mut rng = rand::thread_rng();
            let jitter_home: f64 = rng.gen_range(-0.06..0.06);
            let jitter_away: f64 = rng.gen_range(-0.06..0.06);
            let new_home = (base_home + jitter_home).clamp(1.5, 3.5);
            let new_away = (base_away + jitter_away).clamp(1.5, 3.5);
            let _ = sqlx::query(
                "UPDATE markets SET live_odds_home_bps = ROUND($2 * 10000)::INT, live_odds_away_bps = ROUND($3 * 10000)::INT, live_odds_updated_at = NOW(), updated_at = NOW() WHERE id = $1"
            )
                .bind(target_id)
                .bind(new_home)
                .bind(new_away)
                .execute(&state.db_pool)
                .await;
            HttpResponse::Ok().json(serde_json::json!({
                "ok": true,
                "fixture_id": fixture_id,
                "liveOdds": { "home": new_home, "away": new_away },
                "ts": Utc::now(),
            }))
        }
        Ok(None) => HttpResponse::NotFound().json(serde_json::json!({"ok": false, "error": "fixture_not_found"})),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({"ok": false, "error": e.to_string()})),
    }
}

#[derive(Deserialize)]
pub struct LiveOddsBody {
    pub market_id: String,
    pub ts: i64,
    pub home: f64,
    pub away: f64,
    pub draw: Option<f64>,
}

pub async fn post_live_odds(state: web::Data<AppState>, body: web::Json<LiveOddsBody>) -> HttpResponse {
    let mid_str = body.market_id.clone();
    let mid_num = mid_str.parse::<i64>().unwrap_or(0);
    
    // Convert decimal odds to bps (basis points)
    let home_bps = (body.home * 10000.0).round() as i32;
    let away_bps = (body.away * 10000.0).round() as i32;

    // Determine target market ID (internal ID)
    // We assume market_id passed is the "market_id" column (business ID), not internal "id"
    let row = sqlx::query("SELECT id FROM markets WHERE market_id = $1 ORDER BY id DESC LIMIT 1")
        .bind(mid_num)
        .fetch_optional(&state.db_pool)
        .await
        .unwrap_or(None);

    if let Some(r) = row {
        let internal_id: i64 = r.try_get("id").unwrap_or(0);
        let _ = sqlx::query(
            "UPDATE markets SET live_odds_home_bps = $1, live_odds_away_bps = $2, live_odds_updated_at = NOW(), updated_at = NOW() WHERE id = $3"
        )
        .bind(home_bps)
        .bind(away_bps)
        .bind(internal_id)
        .execute(&state.db_pool)
        .await;
        
        HttpResponse::Ok().json(serde_json::json!({"ok": true}))
    } else {
        HttpResponse::NotFound().json(serde_json::json!({"ok": false, "error": "market_not_found"}))
    }
}

#[derive(Deserialize)]
pub struct LiveScoresBody {
    pub market_id: String,
    pub ts: i64,
    pub home: i32,
    pub away: i32,
}

pub async fn post_live_scores(state: web::Data<AppState>, body: web::Json<LiveScoresBody>) -> HttpResponse {
    let mid_str = body.market_id.clone();
    let mid_num = mid_str.parse::<i64>().unwrap_or(0);
    
    let row = sqlx::query("SELECT id FROM markets WHERE market_id = $1 ORDER BY id DESC LIMIT 1")
        .bind(mid_num)
        .fetch_optional(&state.db_pool)
        .await
        .unwrap_or(None);

    if let Some(r) = row {
        let internal_id: i64 = r.try_get("id").unwrap_or(0);
        let _ = sqlx::query(
            "UPDATE markets SET home_score = $1, away_score = $2, updated_at = NOW() WHERE id = $3"
        )
        .bind(body.home)
        .bind(body.away)
        .bind(internal_id)
        .execute(&state.db_pool)
        .await;
        
        HttpResponse::Ok().json(serde_json::json!({"ok": true}))
    } else {
        HttpResponse::NotFound().json(serde_json::json!({"ok": false, "error": "market_not_found"}))
    }
}

#[derive(Deserialize)]
pub struct FinishBody { pub fixture_id: Option<String>, pub market_id: Option<String>, pub home: i32, pub away: i32 }

/// Trigger global settlement for a fixture (market) when match ends (simulation or real)
pub async fn post_finish(state: web::Data<AppState>, body: web::Json<FinishBody>) -> HttpResponse {
    let fid_raw = body.market_id.clone().or(body.fixture_id.clone()).unwrap_or_default();
    let fid = {
        let s = fid_raw.replace("%3F", "?");
        let s2 = s.split('?').next().unwrap_or("");
        let s3 = s2.split('&').next().unwrap_or("");
        s3.to_string()
    };
    // Map to order.option domain: 0=Home, 1=Away
    let winning_option = if body.home > body.away { 0 } else { 1 };
    // Map fixture_id (business market_id) to internal market id + version
    let row = sqlx::query("SELECT id FROM markets WHERE CAST(market_id AS TEXT) = $1 ORDER BY id DESC LIMIT 1")
        .bind(&fid)
        .fetch_optional(&state.db_pool)
        .await;
    let row_opt = match row {
        Ok(r) => r,
        Err(e) => {
            tracing::error!(target: "sports_live_finish", "query market id failed fid={} err={}", fid, e);
            return HttpResponse::InternalServerError().json(serde_json::json!({"ok": false, "error": e.to_string()}));
        }
    };
    let Some(row) = row_opt else {
        return HttpResponse::NotFound().json(serde_json::json!({"ok": false, "error": "market_not_found"}));
    };
    let internal_id: i64 = row.try_get("id").unwrap_or(0);

    // Persist final scores before settlement
    let _ = sqlx::query("UPDATE markets SET home_score = $2, away_score = $3, updated_at = NOW() WHERE id = $1")
        .bind(internal_id)
        .bind(body.home)
        .bind(body.away)
        .execute(&state.db_pool)
        .await;

    // Call admin settle endpoint to reuse existing logic
    let addr = std::env::var("SERVER_ADDR").unwrap_or_else(|_| "127.0.0.1:8080".to_string());
    let origin = {
        let mut parts = addr.split(':');
        let host = parts.next().unwrap_or("127.0.0.1");
        let port = parts.next().unwrap_or("8080");
        let host_norm = if host == "0.0.0.0" { "127.0.0.1" } else { host };
        format!("http://{}:{}", host_norm, port)
    };
    let url = format!("{}/api/v1/admin/markets/{}/settle", origin, internal_id);
    let client = reqwest::Client::new();
    let payload = serde_json::json!({
        "winning_option": winning_option,
        "resolved_at": Utc::now(),
    });
    #[derive(serde::Serialize)]
    struct Claims { sub: String, exp: usize, iat: usize }
    let email = std::env::var("ADMIN_JWT_EMAIL").unwrap_or_else(|_| "admin@kmarket.local".to_string());
    let secret = std::env::var("ADMIN_JWT_SECRET").unwrap_or_else(|_| "dev_admin_secret".to_string());
    let now = Utc::now().timestamp() as usize;
    let token = encode(&Header::new(Algorithm::HS256), &Claims { sub: email, exp: now + 300, iat: now }, &EncodingKey::from_secret(secret.as_bytes())).unwrap_or_default();
    match client.post(url).header("authorization", format!("Bearer {}", token)).json(&payload).send().await {
        Ok(resp) => {
            if resp.status().is_success() {
                let url2 = format!("{}/api/v1/admin/markets/{}/settle-and-orders", origin, internal_id);
                let resp2 = client
                    .post(url2)
                    .header("authorization", format!("Bearer {}", token))
                    .json(&serde_json::json!({"winning_option": winning_option, "resolved_at": Utc::now()}))
                    .send().await;
                match resp2 {
                    Ok(r2) => {
                        if r2.status().is_success() {
                            let _ = sqlx::query(
                                "UPDATE markets m SET end_time = COALESCE((SELECT MAX(ts) FROM public.odds_ticks t WHERE t.match_id = CAST(m.market_id AS TEXT)), m.live_odds_updated_at, m.end_time, NOW()) WHERE m.id = $1"
                            ).bind(internal_id).execute(&state.db_pool).await;
                            HttpResponse::Ok().json(serde_json::json!({"ok": true}))
                        } else {
                            let status = r2.status();
                            let text = r2.text().await.unwrap_or_default();
                            tracing::error!(target: "sports_live_finish", "admin settle-and-orders failed id={} status={} body={}", internal_id, status, text);
                            HttpResponse::InternalServerError().json(serde_json::json!({"ok": false, "error": text}))
                        }
                    }
                    Err(e) => {
                        tracing::error!(target: "sports_live_finish", "admin settle-and-orders request error id={} err={}", internal_id, e);
                        HttpResponse::InternalServerError().json(serde_json::json!({"ok": false, "error": e.to_string()}))
                    }
                }
            } else {
                // Admin settle failed, try public onchain settle as fallback
                // Persist winning_option for public settle to read
                let _ = sqlx::query("UPDATE markets SET winning_option = $1 WHERE id = $2")
                    .bind(winning_option as i16)
                    .bind(internal_id)
                    .execute(&state.db_pool)
                    .await;
                let pub_url = format!("{}/api/v1/onchain/public/markets/{}/settle", origin, internal_id);
                let token_addr = std::env::var("CONTRACT_ADDRESS").unwrap_or_default();
                let resp_pub = client
                    .post(pub_url)
                    .header("X-Service-Token", token_addr)
                    .send().await;
                match resp_pub {
                    Ok(rp) => {
                        if rp.status().is_success() {
                            let _ = sqlx::query(
                                "UPDATE markets m SET end_time = COALESCE((SELECT MAX(ts) FROM public.odds_ticks t WHERE t.match_id = CAST(m.market_id AS TEXT)), m.live_odds_updated_at, m.end_time, NOW()) WHERE m.id = $1"
                            ).bind(internal_id).execute(&state.db_pool).await;
                            HttpResponse::Ok().json(serde_json::json!({"ok": true}))
                        } else {
                            let status = rp.status();
                            let text = rp.text().await.unwrap_or_default();
                            tracing::error!(target: "sports_live_finish", "public settle failed id={} status={} body={}", internal_id, status, text);
                            HttpResponse::InternalServerError().json(serde_json::json!({"ok": false, "error": text}))
                        }
                    }
                    Err(e) => {
                        tracing::error!(target: "sports_live_finish", "public settle request error id={} err={}", internal_id, e);
                        HttpResponse::InternalServerError().json(serde_json::json!({"ok": false, "error": e.to_string()}))
                    }
                }
            }
        }
        Err(e) => {
            // Admin settle request failed entirely, fallback to public settle
            let _ = sqlx::query("UPDATE markets SET winning_option = $1 WHERE id = $2")
                .bind(winning_option as i16)
                .bind(internal_id)
                .execute(&state.db_pool)
                .await;
            let pub_url = format!("{}/api/v1/onchain/public/markets/{}/settle", origin, internal_id);
            let token_addr = std::env::var("CONTRACT_ADDRESS").unwrap_or_default();
            match client.post(pub_url).header("X-Service-Token", token_addr).send().await {
                Ok(rp) => {
                    if rp.status().is_success() { 
                        let _ = sqlx::query(
                            "UPDATE markets m SET end_time = COALESCE((SELECT MAX(ts) FROM public.odds_ticks t WHERE t.match_id = CAST(m.market_id AS TEXT)), m.live_odds_updated_at, m.end_time, NOW()) WHERE m.id = $1"
                        ).bind(internal_id).execute(&state.db_pool).await;
                        HttpResponse::Ok().json(serde_json::json!({"ok": true})) 
                    } else {
                        let status = rp.status();
                        let text = rp.text().await.unwrap_or_default();
                        tracing::error!(target: "sports_live_finish", "public settle failed after admin error id={} status={} body={}", internal_id, status, text);
                        HttpResponse::InternalServerError().json(serde_json::json!({"ok": false, "error": text}))
                    }
                }
                Err(e2) => {
                    tracing::error!(target: "sports_live_finish", "admin+public settle request error id={} admin_err={} public_err={}", internal_id, e, e2);
                    HttpResponse::InternalServerError().json(serde_json::json!({"ok": false, "error": format!("admin+public settle failed: {} / {}", e, e2)}))
                }
            }
        },
    }
}

#[derive(Deserialize)]
pub struct SimStartBody { pub fixture_id: String, pub duration_secs: Option<i64>, pub tick_ms: Option<i64>, pub step_min: Option<i64>, pub step_max: Option<i64> }

pub async fn sim_start(state: web::Data<AppState>, body: web::Json<SimStartBody>) -> HttpResponse {
    let fid = {
        let raw = body.fixture_id.clone();
        let s = raw.replace("%3F", "?");
        let s2 = s.split('?').next().unwrap_or("");
        let s3 = s2.split('&').next().unwrap_or("");
        s3.to_string()
    };
    let duration = body.duration_secs.unwrap_or(60).max(1);
    let tick_ms = body.tick_ms.unwrap_or(1000).max(200);
    let step_min = body.step_min.unwrap_or(2).max(1);
    let step_max = body.step_max.unwrap_or(5).max(step_min);
    let started_at = Utc::now();
    let ends_at = started_at + chrono::Duration::hours(2);
    // Ensure market exists for this fixture_id; if not, create a minimal record for simulation
    let exists = sqlx::query("SELECT 1 FROM markets WHERE CAST(market_id AS TEXT) = $1 LIMIT 1")
        .bind(&fid)
        .fetch_optional(&state.db_pool)
        .await
        .ok()
        .flatten()
        .is_some();
    if !exists {
        let parsed_id = fid.parse::<i64>().unwrap_or_else(|_| {
            // Fallback: derive numeric id from decimal digits within fid, else current timestamp
            let digits: String = fid.chars().filter(|c| c.is_ascii_digit()).collect();
            digits.parse::<i64>().unwrap_or_else(|_| Utc::now().timestamp())
        });
    let _ = sqlx::query(
        r#"INSERT INTO markets (market_id, title, option_a, option_b, start_time, end_time, status, home_name, away_name, sport, league)
                VALUES ($1, $2, 'HOME', 'AWAY', NOW(), NOW() + INTERVAL '2 hour', 'active', 'Home', 'Away', 'nba', 'NBA') ON CONFLICT DO NOTHING"#
        )
            .bind(parsed_id)
            .bind(format!("Fixture {}", fid))
            .bind(duration)
            .execute(&state.db_pool)
            .await;
    }
    let target_id_row = sqlx::query("SELECT id FROM markets WHERE CAST(market_id AS TEXT) = $1 ORDER BY id DESC LIMIT 1")
        .bind(&fid)
        .fetch_optional(&state.db_pool)
        .await
        .ok()
        .flatten();
    let mut target_id: i64 = target_id_row.and_then(|r| r.try_get::<i64, _>("id").ok()).unwrap_or(0);
    if target_id == 0 {
        let parsed_id = fid.parse::<i64>().unwrap_or_else(|_| {
            let digits: String = fid.chars().filter(|c| c.is_ascii_digit()).collect();
            digits.parse::<i64>().unwrap_or_else(|_| Utc::now().timestamp())
        });
        let _ = sqlx::query(
            r#"INSERT INTO markets (market_id, title, option_a, option_b, start_time, end_time, status, home_name, away_name, sport, league)
                VALUES ($1, $2, 'HOME', 'AWAY', NOW(), NOW() + INTERVAL '2 hour', 'active', 'Home', 'Away', 'nba', 'NBA') ON CONFLICT DO NOTHING"#
        )
            .bind(parsed_id)
            .bind(format!("Fixture {}", fid))
            .bind(duration)
            .execute(&state.db_pool)
            .await;
        let id2 = sqlx::query("SELECT id FROM markets WHERE CAST(market_id AS TEXT) = $1 ORDER BY id DESC LIMIT 1")
            .bind(&fid)
            .fetch_optional(&state.db_pool)
            .await
            .ok()
            .flatten();
        target_id = id2.and_then(|r| r.try_get::<i64, _>("id").ok()).unwrap_or(0);
    }
    let fid_num_for_where: i64 = fid.parse::<i64>().unwrap_or_else(|_| {
        let digits: String = fid.chars().filter(|c| c.is_ascii_digit()).collect();
        digits.parse::<i64>().unwrap_or(0)
    });
    let _ = sqlx::query(
        "UPDATE markets SET status = 'active', home_score = 0, away_score = 0, start_time = NOW(), end_time = NOW() + INTERVAL '2 hour', sim_started_at = NOW(), sim_ends_at = NOW() + INTERVAL '2 hour' WHERE id = (SELECT id FROM markets WHERE market_id = $1 ORDER BY id DESC LIMIT 1)"
    )
        .bind(fid_num_for_where)
        .bind(duration)
        .execute(&state.db_pool)
        .await;
    if let Some(h) = state.sim_handles.write().await.remove(&fid) { h.abort(); }
    let state_cloned = state.get_ref().clone();
    let fid_spawn = fid.clone();
    let fid_spawn_num = fid_spawn.parse::<i64>().unwrap_or(0);
    let handle = tokio::spawn(async move {
        let mut last_home = 0.0f64;
        let mut last_away = 0.0f64;
        let mut hs: i64 = 0;
        let mut as_: i64 = 0;
        // 进入循环前首帧随机化赔率，避免初始为 0
        {
            let jitter_home: f64 = rand::thread_rng().gen_range(-0.06..0.06);
            let jitter_away: f64 = rand::thread_rng().gen_range(-0.06..0.06);
            let base_home = (1.5 + jitter_home).clamp(1.5, 3.5);
            let base_away = (1.5 + jitter_away).clamp(1.5, 3.5);
            last_home = base_home;
            last_away = base_away;
            let msg_scores = serde_json::json!({"kind":"scores","fixture_id":fid_spawn,"ts":Utc::now(),"home":0,"away":0}).to_string();
            let msg_odds = serde_json::json!({"kind":"odds","fixture_id":fid_spawn,"ts":Utc::now(),"home":base_home,"away":base_away}).to_string();
            publish(&state_cloned, &fid_spawn, sse_format("update", &msg_scores)).await;
            publish(&state_cloned, &fid_spawn, sse_format("update", &msg_odds)).await;
        }
        loop {
            let now = Utc::now();
            if now >= ends_at { break; }
            let step = rand::thread_rng().gen_range(step_min..=step_max);
            let home_inc = rand::thread_rng().gen_bool(0.5);
            if home_inc { hs += step; } else { as_ += step; }
            let d = (hs - as_) as f64;
                let k = 0.08f64;
                let p_home = 1.0 / (1.0 + (-k * d).exp());
                let mut o_home = 1.0 / p_home;
                let mut o_away = 1.0 / (1.0 - p_home);
                let ema_alpha = 0.6f64;
                if last_home > 0.0 { o_home = ema_alpha * o_home + (1.0 - ema_alpha) * last_home; }
                if last_away > 0.0 { o_away = ema_alpha * o_away + (1.0 - ema_alpha) * last_away; }
                // 引入小幅随机扰动后再裁剪
                let jitter_home: f64 = rand::thread_rng().gen_range(-0.06..0.06);
                let jitter_away: f64 = rand::thread_rng().gen_range(-0.06..0.06);
                o_home = (o_home + jitter_home).clamp(1.5, 3.5);
                o_away = (o_away + jitter_away).clamp(1.5, 3.5);
                last_home = o_home;
                last_away = o_away;
            let msg_scores = serde_json::json!({"kind":"scores","fixture_id":fid_spawn,"ts":Utc::now(),"home":hs,"away":as_}).to_string();
            let msg_odds = serde_json::json!({"kind":"odds","fixture_id":fid_spawn,"ts":Utc::now(),"home":o_home,"away":o_away}).to_string();
            publish(&state_cloned, &fid_spawn, sse_format("update", &msg_scores)).await;
            publish(&state_cloned, &fid_spawn, sse_format("update", &msg_odds)).await;
            sleep(Duration::from_millis(tick_ms as u64)).await;
        }
        let _ = sqlx::query("UPDATE markets SET status = 'closed', end_time = NOW() WHERE id = (SELECT id FROM markets WHERE market_id = $1 ORDER BY id DESC LIMIT 1)")
            .bind(fid_spawn_num)
            .execute(&state_cloned.db_pool)
            .await;
        let row = sqlx::query("SELECT COALESCE(home_score,0) AS hs, COALESCE(away_score,0) AS as FROM markets WHERE id = (SELECT id FROM markets WHERE market_id = $1 ORDER BY id DESC LIMIT 1)")
            .bind(fid_spawn_num)
            .fetch_optional(&state_cloned.db_pool).await.ok().flatten();
        if let Some(r) = row {
            let hs: i64 = r.try_get("hs").unwrap_or(0);
            let as_: i64 = r.try_get("as").unwrap_or(0);
            let _ = reqwest::Client::new()
                .post(format!("http://{}/api/v1/sports/live/finish", std::env::var("SERVER_ADDR").unwrap_or_else(|_| "127.0.0.1:8080".to_string())))
            .json(&serde_json::json!({"fixture_id": fid_spawn, "home": hs, "away": as_}))
            .send().await;
        }
    });
    state.sim_handles.write().await.insert(fid.clone(), handle);
    HttpResponse::Ok().json(serde_json::json!({"ok": true}))
}

#[derive(Deserialize)]
pub struct SimStopBody { pub fixture_id: String }

pub async fn sim_stop(state: web::Data<AppState>, body: web::Json<SimStopBody>) -> HttpResponse {
    let fid = body.fixture_id.clone();
    if let Some(h) = state.sim_handles.write().await.remove(&fid) { h.abort(); }
    let fid_num = fid.parse::<i64>().unwrap_or_else(|_| {
        let digits: String = fid.chars().filter(|c| c.is_ascii_digit()).collect();
        digits.parse::<i64>().unwrap_or(0)
    });
    let _ = sqlx::query("UPDATE markets SET status = 'closed', sim_ends_at = NOW(), end_time = NOW() WHERE id = (SELECT id FROM markets WHERE market_id = $1 ORDER BY id DESC LIMIT 1)")
        .bind(fid_num)
        .execute(&state.db_pool)
        .await;
    HttpResponse::Ok().json(serde_json::json!({"ok": true}))
}
