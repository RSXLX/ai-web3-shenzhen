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
    let raw_fid = body.market_id.clone().or(body.fixture_id.clone()).unwrap_or_default();
    // 规范化 fixture_id：解析为数字去除前导零，与 view 函数保持一致
    let fid = if let Ok(num) = raw_fid.parse::<i64>() {
        num.to_string()
    } else {
        raw_fid.clone()
    };
    tracing::info!(target: "sports_live_write", "post_scores raw_fid='{}' normalized_fid='{}'", raw_fid, fid);
    let id_row = sqlx::query("SELECT id FROM markets WHERE CAST(market_id AS TEXT) = $1 OR CAST(api_match_id AS TEXT) = $1 ORDER BY id DESC LIMIT 1")
        .bind(&fid)
        .fetch_optional(&state.db_pool)
        .await
        .ok()
        .flatten();
    let target_id: i64 = id_row.and_then(|r| r.try_get::<i64, _>("id").ok()).unwrap_or(0);
    tracing::info!(target: "sports_live_write", "post_scores target_id={}", target_id);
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
    let raw_fid2 = body.market_id.clone().or(body.fixture_id.clone()).unwrap_or_default();
    // 规范化 fixture_id：解析为数字去除前导零，与 view 函数保持一致
    let fid2 = if let Ok(num) = raw_fid2.parse::<i64>() {
        num.to_string()
    } else {
        raw_fid2.clone()
    };
    let id_row = sqlx::query("SELECT id FROM markets WHERE CAST(market_id AS TEXT) = $1 OR CAST(api_match_id AS TEXT) = $1 ORDER BY id DESC LIMIT 1")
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
                VALUES ($1, date_trunc('second', NOW()), $2, $3, $4, 'sse', $5, $6, $7)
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
    
    // 触发限价单即时撮合检查（异步，不阻塞响应）
    if target_id > 0 {
        let state_clone = state.clone();
        let home_odds = body.home;
        let away_odds = body.away;
        tokio::spawn(async move {
            match_limit_orders_for_market(&state_clone, target_id, home_odds, away_odds).await;
        });
    }
    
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

    let _ = tx.send(payload);
}

pub async fn stream(state: web::Data<AppState>, query: web::Query<std::collections::HashMap<String, String>>, req: HttpRequest) -> HttpResponse {
    let raw_fixture_id = query.get("market_id").cloned().or_else(|| query.get("fixture_id").cloned()).unwrap_or_default();
    
    // Normalize ID: parse as i64 and convert back to string to remove leading zeros
    let fixture_id = if let Ok(num) = raw_fixture_id.parse::<i64>() {
        num.to_string()
    } else {
        raw_fixture_id.clone()
    };

    tracing::info!(target: "sports_live_sse_stream", "subscribe fixture_id={} raw={}", fixture_id, raw_fixture_id);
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
    let raw_fixture_id = query.get("market_id").cloned().or_else(|| query.get("fixture_id").cloned()).unwrap_or_default();
    
    // 规范化 fixture_id：解析为数字去除前导零
    let fixture_id = if let Ok(num) = raw_fixture_id.parse::<i64>() {
        num.to_string()
    } else {
        raw_fixture_id.trim().to_string()
    };

    if fixture_id.is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "ok": false,
            "error": "fixture_id_required"
        }));
    }

    tracing::info!(target: "sports_live_view", "view request: raw='{}' normalized='{}'", raw_fixture_id, fixture_id);

    // 简化查询：直接查询 markets 表，不做 JOIN
    let row = sqlx::query(
        "SELECT 
            id, market_id, api_match_id, title, option_a, option_b, 
            home_name, away_name, home_code, away_code,
            home_score, away_score,
            odds_home_bps, odds_away_bps, 
            live_odds_home_bps, live_odds_away_bps,
            status, start_time, end_time,
            sim_started_at, sim_ends_at
         FROM markets 
         WHERE market_id = $1 OR api_match_id = $1 OR CAST(market_id AS TEXT) = $2 OR CAST(api_match_id AS TEXT) = $2
         ORDER BY id DESC
         LIMIT 1"
    )
        .bind(fixture_id.parse::<i64>().unwrap_or(0))
        .bind(&fixture_id)
        .fetch_optional(&state.db_pool)
        .await;

    match row {
        Ok(Some(r)) => {
            let internal_id: i64 = r.try_get("id").unwrap_or(0);
            let market_id: i64 = r.try_get("market_id").unwrap_or(0);
            let home_score: i32 = r.try_get("home_score").unwrap_or(0);
            let away_score: i32 = r.try_get("away_score").unwrap_or(0);
            let home_name: String = r.try_get::<Option<String>, _>("home_name").ok().flatten().unwrap_or_else(|| r.try_get("option_a").unwrap_or_default());
            let away_name: String = r.try_get::<Option<String>, _>("away_name").ok().flatten().unwrap_or_else(|| r.try_get("option_b").unwrap_or_default());
            let home_code: Option<i32> = r.try_get("home_code").ok();
            let away_code: Option<i32> = r.try_get("away_code").ok();
            let odds_home_bps: i64 = r.try_get("odds_home_bps").unwrap_or(19000);
            let odds_away_bps: i64 = r.try_get("odds_away_bps").unwrap_or(19500);
            let live_odds_home_bps: i32 = r.try_get("live_odds_home_bps").unwrap_or(0);
            let live_odds_away_bps: i32 = r.try_get("live_odds_away_bps").unwrap_or(0);
            let status: String = r.try_get("status").unwrap_or_else(|_| "pending".to_string());
            let start_time: Option<chrono::DateTime<chrono::Utc>> = r.try_get("start_time").ok();
            let end_time: Option<chrono::DateTime<chrono::Utc>> = r.try_get("end_time").ok();
            let title: String = r.try_get("title").unwrap_or_else(|_| format!("{} vs {}", home_name, away_name));

            // 计算赔率
            let home_odds = if odds_home_bps > 0 { (odds_home_bps as f64) / 10000.0 } else { 1.9 };
            let away_odds = if odds_away_bps > 0 { (odds_away_bps as f64) / 10000.0 } else { 1.95 };
            let live_home_odds = (live_odds_home_bps as f64) / 10000.0;
            let live_away_odds = (live_odds_away_bps as f64) / 10000.0;

            // 状态映射
            let out_status = match status.as_str() {
                "active" => "live",
                "pending" => "pre", 
                "settled" | "cancelled" | "closed" => "final",
                s => s
            };

            tracing::info!(target: "sports_live_view", "found market_id={} home_score={} away_score={} status={}", market_id, home_score, away_score, status);

            HttpResponse::Ok().json(serde_json::json!({
                "ok": true,
                "id": internal_id,
                "fixture_id": market_id.to_string(),
                "market_id": market_id.to_string(),
                "title": title,
                "homeTeam": home_name,
                "awayTeam": away_name,
                "homeCode": home_code,
                "awayCode": away_code,
                "homeTeamId": home_code,
                "awayTeamId": away_code,
                "homeScore": home_score,
                "awayScore": away_score,
                "status": out_status,
                "settlementStatus": status,
                "odds": { "home": home_odds, "away": away_odds },
                "preOdds": { "home": home_odds, "away": away_odds },
                "liveOdds": { "home": live_home_odds, "away": live_away_odds },
                "kickoff_time": start_time,
                "end_time": end_time,
                "teams": { "home": {"name": home_name}, "away": {"name": away_name} }
            }))
        }
        Ok(None) => {
            tracing::warn!(target: "sports_live_view", "not found: fixture_id='{}'", fixture_id);
            HttpResponse::NotFound().json(serde_json::json!({
                "ok": false,
                "error": "fixture_not_found",
                "fixture_id": fixture_id
            }))
        }
        Err(e) => {
            tracing::error!(target: "sports_live_view", "db error: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "ok": false,
                "error": e.to_string()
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
                            
                            // 推送比赛结束状态到 WebSocket
                            let winner = if body.home > body.away { "home" } else { "away" };
                            let final_msg = serde_json::json!({
                                "kind": "status",
                                "status": "final",
                                "winner": winner,
                                "home_score": body.home,
                                "away_score": body.away,
                                "settled_at": Utc::now().timestamp()
                            });
                            {
                                let channels = state.live_channels.read().await;
                                if let Some(tx) = channels.get(&fid) {
                                    let _ = tx.send(final_msg.to_string());
                                    tracing::info!(target: "sports_live_finish", "Sent final status to WebSocket for fixture {}", fid);
                                }
                            }
                            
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
pub struct SimStartBody { pub fixture_id: String, pub duration_secs: Option<i64>, pub tick_ms: Option<i64>, pub step_min: Option<i64>, pub step_max: Option<i64>, pub jitter: Option<f64> }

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
    let jitter_limit = body.jitter.unwrap_or(0.06).max(0.0);
    let started_at = Utc::now();
    let ends_at = started_at + chrono::Duration::seconds(duration);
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
                VALUES ($1, $2, 'HOME', 'AWAY', $3, $4, 'active', 'Home', 'Away', 'nba', 'NBA') ON CONFLICT DO NOTHING"#
        )
            .bind(parsed_id)
            .bind(format!("Fixture {}", fid))
            .bind(started_at)
            .bind(ends_at)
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
                VALUES ($1, $2, 'HOME', 'AWAY', $3, $4, 'active', 'Home', 'Away', 'nba', 'NBA') ON CONFLICT DO NOTHING"#
        )
            .bind(parsed_id)
            .bind(format!("Fixture {}", fid))
            .bind(started_at)
            .bind(ends_at)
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
        "UPDATE markets SET status = 'active', home_score = 0, away_score = 0, start_time = $2, end_time = $3, sim_started_at = $4, sim_ends_at = $5 WHERE id = (SELECT id FROM markets WHERE market_id = $1 ORDER BY id DESC LIMIT 1)"
    )
        .bind(fid_num_for_where)
        .bind(started_at)
        .bind(ends_at)
        .bind(started_at)
        .bind(ends_at)
        .execute(&state.db_pool)
        .await;
    
    // === 链上创建市场（如果启用了链上功能） ===
    let onchain_enabled = std::env::var("ONCHAIN_ETH_ENABLED")
        .map(|v| v.to_lowercase() == "true")
        .unwrap_or(false);
    let contract_addr = std::env::var("CONTRACT_ADDRESS").ok();
    
    if onchain_enabled && contract_addr.is_some() {
        tracing::info!(target: "kmarket_backend", "[sim_start] Creating market on-chain for market_id={}", fid_num_for_where);
        
        // 调用链上 createMarket
        match crate::onchain::eth::EthSettlementService::from_env().await {
            Ok(eth_service) => {
                let gas_limit = ethers::core::types::U256::from_dec_str(
                    &std::env::var("GAS_LIMIT").unwrap_or_else(|_| "500000".to_string())
                ).unwrap_or(ethers::core::types::U256::from(500000));
                let gas_price = ethers::core::types::U256::from_dec_str(
                    &std::env::var("MAX_GAS_PRICE").unwrap_or_else(|_| "20000000000".to_string())
                ).unwrap_or(ethers::core::types::U256::from(20000000000u64));
                
                let start_ts = ethers::core::types::U256::from(started_at.timestamp() as u64);
                let end_ts = ethers::core::types::U256::from(ends_at.timestamp() as u64);
                
                match eth_service.create_market(
                    format!("Fixture {}", fid),
                    format!("Simulation market for fixture {}", fid),
                    "Home".to_string(),
                    "Away".to_string(),
                    start_ts,
                    end_ts,
                    gas_limit,
                    gas_price,
                ).await {
                    Ok(receipt) => {
                        tracing::info!(target: "kmarket_backend", 
                            "[sim_start] On-chain market created: tx_hash={}, chain_market_id={}", 
                            receipt.tx_hash, receipt.market_id);
                        
                        // 显式激活市场 (Pending -> Active)
                        tracing::info!(target: "kmarket_backend", "[sim_start] Activating market {}...", receipt.market_id);
                        match eth_service.update_market_status(
                            ethers::core::types::U256::from(receipt.market_id), 
                            crate::onchain::eth::MarketStatus::Active,
                            gas_limit,
                            gas_price
                        ).await {
                            Ok(act_receipt) => {
                                tracing::info!(target: "kmarket_backend", "[sim_start] Market activated! tx_hash={:?}", act_receipt.transaction_hash);
                            }
                            Err(e) => {
                                tracing::error!(target: "kmarket_backend", "[sim_start] Failed to activate market: {}", e);
                                // 返回500，终止流程
                                 return HttpResponse::InternalServerError().json(serde_json::json!({
                                    "ok": false,
                                    "error": format!("Failed to activate on-chain market: {}", e)
                                }));
                            }
                        }

                        // 更新数据库中的链上市场ID
                        match sqlx::query(
                            "UPDATE markets SET onchain_market_id = $1, tx_hash = $2 WHERE market_id = $3"
                        )
                        .bind(receipt.market_id as i64)
                        .bind(&receipt.tx_hash)
                        .bind(fid_num_for_where)
                        .execute(&state.db_pool)
                        .await {
                            Ok(res) => {
                                tracing::info!(target: "kmarket_backend", 
                                    "[sim_start] Updated market db: rows_affected={}, market_id={}, onchain_id={}", 
                                    res.rows_affected(), fid_num_for_where, receipt.market_id);
                                if res.rows_affected() == 0 {
                                    tracing::warn!(target: "kmarket_backend", 
                                        "[sim_start] ⚠️ No database row found for market_id={}. Onchain ID not saved!", fid_num_for_where);
                                }
                            },
                            Err(e) => {
                                tracing::error!(target: "kmarket_backend", 
                                    "[sim_start] ❌ Failed to update market db: {}", e);
                            }
                        }

                        // 强制消耗一个 Nonce: 先同步确保基准正确，再+1
                        let relayer_addr = eth_service.address();
                        match state.nonce_manager.sync_from_chain(relayer_addr).await {
                            Ok(synced_nonce) => {
                                tracing::info!(target: "kmarket_backend", "[sim_start] Synced nonce from chain: {}", synced_nonce);
                                match state.nonce_manager.get_next_nonce(relayer_addr).await {
                                    Ok(n) => tracing::info!(target: "kmarket_backend", "[sim_start] Manually incremented nonce from {} to trigger update", n),
                                    Err(e) => tracing::error!(target: "kmarket_backend", "[sim_start] Failed to increment nonce: {}", e),
                                }
                            },
                            Err(e) => tracing::error!(target: "kmarket_backend", "[sim_start] Failed to sync nonce: {}", e),
                        }
                    }
                    Err(e) => {
                        tracing::error!(target: "kmarket_backend", 
                            "[sim_start] Failed to create on-chain market: {}", e);
                        return HttpResponse::InternalServerError().json(serde_json::json!({
                            "ok": false,
                            "error": format!("Failed to create on-chain market: {}", e)
                        }));
                    }
                }
            }
            Err(e) => {
                tracing::error!(target: "kmarket_backend", 
                    "[sim_start] Failed to init EthSettlementService: {}", e);
                return HttpResponse::InternalServerError().json(serde_json::json!({
                    "ok": false,
                    "error": format!("Failed to init EthSettlementService: {}", e)
                }));
            }
        }
    } else {
        tracing::error!(target: "kmarket_backend", 
            "[sim_start] ❌ Skipping on-chain market creation! Conditions failed: ONCHAIN_ETH_ENABLED={} (raw={:?}), CONTRACT_ADDRESS={:?}", 
            onchain_enabled, std::env::var("ONCHAIN_ETH_ENABLED"), contract_addr);
    }
    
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
            let jitter_home: f64 = rand::thread_rng().gen_range(-jitter_limit..jitter_limit);
            let jitter_away: f64 = rand::thread_rng().gen_range(-jitter_limit..jitter_limit);
            let base_home = (1.9 + jitter_home).clamp(1.1, 10.0);
            let base_away = (1.9 + jitter_away).clamp(1.1, 10.0);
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
                let jitter_home: f64 = rand::thread_rng().gen_range(-jitter_limit..jitter_limit);
                let jitter_away: f64 = rand::thread_rng().gen_range(-jitter_limit..jitter_limit);
                o_home = (o_home + jitter_home).clamp(1.1, 10.0);
                o_away = (o_away + jitter_away).clamp(1.1, 10.0);
                last_home = o_home;
                last_away = o_away;
            let msg_scores = serde_json::json!({"kind":"scores","fixture_id":fid_spawn,"ts":Utc::now(),"home":hs,"away":as_}).to_string();
            let msg_odds = serde_json::json!({"kind":"odds","fixture_id":fid_spawn,"ts":Utc::now(),"home":o_home,"away":o_away}).to_string();
            publish(&state_cloned, &fid_spawn, sse_format("update", &msg_scores)).await;
            publish(&state_cloned, &fid_spawn, sse_format("update", &msg_odds)).await;

            // Persist to DB: odds_ticks
            let _ = sqlx::query(
                "INSERT INTO odds_ticks (match_id, ts, home_odds, away_odds, source) VALUES ($1, $2, $3, $4, 'sim') ON CONFLICT DO NOTHING"
            )
            .bind(&fid_spawn)
            .bind(Utc::now())
            .bind(o_home)
            .bind(o_away)
            .execute(&state_cloned.db_pool)
            .await;

            // Update markets table
            let _ = sqlx::query(
                "UPDATE markets SET home_score = $2, away_score = $3, live_odds_home_bps = $4, live_odds_away_bps = $5, live_odds_updated_at = NOW(), updated_at = NOW() WHERE id = (SELECT id FROM markets WHERE market_id = $1 ORDER BY id DESC LIMIT 1)"
            )
            .bind(fid_spawn_num)
            .bind(hs)
            .bind(as_)
            .bind((o_home * 10000.0) as i32)
            .bind((o_away * 10000.0) as i32)
            .execute(&state_cloned.db_pool)
            .await;

            // Match limit orders
            let target_id_row = sqlx::query("SELECT id FROM markets WHERE market_id = $1 ORDER BY id DESC LIMIT 1")
                .bind(fid_spawn_num)
                .fetch_optional(&state_cloned.db_pool)
                .await
                .unwrap_or(None);
            if let Some(r) = target_id_row {
                 let tid: i64 = r.try_get("id").unwrap_or(0);
                 match_limit_orders_for_market(&state_cloned, tid, o_home, o_away).await;
            }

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
    
    // 保障措施：在结束前确保 live_odds 有值
    tracing::info!(target: "sim_stop", "Ensuring live_odds snapshot for fixture_id={}", fid);
    let _ = sqlx::query(
        r#"UPDATE markets 
           SET live_odds_home_bps = COALESCE(live_odds_home_bps, odds_home_bps),
               live_odds_away_bps = COALESCE(live_odds_away_bps, odds_away_bps),
               live_odds_updated_at = COALESCE(live_odds_updated_at, NOW())
           WHERE id = (SELECT id FROM markets WHERE market_id = $1 ORDER BY id DESC LIMIT 1)
             AND (live_odds_home_bps IS NULL OR live_odds_home_bps = 0)"#
    )
    .bind(fid_num)
    .execute(&state.db_pool)
    .await;
    
    // 更新市场状态为 closed
    let _ = sqlx::query("UPDATE markets SET status = 'closed', sim_ends_at = NOW(), end_time = NOW() WHERE id = (SELECT id FROM markets WHERE market_id = $1 ORDER BY id DESC LIMIT 1)")
        .bind(fid_num)
        .execute(&state.db_pool)
        .await;

    // 结算该市场的所有订单
    let db_market_id = sqlx::query_scalar::<_, i64>(
        "SELECT id FROM markets WHERE market_id = $1 ORDER BY id DESC LIMIT 1"
    )
    .bind(fid_num)
    .fetch_optional(&state.db_pool)
    .await
    .ok()
    .flatten();
    
    if let Some(market_id) = db_market_id {
        // 获取最终比分确定胜方
        let scores = sqlx::query("SELECT home_score, away_score FROM markets WHERE id = $1")
            .bind(market_id)
            .fetch_optional(&state.db_pool)
            .await;
        
        if let Ok(Some(row)) = scores {
            let home: i32 = row.try_get("home_score").unwrap_or(0);
            let away: i32 = row.try_get("away_score").unwrap_or(0);
            
            // 确定胜方: 0=Home胜, 1=Away胜, -1=平局
            let winning_option: i16 = if home > away { 0 } else if away > home { 1 } else { -1 };
            
            // 调用结算方法
            let order_repo = crate::repository::order_repo::OrderRepository::new(state.db_pool.clone());
            let _ = order_repo.settle_orders_by_market(market_id, winning_option).await;
            
            tracing::info!("Market {} settled, winning_option={}", market_id, winning_option);
        }
    }
    HttpResponse::Ok().json(serde_json::json!({"ok": true}))
}

/// 针对特定市场即时撮合限价单
/// 当赔率更新时调用，比定时扫描更快响应
async fn match_limit_orders_for_market(
    state: &AppState,
    market_id: i64,
    home_odds: f64,
    away_odds: f64,
) {
    // 查询该市场所有待成交的限价单
    let limit_orders = match sqlx::query(
        r#"
        SELECT o.id, o.order_id, o.user_id, o.market_id, 
               o.amount::TEXT as amount, o.odds::TEXT as odds, 
               o.option, o.signature, o.limit_odds
        FROM orders o
        WHERE o.market_id = $1
          AND o.order_type = 'limit'
          AND o.filled_at IS NULL
          AND (o.limit_expires_at IS NULL OR o.limit_expires_at > NOW())
        "#
    )
    .bind(market_id)
    .fetch_all(&state.db_pool)
    .await {
        Ok(rows) => rows,
        Err(e) => {
            tracing::error!("match_limit_orders_for_market: fetch failed: {}", e);
            return;
        }
    };
    
    if limit_orders.is_empty() {
        return;
    }
    
    tracing::info!(
        "match_limit_orders_for_market: checking {} orders for market {} (odds: {:.2}/{:.2})",
        limit_orders.len(), market_id, home_odds, away_odds
    );
    
    for row in limit_orders {
        let id: i64 = row.try_get("id").unwrap_or(0);
        let order_id: i64 = row.try_get("order_id").unwrap_or(0);
        let option: i16 = row.try_get("option").unwrap_or(0);
        let limit_odds: Option<f64> = row.try_get("limit_odds").ok();
        
        let Some(target_odds) = limit_odds else {
            continue;
        };
        
        // 获取对应选项的当前赔率
        // option: 1 = 主队 (Home), 2 = 客队 (Away)
        let current_odds = if option == 1 { home_odds } else { away_odds };
        
        // 判断是否达到目标赔率
        // 对于博彩：赔率上涨意味着该方获胜概率降低，用户期望赔率上涨后下注更有利
        if current_odds >= target_odds {
            tracing::info!(
                "Limit order {} matched: current {:.2} >= target {:.2}",
                order_id, current_odds, target_odds
            );
            
            // 更新订单状态
            let update_result = sqlx::query(
                r#"UPDATE orders 
                   SET validated_odds = $1,
                       filled_at = NOW(),
                       updated_at = NOW()
                   WHERE id = $2 AND filled_at IS NULL"#
            )
            .bind(current_odds)
            .bind(id)
            .execute(&state.db_pool)
            .await;
            
            match update_result {
                Ok(result) if result.rows_affected() > 0 => {
                    tracing::info!("Limit order {} status updated to filled", order_id);
                    // 注意：实际上链操作由 limit_order_daemon 处理
                    // 这里只是快速更新状态，避免重复撮合
                }
                Ok(_) => {
                    tracing::debug!("Order {} already matched by another process", order_id);
                }
                Err(e) => {
                    tracing::error!("Failed to update order {} status: {}", order_id, e);
                }
            }
        }
    }
}

// ============================================
// WebSocket 客户端命令处理
// ============================================

/// WebSocket 客户端命令结构
#[derive(Deserialize, Debug)]
struct WsClientCommand {
    r#type: String,
    #[serde(default)]
    include_history: Option<bool>,
    #[serde(default)]
    history_limit: Option<i64>,
    #[serde(default)]
    since: Option<String>,
}

/// 获取全量历史赔率数据（用于 WebSocket subscribe 命令）
async fn fetch_ws_odds_history(pool: &sqlx::PgPool, market_id: &str) -> Vec<serde_json::Value> {
    // 全量返回历史数据（比赛时间短，不需要 limit）
    let rows = sqlx::query(
        r#"SELECT ts, home_odds, away_odds, period, clock_seconds 
           FROM public.odds_ticks 
           WHERE match_id = $1 
           ORDER BY ts ASC"#
    )
    .bind(market_id)
    .fetch_all(pool)
    .await;
    
    match rows {
        Ok(list) => {
            list.iter().map(|r| {
                let ts: chrono::DateTime<chrono::Utc> = r.try_get("ts").unwrap_or(chrono::Utc::now());
                let home: f64 = r.try_get("home_odds").unwrap_or(0.0);
                let away: f64 = r.try_get("away_odds").unwrap_or(0.0);
                let period: Option<i32> = r.try_get("period").ok();
                let clock: Option<i32> = r.try_get("clock_seconds").ok();
                serde_json::json!({
                    "ts": ts,
                    "home": home,
                    "away": away,
                    "period": period,
                    "clock": clock
                })
            }).collect()
        }
        Err(e) => {
            tracing::error!(target: "ws_stream", "Failed to fetch history: {}", e);
            vec![]
        }
    }
}

/// 获取指定时间之后的增量历史数据（用于断线重连）
async fn fetch_ws_odds_since(pool: &sqlx::PgPool, market_id: &str, since: &str) -> Vec<serde_json::Value> {
    let since_dt = since.parse::<chrono::DateTime<chrono::Utc>>().ok();
    
    let rows = if let Some(dt) = since_dt {
        sqlx::query(
            r#"SELECT ts, home_odds, away_odds, period, clock_seconds 
               FROM public.odds_ticks 
               WHERE match_id = $1 AND ts > $2
               ORDER BY ts ASC"#
        )
        .bind(market_id)
        .bind(dt)
        .fetch_all(pool)
        .await
    } else {
        // 如果时间解析失败，返回空
        return vec![];
    };
    
    match rows {
        Ok(list) => {
            list.iter().map(|r| {
                let ts: chrono::DateTime<chrono::Utc> = r.try_get("ts").unwrap_or(chrono::Utc::now());
                let home: f64 = r.try_get("home_odds").unwrap_or(0.0);
                let away: f64 = r.try_get("away_odds").unwrap_or(0.0);
                let period: Option<i32> = r.try_get("period").ok();
                let clock: Option<i32> = r.try_get("clock_seconds").ok();
                serde_json::json!({
                    "ts": ts,
                    "home": home,
                    "away": away,
                    "period": period,
                    "clock": clock
                })
            }).collect()
        }
        Err(e) => {
            tracing::error!(target: "ws_stream", "Failed to fetch history since {}: {}", since, e);
            vec![]
        }
    }
}

// ============================================
// WebSocket 实时推送端点
// ============================================


/// WebSocket实时推送端点
/// 替代SSE，提供更可靠的实时数据推送
pub async fn ws_stream(
    req: HttpRequest,
    body: web::Payload,
    state: web::Data<AppState>,
    query: web::Query<std::collections::HashMap<String, String>>,
) -> Result<HttpResponse, actix_web::Error> {
    let raw_market_id = query.get("market_id").cloned().unwrap_or_default();
    
    // 规范化market_id
    let market_id = if let Ok(num) = raw_market_id.parse::<i64>() {
        num.to_string()
    } else {
        raw_market_id.clone()
    };
    
    tracing::info!(target: "ws_stream", "WebSocket connection request for market_id={}", market_id);
    
    // 升级到WebSocket
    let (response, mut session, mut msg_stream) = actix_ws::handle(&req, body)?;
    
    // 订阅广播频道
    let rx = {
        let mut map = state.live_channels.write().await;
        let tx = map.entry(market_id.clone()).or_insert_with(|| {
            tokio::sync::broadcast::channel::<String>(1024).0.clone()
        });
        tx.subscribe()
    };
    
    let market_id_clone = market_id.clone();
    let db_pool = state.db_pool.clone();
    
    // Spawn WebSocket handler task
    actix_web::rt::spawn(async move {
        let mut rx = rx;
        let pool = db_pool;
        
        // 发送连接成功消息
        let connected_msg = serde_json::json!({
            "kind": "status",
            "status": "connected",
            "market_id": market_id_clone
        }).to_string();
        
        if let Err(e) = session.text(connected_msg).await {
            tracing::error!(target: "ws_stream", "Failed to send connected message: {}", e);
            return;
        }
        
        tracing::info!(target: "ws_stream", "WebSocket connected for market_id={}", market_id_clone);
        
        loop {
            tokio::select! {
                // 从广播频道接收消息并发送给客户端
                result = rx.recv() => {
                    match result {
                        Ok(payload) => {
                            // SSE格式消息需要解析出实际数据
                            // payload格式: "event: update\ndata: {...}\n\n"
                            let data = if payload.contains("data: ") {
                                payload.lines()
                                    .find(|l| l.starts_with("data: "))
                                    .map(|l| l.trim_start_matches("data: "))
                                    .unwrap_or(&payload)
                            } else {
                                &payload
                            };
                            
                            if let Err(e) = session.text(data.to_string()).await {
                                tracing::error!(target: "ws_stream", "Failed to send message: {}", e);
                                break;
                            }
                        }
                        Err(tokio::sync::broadcast::error::RecvError::Lagged(n)) => {
                            tracing::warn!(target: "ws_stream", "Lagged {} messages", n);
                        }
                        Err(tokio::sync::broadcast::error::RecvError::Closed) => {
                            tracing::info!(target: "ws_stream", "Broadcast channel closed");
                            break;
                        }
                    }
                }
                // 处理来自客户端的消息（如心跳）
                msg = msg_stream.recv() => {
                    match msg {
                        Some(Ok(actix_ws::Message::Ping(bytes))) => {
                            if let Err(e) = session.pong(&bytes).await {
                                tracing::error!(target: "ws_stream", "Failed to send pong: {}", e);
                                break;
                            }
                        }
                        Some(Ok(actix_ws::Message::Pong(_))) => {
                            // 心跳响应，忽略
                        }
                        Some(Ok(actix_ws::Message::Text(text))) => {
                            // 解析客户端命令
                            tracing::debug!(target: "ws_stream", "Received text: {}", text);
                            
                            if let Ok(cmd) = serde_json::from_str::<WsClientCommand>(&text) {
                                match cmd.r#type.as_str() {
                                    "subscribe" => {
                                        tracing::info!(target: "ws_stream", "Processing subscribe command for market_id={}", market_id_clone);
                                        
                                        // 获取全量历史数据（比赛时间短，不需要limit）
                                        if cmd.include_history.unwrap_or(true) {
                                            let history = fetch_ws_odds_history(&pool, &market_id_clone).await;
                                            let history_msg = serde_json::json!({
                                                "kind": "history",
                                                "market_id": market_id_clone,
                                                "series": history,
                                                "count": history.len()
                                            });
                                            
                                            if let Err(e) = session.text(history_msg.to_string()).await {
                                                tracing::error!(target: "ws_stream", "Failed to send history: {}", e);
                                                break;
                                            }
                                            tracing::info!(target: "ws_stream", "Sent {} history points for market_id={}", history.len(), market_id_clone);
                                        }
                                        
                                        // 发送订阅成功确认
                                        let subscribed_msg = serde_json::json!({
                                            "kind": "status",
                                            "status": "subscribed",
                                            "market_id": market_id_clone
                                        });
                                        if let Err(e) = session.text(subscribed_msg.to_string()).await {
                                            tracing::error!(target: "ws_stream", "Failed to send subscribed status: {}", e);
                                            break;
                                        }
                                    }
                                    "subscribe_since" => {
                                        // 断线重连：增量历史数据
                                        if let Some(since) = cmd.since {
                                            tracing::info!(target: "ws_stream", "Processing subscribe_since for market_id={}, since={}", market_id_clone, since);
                                            
                                            let history = fetch_ws_odds_since(&pool, &market_id_clone, &since).await;
                                            let history_msg = serde_json::json!({
                                                "kind": "history",
                                                "market_id": market_id_clone,
                                                "series": history,
                                                "count": history.len(),
                                                "incremental": true
                                            });
                                            
                                            if let Err(e) = session.text(history_msg.to_string()).await {
                                                tracing::error!(target: "ws_stream", "Failed to send incremental history: {}", e);
                                                break;
                                            }
                                            tracing::info!(target: "ws_stream", "Sent {} incremental history points for market_id={}", history.len(), market_id_clone);
                                        }
                                        
                                        // 发送订阅成功确认
                                        let subscribed_msg = serde_json::json!({
                                            "kind": "status",
                                            "status": "subscribed",
                                            "market_id": market_id_clone
                                        });
                                        let _ = session.text(subscribed_msg.to_string()).await;
                                    }
                                    "ping" => {
                                        // 应用层心跳
                                        let pong_msg = serde_json::json!({"kind": "pong"});
                                        let _ = session.text(pong_msg.to_string()).await;
                                    }
                                    _ => {
                                        tracing::debug!(target: "ws_stream", "Unknown command type: {}", cmd.r#type);
                                    }
                                }
                            }
                        }
                        Some(Ok(actix_ws::Message::Close(_))) => {
                            tracing::info!(target: "ws_stream", "Client closed connection");
                            break;
                        }
                        Some(Err(e)) => {
                            tracing::error!(target: "ws_stream", "WebSocket error: {}", e);
                            break;
                        }
                        None => {
                            tracing::info!(target: "ws_stream", "Message stream ended");
                            break;
                        }
                        _ => {}
                    }
                }
            }
        }
        
        tracing::info!(target: "ws_stream", "WebSocket disconnected for market_id={}", market_id_clone);
        let _ = session.close(None).await;
    });
    
    Ok(response)
}
