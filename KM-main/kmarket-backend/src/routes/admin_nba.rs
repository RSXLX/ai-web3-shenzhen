use actix_web::{web, HttpResponse, Result, HttpRequest};
use rand::Rng;
use serde::Deserialize;
use sqlx::Row;

use crate::state::AppState;
use crate::utils::response::ApiResponse;

#[derive(Deserialize)]
pub struct TeamImportItem {
    pub team_id: i32,
    pub full_name: String,
    pub abbreviation: String,
    pub city: Option<String>,
    pub conference: Option<String>,
    pub division: Option<String>,
}

#[derive(Deserialize)]
pub struct PlayerImportItem {
    pub player_id: i32,
    pub full_name: String,
    pub first_name: Option<String>,
    pub last_name: Option<String>,
    pub team_id: Option<i32>,
    pub position: Option<String>,
    pub birthdate: Option<String>,
    pub height: Option<String>,
    pub weight: Option<String>,
    pub active: Option<bool>,
}

pub async fn import_teams(req: HttpRequest, state: web::Data<AppState>, payload: web::Json<Vec<TeamImportItem>>) -> Result<HttpResponse> {
    let actor_id = crate::utils::auth::admin_actor_id(&req, &state.db_pool).await?;
    let items = payload.into_inner();
    let mut inserted: i64 = 0;
    for t in items {
        let full_name_clean = t.full_name.trim().chars().filter(|c| !c.is_control()).collect::<String>();
        let abbr_clean = t.abbreviation.trim().chars().filter(|c| !c.is_control()).collect::<String>();
        let city_clean = t.city.as_ref().map(|s| s.trim().chars().filter(|c| !c.is_control()).collect::<String>());
        let conf_clean = t.conference.as_ref().map(|s| s.trim().chars().filter(|c| !c.is_control()).collect::<String>());
        let div_clean = t.division.as_ref().map(|s| s.trim().chars().filter(|c| !c.is_control()).collect::<String>());
        let _ = sqlx::query(
            r#"INSERT INTO nba_teams (team_id, full_name, abbreviation, city, conference, division, updated_at)
                VALUES ($1, $2, $3, $4, $5, $6, NOW())
                ON CONFLICT (team_id)
                DO UPDATE SET full_name = EXCLUDED.full_name,
                              abbreviation = EXCLUDED.abbreviation,
                              city = EXCLUDED.city,
                              conference = EXCLUDED.conference,
                              division = EXCLUDED.division,
                              updated_at = NOW()"#
        )
        .bind(t.team_id)
        .bind(full_name_clean)
        .bind(abbr_clean)
        .bind(city_clean)
        .bind(conf_clean)
        .bind(div_clean)
        .execute(&state.db_pool)
        .await;
        inserted += 1;
    }
    let _ = sqlx::query("INSERT INTO audit_logs (actor_id, action, resource, resource_id, payload_json) VALUES ($1, $2, $3, $4, $5)")
        .bind(actor_id)
        .bind("admin.nba_teams_import")
        .bind("nba_teams")
        .bind(0_i64)
        .bind(serde_json::json!({"count": inserted}))
        .execute(&state.db_pool)
        .await;
    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({"imported": inserted}))))
}

pub async fn import_players(req: HttpRequest, state: web::Data<AppState>, payload: web::Json<Vec<PlayerImportItem>>) -> Result<HttpResponse> {
    let actor_id = crate::utils::auth::admin_actor_id(&req, &state.db_pool).await?;
    let items = payload.into_inner();
    let mut inserted: i64 = 0;
    for p in items {
        let birth = match p.birthdate.as_ref() {
            Some(s) => chrono::NaiveDate::parse_from_str(s, "%Y-%m-%d").ok(),
            None => None,
        };
        let full_name_clean = p.full_name.trim().chars().filter(|c| !c.is_control()).collect::<String>();
        let first_name_clean = p.first_name.as_ref().map(|s| s.trim().chars().filter(|c| !c.is_control()).collect::<String>());
        let last_name_clean = p.last_name.as_ref().map(|s| s.trim().chars().filter(|c| !c.is_control()).collect::<String>());
        let position_clean = p.position.as_ref().map(|s| s.trim().chars().filter(|c| !c.is_control()).collect::<String>());
        let height_clean = p.height.as_ref().map(|s| s.trim().chars().filter(|c| !c.is_control()).collect::<String>());
        let weight_clean = p.weight.as_ref().map(|s| s.trim().chars().filter(|c| !c.is_control()).collect::<String>());
        let _ = sqlx::query(
            r#"INSERT INTO nba_players (player_id, full_name, first_name, last_name, team_id, position, birthdate, height, weight, active, updated_at)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, COALESCE($10, true), NOW())
                ON CONFLICT (player_id)
                DO UPDATE SET full_name = EXCLUDED.full_name,
                              first_name = EXCLUDED.first_name,
                              last_name = EXCLUDED.last_name,
                              team_id = EXCLUDED.team_id,
                              position = EXCLUDED.position,
                              birthdate = EXCLUDED.birthdate,
                              height = EXCLUDED.height,
                              weight = EXCLUDED.weight,
                              active = EXCLUDED.active,
                              updated_at = NOW()"#
        )
        .bind(p.player_id)
        .bind(full_name_clean)
        .bind(first_name_clean)
        .bind(last_name_clean)
        .bind(p.team_id)
        .bind(position_clean)
        .bind(birth)
        .bind(height_clean)
        .bind(weight_clean)
        .bind(p.active)
        .execute(&state.db_pool)
        .await;
        inserted += 1;
    }
    let _ = sqlx::query("INSERT INTO audit_logs (actor_id, action, resource, resource_id, payload_json) VALUES ($1, $2, $3, $4, $5)")
        .bind(actor_id)
        .bind("admin.nba_players_import")
        .bind("nba_players")
        .bind(0_i64)
        .bind(serde_json::json!({"count": inserted}))
        .execute(&state.db_pool)
        .await;
    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({"imported": inserted}))))
}

#[derive(Deserialize)]
pub struct SimGenBody {
    pub home_team_id: Option<i32>,
    pub away_team_id: Option<i32>,
    pub home_name: Option<String>,
    pub away_name: Option<String>,
    pub duration_secs: Option<i64>,
    pub tick_ms: Option<i64>,
    pub step_min: Option<i64>,
    pub step_max: Option<i64>,
}

pub async fn simulate_market(req: HttpRequest, state: web::Data<AppState>, body: web::Json<SimGenBody>) -> Result<HttpResponse> {
    let _actor_id = crate::utils::auth::admin_actor_id(&req, &state.db_pool).await?;
    let dur = body.duration_secs.unwrap_or(60).max(10);
    let tick = body.tick_ms.unwrap_or(1000).max(200);
    let step_min = body.step_min.unwrap_or(1).max(1);
    let step_max = body.step_max.unwrap_or(2).max(step_min);

    let (home_id, home_name) = if let Some(name_raw) = body.home_name.as_ref().and_then(|s| {
        let t = s.trim().chars().filter(|c| !c.is_control()).collect::<String>();
        if t.is_empty() { None } else { Some(t) }
    }) {
        // 优先使用传入的主队名称；如未提供team_id则置0
        (body.home_team_id.unwrap_or(0), name_raw)
    } else if let Some(tid) = body.home_team_id {
        let r = sqlx::query("SELECT team_id, full_name FROM nba_teams WHERE team_id = $1 LIMIT 1").bind(tid).fetch_optional(&state.db_pool).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
        if let Some(r) = r { (r.try_get::<i32,_>("team_id").unwrap_or(tid), r.try_get::<String,_>("full_name").unwrap_or_else(|_| "HOME".to_string())) } else { (tid, "HOME".to_string()) }
    } else {
        let r = sqlx::query("SELECT team_id, full_name FROM nba_teams ORDER BY random() LIMIT 1").fetch_one(&state.db_pool).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
        (r.try_get::<i32,_>("team_id").unwrap_or(0), r.try_get::<String,_>("full_name").unwrap_or_else(|_| "HOME".to_string()))
    };
    let mut away_id = home_id;
    let mut away_name = String::new();
    if let Some(name_raw) = body.away_name.as_ref().and_then(|s| {
        let t = s.trim().chars().filter(|c| !c.is_control()).collect::<String>();
        if t.is_empty() { None } else { Some(t) }
    }) {
        away_id = body.away_team_id.unwrap_or(if home_id == 0 { 1 } else { 0 });
        away_name = name_raw;
    } else if let Some(tid) = body.away_team_id {
        let r = sqlx::query("SELECT team_id, full_name FROM nba_teams WHERE team_id = $1 LIMIT 1").bind(tid).fetch_optional(&state.db_pool).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
        if let Some(r) = r { away_id = r.try_get::<i32,_>("team_id").unwrap_or(tid); away_name = r.try_get::<String,_>("full_name").unwrap_or_else(|_| "AWAY".to_string()); } else { away_id = tid; away_name = "AWAY".to_string(); }
    } else {
        // ensure different team
        let r = sqlx::query("SELECT team_id, full_name FROM nba_teams WHERE team_id <> $1 ORDER BY random() LIMIT 1").bind(home_id).fetch_one(&state.db_pool).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
        away_id = r.try_get::<i32,_>("team_id").unwrap_or(0);
        away_name = r.try_get::<String,_>("full_name").unwrap_or_else(|_| "AWAY".to_string());
    }

    let now = chrono::Utc::now().timestamp() as i64;
    let rand_suffix: i64 = (now % 100) as i64;
    let market_id: i64 = now * 100 + rand_suffix;
    let title = format!("NBA: {} vs {}", home_name, away_name);

    let mut rng = rand::thread_rng();
    let home_bps: i32 = rng.gen_range(8000..=20000);
    let away_bps: i32 = rng.gen_range(8000..=20000);

    let rec = sqlx::query(
        r#"INSERT INTO markets (market_id, title, option_a, option_b, start_time, end_time, status, odds_home_bps, odds_away_bps, home_code, away_code, home_name, away_name, sport, league)
            VALUES (
                $1,
                $2,
                $6,
                $7,
                NOW() + ($3 || ' seconds')::INTERVAL,
                NOW() + ($3 || ' seconds')::INTERVAL + INTERVAL '2 hour',
                'pending',
                $8,
                $9,
                $4,
                $5,
                $6,
                $7,
                'nba',
                'NBA'
            )
            RETURNING id"#
    )
        .bind(market_id)
        .bind(&title)
        .bind(dur)
        .bind(home_id)
        .bind(away_id)
        .bind(&home_name)
        .bind(&away_name)
        .bind(home_bps)
        .bind(away_bps)
        .fetch_one(&state.db_pool)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let internal_id: i64 = rec.try_get("id").unwrap_or(0);

    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "id": internal_id,
        "market_id": market_id,
        "title": title,
        "option_a": home_name,
        "option_b": away_name,
        "started": false,
        "duration_secs": dur
    }))))
}

#[derive(Deserialize)]
pub struct ResolveQuery { pub q: String, pub limit: Option<i64> }

pub async fn resolve_teams(req: HttpRequest, state: web::Data<AppState>, query: web::Query<ResolveQuery>) -> Result<HttpResponse> {
    let _actor = crate::utils::auth::admin_actor_id(&req, &state.db_pool).await?;
    let q = query.q.trim();
    let limit = query.limit.unwrap_or(10).clamp(1, 50);
    let abbr = q.to_uppercase();
    let like = format!("%{}%", q);
    let rows = sqlx::query(
        r#"SELECT team_id, full_name, abbreviation, city, conference, division
           FROM nba_teams
           WHERE abbreviation = $1 OR full_name ILIKE $2 OR city ILIKE $2
           ORDER BY full_name ASC
           LIMIT $3"#
    )
        .bind(abbr)
        .bind(like)
        .bind(limit)
        .fetch_all(&state.db_pool)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let items: Vec<serde_json::Value> = rows.into_iter().map(|r| serde_json::json!({
        "team_id": r.try_get::<i32,_>("team_id").unwrap_or(0),
        "full_name": r.try_get::<String,_>("full_name").unwrap_or_default(),
        "abbreviation": r.try_get::<String,_>("abbreviation").unwrap_or_default(),
        "city": r.try_get::<Option<String>,_>("city").ok().flatten(),
        "conference": r.try_get::<Option<String>,_>("conference").ok().flatten(),
        "division": r.try_get::<Option<String>,_>("division").ok().flatten(),
    })).collect();
    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({"items": items}))))
}

pub async fn import_stats(req: HttpRequest, state: web::Data<AppState>) -> Result<HttpResponse> {
    let _actor = crate::utils::auth::admin_actor_id(&req, &state.db_pool).await?;
    let teams = sqlx::query("SELECT COUNT(*) AS c FROM nba_teams").fetch_one(&state.db_pool).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let players = sqlx::query("SELECT COUNT(*) AS c FROM nba_players").fetch_one(&state.db_pool).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let t: i64 = teams.try_get("c").unwrap_or(0);
    let p: i64 = players.try_get("c").unwrap_or(0);
    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({"teams": t, "players": p}))))
}