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
pub struct ScoresBody { pub fixture_id: Option<String>, pub market_id: Option<String>, pub ts: i64, pub home: i32, pub away: i32 }
#[derive(Deserialize)]
pub struct OddsBody { pub fixture_id: Option<String>, pub market_id: Option<String>, pub ts: i64, pub home: f64, pub away: f64, pub draw: Option<f64> }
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
            "UPDATE markets SET home_score = COALESCE(home_score,0) + $2, away_score = COALESCE(away_score,0) + $3, updated_at = NOW() WHERE id = $1"
        )
            .bind(target_id)
            .bind(body.home)
            .bind(body.away)
            .execute(&state.db_pool)
            .await;
        if let Ok(done) = up { tracing::info!(target: "sports_live_write", "scores_update id={} rows={} home_inc={} away_inc={}", target_id, done.rows_affected(), body.home, body.away); }
    }
    let msg = serde_json::json!({ "kind": "scores", "fixture_id": fid, "ts": body.ts, "home": body.home, "away": body.away }).to_string();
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
        let up = sqlx::query(
            "UPDATE markets SET live_odds_home_bps = ROUND($2 * 10000)::INT, live_odds_away_bps = ROUND($3 * 10000)::INT, live_odds_updated_at = NOW(), updated_at = NOW() WHERE id = $1"
        )
            .bind(target_id)
            .bind(body.home)
            .bind(body.away)
            .execute(&state.db_pool)
            .await;
        if let Ok(done) = up { tracing::info!(target: "sports_live_write", "odds_update id={} rows={} home={:.4} away={:.4}", target_id, done.rows_affected(), body.home, body.away); }

        let _ = ensure_odds_ts_table(&state).await;
        let _ = sqlx::query(
            r#"INSERT INTO market_odds_ts (market_id, ts_sec, home_bps, away_bps, source)
                VALUES ($1, date_trunc('second', NOW()), ROUND($2 * 10000)::INT, ROUND($3 * 10000)::INT, 'live')
                ON CONFLICT (market_id, ts_sec)
                DO UPDATE SET home_bps = EXCLUDED.home_bps, away_bps = EXCLUDED.away_bps, source = EXCLUDED.source"#
        )
            .bind(target_id)
            .bind(body.home)
            .bind(body.away)
            .execute(&state.db_pool)
            .await;
    }

    // Broadcast SSE update to listeners
    let fid = body.market_id.clone().or(body.fixture_id.clone()).unwrap_or_default();
    let msg = serde_json::json!({ "kind": "odds", "fixture_id": fid, "ts": body.ts, "home": body.home, "away": body.away, "draw": body.draw }).to_string();
    publish(&state, &fid, sse_format("update", &msg)).await;
    HttpResponse::Ok().json(serde_json::json!({"ok": true}))
}

async fn ensure_odds_ts_table(state: &AppState) -> Result<(), sqlx::Error> {
    let _ = sqlx::query(
        r#"CREATE TABLE IF NOT EXISTS market_odds_ts (
            market_id BIGINT NOT NULL,
            ts_sec TIMESTAMPTZ NOT NULL,
            home_bps INT NOT NULL,
            away_bps INT NOT NULL,
            source VARCHAR(16) DEFAULT 'live',
            PRIMARY KEY (market_id, ts_sec)
        )"#
    ).execute(&state.db_pool).await?;
    let _ = sqlx::query(
        "CREATE INDEX IF NOT EXISTS idx_market_odds_ts_mkt_ts ON market_odds_ts (market_id, ts_sec DESC)"
    ).execute(&state.db_pool).await?;
    Ok(())
}

pub async fn get_history_odds(state: web::Data<AppState>, query: web::Query<std::collections::HashMap<String, String>>) -> HttpResponse {
    let fixture_id = query.get("market_id").cloned().or_else(|| query.get("fixture_id").cloned()).unwrap_or_default();
    if fixture_id.is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({"ok": false, "error": "fixture_id_required"}));
    }
    let _ = ensure_odds_ts_table(&state).await;
    let fid = {
        let s = fixture_id.replace("%3F", "?");
        let s2 = s.split('?').next().unwrap_or("");
        let s3 = s2.split('&').next().unwrap_or("");
        s3.to_string()
    };
    let row = sqlx::query("SELECT id, start_time, end_time FROM markets WHERE CAST(market_id AS TEXT) = $1 ORDER BY id DESC LIMIT 1")
        .bind(&fid)
        .fetch_optional(&state.db_pool)
        .await;
    let Ok(opt) = row else { return HttpResponse::InternalServerError().json(serde_json::json!({"ok": false, "error": "db_error"})); };
    let Some(r) = opt else { return HttpResponse::NotFound().json(serde_json::json!({"ok": false, "error": "fixture_not_found"})); };
    let internal_id: i64 = r.try_get("id").unwrap_or(0);
    let start_time: Option<chrono::DateTime<chrono::Utc>> = r.try_get("start_time").ok();
    let end_time: Option<chrono::DateTime<chrono::Utc>> = r.try_get("end_time").ok();

    let from_q = query.get("from").cloned();
    let to_q = query.get("to").cloned();
    let limit_q: i64 = query.get("limit").and_then(|v| v.parse::<i64>().ok()).unwrap_or(10_000).clamp(100, 100_000);

    let from_ts: Option<DateTime<ChronoUtc>> = from_q.and_then(|s| s.parse::<DateTime<ChronoUtc>>().ok());
    let to_ts: Option<DateTime<ChronoUtc>> = to_q.and_then(|s| s.parse::<DateTime<ChronoUtc>>().ok());

    let mut sql = String::from("SELECT ts_sec, home_bps, away_bps FROM market_odds_ts WHERE market_id = $1");
    let mut idx = 2;
    if from_ts.is_some() { sql.push_str(&format!(" AND ts_sec >= ${}", idx)); idx += 1; }
    if to_ts.is_some() { sql.push_str(&format!(" AND ts_sec <= ${}", idx)); idx += 1; }
    sql.push_str(" ORDER BY ts_sec ASC LIMIT $");
    sql.push_str(&idx.to_string());

    let mut q = sqlx::query(&sql).bind(internal_id);
    if let Some(ft) = from_ts { q = q.bind(ft); }
    if let Some(tt) = to_ts { q = q.bind(tt); }
    q = q.bind(limit_q);
    let rows = q.fetch_all(&state.db_pool).await;
    match rows {
        Ok(list) => {
            let mut series: Vec<serde_json::Value> = Vec::with_capacity(list.len());
            for r in list {
                let ts: chrono::DateTime<chrono::Utc> = r.try_get("ts_sec").unwrap_or(chrono::Utc::now());
                let hb: i64 = r.try_get("home_bps").unwrap_or(0);
                let ab: i64 = r.try_get("away_bps").unwrap_or(0);
                series.push(serde_json::json!({
                    "ts": ts,
                    "home": (hb as f64)/10000.0,
                    "away": (ab as f64)/10000.0
                }));
            }
            HttpResponse::Ok().json(serde_json::json!({
                "ok": true,
                "fixture_id": fid,
                "market_id": fid,
                "start_time": start_time,
                "end_time": end_time,
                "series": series
            }))
        },
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({"ok": false, "error": e.to_string()}))
    }
}

pub async fn get_odds_ticks_history(state: web::Data<AppState>, query: web::Query<std::collections::HashMap<String, String>>) -> HttpResponse {
    let fixture_id = query.get("match_id").cloned().or_else(|| query.get("market_id").cloned()).unwrap_or_default();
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

    let mut sql = String::from("SELECT ts, home_odds, away_odds, liquidation FROM odds_ticks WHERE match_id = $1");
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
    let fixture_id = query.get("match_id").cloned().or_else(|| query.get("market_id").cloned()).unwrap_or_default();
    if fixture_id.is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({"ok": false, "error": "match_id_required"}));
    }
    let fid = {
        let s = fixture_id.replace("%3F", "?");
        let s2 = s.split('?').next().unwrap_or("");
        let s3 = s2.split('&').next().unwrap_or("");
        s3.to_string()
    };
    let row = sqlx::query("SELECT ts, home_odds, away_odds, liquidation FROM odds_ticks WHERE match_id = $1 ORDER BY ts DESC LIMIT 1")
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
    let fixture_id = query.get("market_id").cloned().or_else(|| query.get("fixture_id").cloned()).unwrap_or_default();
    let fixture_id = {
        let s = fixture_id.replace("%3F", "?");
        let s2 = s.split('?').next().unwrap_or("");
        let s3 = s2.split('&').next().unwrap_or("");
        s3.to_string()
    };
    let is_dev = std::env::var("APP_DEBUG").unwrap_or_else(|_| "false".to_string()) == "true";
    if is_dev { tracing::info!(target: "sports_live_view", "request fixture_id={}", fixture_id); }
    if fixture_id.is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({"ok": false, "error": "fixture_id_required"}));
    }
    let row = sqlx::query(
        "SELECT id, market_id, title, home_name, away_name, home_code, away_code, odds_home_bps, odds_away_bps, status, start_time, end_time,
                COALESCE(home_score,0) AS home_score,
                COALESCE(away_score,0) AS away_score,
                COALESCE(NULLIF(live_odds_home_bps,0), odds_home_bps) AS live_odds_home_bps,
                COALESCE(NULLIF(live_odds_away_bps,0), odds_away_bps) AS live_odds_away_bps,
                sim_started_at, sim_ends_at
         FROM markets
         WHERE CAST(market_id AS TEXT) = $1
         ORDER BY (sim_started_at IS NOT NULL AND NOW() BETWEEN sim_started_at AND sim_ends_at) DESC,
                  sim_started_at DESC NULLS LAST,
                  id DESC
         LIMIT 1"
    )
        .bind(&fixture_id)
        .fetch_optional(&state.db_pool)
        .await;
    match row {
        Ok(Some(r)) => {
            let id_sel: i64 = r.try_get("id").unwrap_or(0);
            let title: String = r.try_get("title").unwrap_or_else(|_| "Fixture".to_string());
            let home_name: String = r.try_get("home_name").unwrap_or_else(|_| "Home".to_string());
            let away_name: String = r.try_get("away_name").unwrap_or_else(|_| "Away".to_string());
            let home_code: Option<i32> = r.try_get("home_code").ok();
            let away_code: Option<i32> = r.try_get("away_code").ok();
            let odds_home_bps: i64 = r.try_get("odds_home_bps").unwrap_or(0);
            let odds_away_bps: i64 = r.try_get("odds_away_bps").unwrap_or(0);
            let live_odds_home_bps: i64 = r.try_get("live_odds_home_bps").unwrap_or(0);
            let live_odds_away_bps: i64 = r.try_get("live_odds_away_bps").unwrap_or(0);
            let status_raw: String = r.try_get("status").unwrap_or_else(|_| "pre".to_string());
            let kickoff_time: Option<chrono::DateTime<chrono::Utc>> = r.try_get("start_time").ok();
            let end_time: Option<chrono::DateTime<chrono::Utc>> = r.try_get("end_time").ok();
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
            if live_home_odds <= 0.0 || live_away_odds <= 0.0 {
                let d = (home_score - away_score) as f64;
                let k = 0.08f64;
                let p_home = 1.0 / (1.0 + (-k * d).exp());
                live_home_odds = (1.0 / p_home).clamp(1.5, 3.5);
                live_away_odds = (1.0 / (1.0 - p_home)).clamp(1.5, 3.5);
            }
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
                "end_time": end_time,
                "id": fixture_id,
                "homeTeam": home_name,
                "awayTeam": away_name,
                "homeTeamId": home_code,
                "awayTeamId": away_code,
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
            HttpResponse::Ok().json(resp)
        }
        Ok(None) => HttpResponse::NotFound().json(serde_json::json!({"ok": false, "error": "fixture_not_found"})),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({"ok": false, "error": e.to_string()})),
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
    let origin = format!("http://{}", addr);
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
                        if r2.status().is_success() { HttpResponse::Ok().json(serde_json::json!({"ok": true})) } else {
                            let text = r2.text().await.unwrap_or_default();
                            HttpResponse::InternalServerError().json(serde_json::json!({"ok": false, "error": text}))
                        }
                    }
                    Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({"ok": false, "error": e.to_string()}))
                }
            } else {
                let text = resp.text().await.unwrap_or_default();
                HttpResponse::InternalServerError().json(serde_json::json!({"ok": false, "error": text}))
            }
        }
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({"ok": false, "error": e.to_string()})),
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
                VALUES ($1, $2, 'HOME', 'AWAY', NOW(), NOW() + ($3 || ' seconds')::INTERVAL, 'active', 'Home', 'Away', 'nba', 'NBA') ON CONFLICT DO NOTHING"#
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
                VALUES ($1, $2, 'HOME', 'AWAY', NOW(), NOW() + ($3 || ' seconds')::INTERVAL, 'active', 'Home', 'Away', 'nba', 'NBA') ON CONFLICT DO NOTHING"#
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
        "UPDATE markets SET status = 'active', home_score = 0, away_score = 0, start_time = NOW(), end_time = NOW() + ($2 || ' seconds')::INTERVAL, sim_started_at = NOW(), sim_ends_at = NOW() + ($2 || ' seconds')::INTERVAL WHERE id = (SELECT id FROM markets WHERE market_id = $1 ORDER BY id DESC LIMIT 1)"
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
        // 进入循环前首帧随机化赔率，避免初始为 0
        {
            let jitter_home: f64 = rand::thread_rng().gen_range(-0.06..0.06);
            let jitter_away: f64 = rand::thread_rng().gen_range(-0.06..0.06);
            let base_home = 1.5 + jitter_home;
            let base_away = 1.5 + jitter_away;
            let _ = sqlx::query("UPDATE markets SET live_odds_home_bps = ROUND($2 * 10000)::INT, live_odds_away_bps = ROUND($3 * 10000)::INT, odds_home_bps = ROUND($2 * 10000)::INT, odds_away_bps = ROUND($3 * 10000)::INT, live_odds_updated_at = NOW(), updated_at = NOW() WHERE id = (SELECT id FROM markets WHERE market_id = $1 ORDER BY id DESC LIMIT 1)")
                .bind(fid_spawn_num)
                .bind(base_home.clamp(1.5, 3.5))
                .bind(base_away.clamp(1.5, 3.5))
                .execute(&state_cloned.db_pool)
                .await;
        }
        loop {
            let now = Utc::now();
            if now >= ends_at { break; }
            let step = rand::thread_rng().gen_range(step_min..=step_max);
            let home_inc = rand::thread_rng().gen_bool(0.5);
            let score_res = if home_inc {
                sqlx::query("UPDATE markets SET home_score = COALESCE(home_score,0) + $2, updated_at = NOW() WHERE id = (SELECT id FROM markets WHERE market_id = $1 ORDER BY id DESC LIMIT 1)")
                    .bind(fid_spawn_num)
                    .bind(step)
                    .execute(&state_cloned.db_pool).await
            } else {
                sqlx::query("UPDATE markets SET away_score = COALESCE(away_score,0) + $2, updated_at = NOW() WHERE id = (SELECT id FROM markets WHERE market_id = $1 ORDER BY id DESC LIMIT 1)")
                    .bind(fid_spawn_num)
                    .bind(step)
                    .execute(&state_cloned.db_pool).await
            };
            if let Ok(done) = score_res { tracing::info!(target: "sports_live_tick", "score_update id={} rows={} inc_home={} inc_away={} step={}", target_id, done.rows_affected(), home_inc, !home_inc, step); }
            let row = sqlx::query("SELECT COALESCE(home_score,0) AS hs, COALESCE(away_score,0) AS as FROM markets WHERE id = (SELECT id FROM markets WHERE market_id = $1 ORDER BY id DESC LIMIT 1)")
                .bind(fid_spawn_num)
                .fetch_optional(&state_cloned.db_pool)
                .await
                .ok()
                .flatten();
            if let Some(r) = row {
                let hs: i64 = r.try_get("hs").unwrap_or(0);
                let as_: i64 = r.try_get("as").unwrap_or(0);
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
                let res = sqlx::query("UPDATE markets SET live_odds_home_bps = ROUND($2 * 10000)::INT, live_odds_away_bps = ROUND($3 * 10000)::INT, odds_home_bps = ROUND($2 * 10000)::INT, odds_away_bps = ROUND($3 * 10000)::INT, live_odds_updated_at = NOW(), updated_at = NOW() WHERE id = (SELECT id FROM markets WHERE market_id = $1 ORDER BY id DESC LIMIT 1)")
                    .bind(fid_spawn_num)
                    .bind(o_home)
                    .bind(o_away)
                    .execute(&state_cloned.db_pool)
                    .await;
                if let Ok(done) = res { tracing::info!(target: "sports_live_tick", "odds_update id={} rows={} hs={} as={} o_home={:.4} o_away={:.4}", target_id, done.rows_affected(), hs, as_, o_home, o_away); }
                let msg_scores = serde_json::json!({"kind":"scores","fixture_id":fid_spawn,"ts":Utc::now(),"home":hs,"away":as_}).to_string();
                let msg_odds = serde_json::json!({"kind":"odds","fixture_id":fid_spawn,"ts":Utc::now(),"home":o_home,"away":o_away}).to_string();
                publish(&state_cloned, &fid_spawn, sse_format("update", &msg_scores)).await;
                publish(&state_cloned, &fid_spawn, sse_format("update", &msg_odds)).await;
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
    let _ = sqlx::query("UPDATE markets SET status = 'closed', sim_ends_at = NOW(), end_time = NOW() WHERE id = (SELECT id FROM markets WHERE market_id = $1 ORDER BY id DESC LIMIT 1)")
        .bind(fid_num)
        .execute(&state.db_pool)
        .await;
    HttpResponse::Ok().json(serde_json::json!({"ok": true}))
}
