use actix_web::{web, HttpResponse, Result};
use serde::Deserialize;
use sqlx::Row;
use sqlx::QueryBuilder;

use crate::state::AppState;
use crate::utils::response::ApiResponse;

#[derive(Deserialize)]
pub struct FixturesQuery {
    pub status: Option<String>,
    pub sport: Option<String>,
    pub league: Option<String>,
    pub q: Option<String>,
    pub team: Option<String>,
    pub page: Option<i64>,
    pub limit: Option<i64>,
}

pub async fn get_fixtures(state: web::Data<AppState>, query: web::Query<FixturesQuery>) -> Result<HttpResponse> {
    let page = query.page.unwrap_or(1).max(1);
    let limit = query.limit.unwrap_or(20).clamp(1, 100);
    let offset = (page - 1) * limit;

    let mut qb_count = QueryBuilder::<sqlx::Postgres>::new("SELECT COUNT(*) as total FROM markets");
    let mut has_where = false;
    if let Some(status) = &query.status {
        let s = status.to_lowercase();
        if !has_where { qb_count.push(" WHERE "); has_where = true; } else { qb_count.push(" AND "); }
        match s.as_str() {
            "final" => { qb_count.push("status IN ('settled','cancelled','closed')"); }
            "live" => { qb_count.push("status = ").push_bind("active"); }
            "pre" => { qb_count.push("status = ").push_bind("pending"); }
            _ => { qb_count.push("status = ").push_bind(status); }
        }
    }
    if let Some(sport) = &query.sport {
        if !has_where { qb_count.push(" WHERE "); has_where = true; } else { qb_count.push(" AND "); }
        qb_count.push("sport = ").push_bind(sport);
    }
    if let Some(league) = &query.league {
        if !has_where { qb_count.push(" WHERE "); has_where = true; } else { qb_count.push(" AND "); }
        qb_count.push("league = ").push_bind(league);
    }
    if let Some(q) = &query.q {
        if !has_where { qb_count.push(" WHERE "); has_where = true; } else { qb_count.push(" AND "); }
        let pat = format!("%{}%", q);
        let pat2 = pat.clone();
        let pat3 = pat.clone();
        qb_count.push("(title ILIKE ")
            .push_bind(pat)
            .push(" OR home_name ILIKE ")
            .push_bind(pat2)
            .push(" OR away_name ILIKE ")
            .push_bind(pat3)
            .push(")");
    }
    if let Some(team) = &query.team {
        if !has_where { qb_count.push(" WHERE "); has_where = true; } else { qb_count.push(" AND "); }
        let pat = format!("%{}%", team);
        let pat2 = pat.clone();
        qb_count.push("(home_name ILIKE ")
            .push_bind(pat)
            .push(" OR away_name ILIKE ")
            .push_bind(pat2)
            .push(")");
    }
    let row = qb_count.build().fetch_one(&state.db_pool).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let total: i64 = row.try_get("total").unwrap_or(0);

    let mut qb_data = QueryBuilder::<sqlx::Postgres>::new(
        "SELECT market_id::TEXT AS id, title, sport, league, home_name, away_name, home_code, away_code, start_time, end_time, status, odds_home_bps, odds_away_bps, live_odds_home_bps, live_odds_away_bps, live_odds_home_dec, live_odds_away_dec, home_score, away_score, sim_started_at, sim_ends_at FROM markets"
    );
    let mut has_where2 = false;
    if let Some(status) = &query.status {
        let s = status.to_lowercase();
        if !has_where2 { qb_data.push(" WHERE "); has_where2 = true; } else { qb_data.push(" AND "); }
        match s.as_str() {
            "final" => { qb_data.push("status IN ('settled','cancelled','closed')"); }
            "live" => { qb_data.push("status = ").push_bind("active"); }
            "pre" => { qb_data.push("status = ").push_bind("pending"); }
            _ => { qb_data.push("status = ").push_bind(status); }
        }
    }
    if let Some(sport) = &query.sport {
        if !has_where2 { qb_data.push(" WHERE "); has_where2 = true; } else { qb_data.push(" AND "); }
        qb_data.push("sport = ").push_bind(sport);
    }
    if let Some(league) = &query.league {
        if !has_where2 { qb_data.push(" WHERE "); has_where2 = true; } else { qb_data.push(" AND "); }
        qb_data.push("league = ").push_bind(league);
    }
    if let Some(q) = &query.q {
        if !has_where2 { qb_data.push(" WHERE "); has_where2 = true; } else { qb_data.push(" AND "); }
        let pat = format!("%{}%", q);
        let pat2 = pat.clone();
        let pat3 = pat.clone();
        qb_data.push("(title ILIKE ")
            .push_bind(pat)
            .push(" OR home_name ILIKE ")
            .push_bind(pat2)
            .push(" OR away_name ILIKE ")
            .push_bind(pat3)
            .push(")");
    }
    if let Some(team) = &query.team {
        if !has_where2 { qb_data.push(" WHERE "); has_where2 = true; } else { qb_data.push(" AND "); }
        let pat = format!("%{}%", team);
        let pat2 = pat.clone();
        qb_data.push("(home_name ILIKE ")
            .push_bind(pat)
            .push(" OR away_name ILIKE ")
            .push_bind(pat2)
            .push(")");
    }
    qb_data.push(" ORDER BY start_time DESC LIMIT ").push_bind(limit).push(" OFFSET ").push_bind(offset);
    let rows = qb_data.build().fetch_all(&state.db_pool).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    // Map to MockFixture-compatible shape
    let fixtures: Vec<serde_json::Value> = rows.into_iter().map(|row| {
        let id: String = row.try_get("id").unwrap_or_default();
        let title: String = row.try_get("title").unwrap_or_default();
        let sport: String = row.try_get("sport").unwrap_or_else(|_| "Sports".into());
        let league: Option<String> = row.try_get("league").ok();
        let home_team: String = row.try_get("home_name").unwrap_or_default();
        let away_team: String = row.try_get("away_name").unwrap_or_default();
        let home_code: Option<i32> = row.try_get("home_code").ok();
        let away_code: Option<i32> = row.try_get("away_code").ok();
        let start_time: chrono::DateTime<chrono::Utc> = row.try_get("start_time").unwrap_or_else(|_| chrono::Utc::now());
        let end_time: Option<chrono::DateTime<chrono::Utc>> = row.try_get("end_time").ok();
        let raw_status: String = row.try_get("status").unwrap_or_else(|_| "pre".into());
        let status: String = match raw_status.as_str() { "active" => "live".into(), "pending" => "pre".into(), "settled" | "cancelled" | "closed" => "final".into(), _ => raw_status };
        let odds_home_bps: i64 = row.try_get("odds_home_bps").unwrap_or(0);
        let odds_away_bps: i64 = row.try_get("odds_away_bps").unwrap_or(0);
        let live_home_bps: i64 = row.try_get("live_odds_home_bps").unwrap_or(0);
        let live_away_bps: i64 = row.try_get("live_odds_away_bps").unwrap_or(0);
        let live_home_dec: Option<f64> = row.try_get("live_odds_home_dec").ok();
        let live_away_dec: Option<f64> = row.try_get("live_odds_away_dec").ok();
        let mut pre_home = (odds_home_bps as f64)/10000.0;
        let mut pre_away = (odds_away_bps as f64)/10000.0;
        if pre_home <= 0.0 && pre_away <= 0.0 { pre_home = 1.9; pre_away = 1.95; }
        let live_home = live_home_dec.or_else(|| if live_home_bps>0 { Some((live_home_bps as f64)/10000.0) } else { None });
        let live_away = live_away_dec.or_else(|| if live_away_bps>0 { Some((live_away_bps as f64)/10000.0) } else { None });
        let home_score: i64 = row.try_get("home_score").unwrap_or(0);
        let away_score: i64 = row.try_get("away_score").unwrap_or(0);
        // 不进行基于比分的实时赔率推算；仅在有真实数据时返回
        let pre_odds = serde_json::json!({"home": pre_home, "away": pre_away});
        let live_odds = match (live_home, live_away) {
            (Some(h), Some(a)) => serde_json::json!({"home": h, "away": a}),
            _ => serde_json::Value::Null,
        };
        let sim_started_at: Option<chrono::DateTime<chrono::Utc>> = row.try_get("sim_started_at").ok();
        let sim_ends_at: Option<chrono::DateTime<chrono::Utc>> = row.try_get("sim_ends_at").ok();

        serde_json::json!({
            "id": id,
            "title": title,
            "sport": sport,
            "league": league,
            "homeTeam": home_team,
            "awayTeam": away_team,
            "homeTeamId": home_code,
            "awayTeamId": away_code,
            "kickoffTime": start_time,
            "status": status,
            "preOdds": pre_odds,
            "liveOdds": live_odds,
            "homeScore": home_score,
            "awayScore": away_score,
            "simStartedAt": sim_started_at,
            "simEndsAt": sim_ends_at,
            "endTime": end_time,
        })
    }).collect();

    let body = serde_json::json!({
        "fixtures": fixtures,
        "pagination": {
            "page": page,
            "limit": limit,
            "total": total,
            "totalPages": ((total + limit - 1) / limit),
        }
    });
    Ok(HttpResponse::Ok().json(ApiResponse::success(body)))
}

#[derive(Deserialize)]
pub struct NbaTeamsQuery {
    pub id: Option<i32>,
}

pub async fn get_nba_teams(state: web::Data<AppState>, query: web::Query<NbaTeamsQuery>) -> Result<HttpResponse> {
    let mut sql = "SELECT team_id, full_name, abbreviation, city, conference, division FROM nba_teams".to_string();
    if let Some(id) = query.id {
        sql.push_str(&format!(" WHERE team_id = {}", id));
    }
    sql.push_str(" ORDER BY full_name");
    
    let rows = sqlx::query(&sql).fetch_all(&state.db_pool).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let items: Vec<serde_json::Value> = rows.into_iter().map(|row| serde_json::json!({
        "teamId": row.try_get::<i32, _>("team_id").unwrap_or(0),
        "fullName": row.try_get::<String, _>("full_name").unwrap_or_default(),
        "abbreviation": row.try_get::<String, _>("abbreviation").unwrap_or_default(),
        "city": row.try_get::<Option<String>, _>("city").ok().flatten(),
        "conference": row.try_get::<Option<String>, _>("conference").ok().flatten(),
        "division": row.try_get::<Option<String>, _>("division").ok().flatten(),
    })).collect();
    
    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({"teams": items}))))
}

#[derive(Deserialize)]
pub struct NbaPlayersQuery {
    pub team_id: Option<i32>,
    pub player_id: Option<i32>,
    pub active: Option<bool>,
}

pub async fn get_nba_players(state: web::Data<AppState>, query: web::Query<NbaPlayersQuery>) -> Result<HttpResponse> {
    let mut qb = QueryBuilder::<sqlx::Postgres>::new("SELECT player_id, full_name, team_id, position, jersey_number, age, height, weight, photo_url, active FROM nba_players");
    let mut has_where = false;
    
    if let Some(tid) = query.team_id {
        if !has_where { qb.push(" WHERE "); has_where = true; } else { qb.push(" AND "); }
        qb.push("team_id = ").push_bind(tid);
    }
    if let Some(pid) = query.player_id {
        if !has_where { qb.push(" WHERE "); has_where = true; } else { qb.push(" AND "); }
        qb.push("player_id = ").push_bind(pid);
    }
    if let Some(act) = query.active {
        if !has_where { qb.push(" WHERE "); has_where = true; } else { qb.push(" AND "); }
        qb.push("active = ").push_bind(act);
    }
    qb.push(" ORDER BY full_name LIMIT 500"); 
    
    let rows = qb.build().fetch_all(&state.db_pool).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let items: Vec<serde_json::Value> = rows.into_iter().map(|row| serde_json::json!({
        "playerId": row.try_get::<i64, _>("player_id").unwrap_or(0).to_string(),
        "fullName": row.try_get::<String, _>("full_name").unwrap_or_default(),
        "teamId": row.try_get::<Option<i64>, _>("team_id").ok().flatten().map(|id| id.to_string()),
        "position": row.try_get::<Option<String>, _>("position").ok().flatten(),
        "jerseyNumber": row.try_get::<Option<String>, _>("jersey_number").ok().flatten(),
        "age": row.try_get::<Option<i32>, _>("age").ok().flatten(),
        "height": row.try_get::<Option<String>, _>("height").ok().flatten(),
        "weight": row.try_get::<Option<String>, _>("weight").ok().flatten(),
        "photoUrl": row.try_get::<Option<String>, _>("photo_url").ok().flatten(),
        "active": row.try_get::<Option<bool>, _>("active").ok().flatten().unwrap_or(false),
    })).collect();
    
    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({"players": items}))))
}

#[derive(Deserialize)]
pub struct TeamDetailsQuery {
    pub id: i64,
}

pub async fn get_team_details(state: web::Data<AppState>, path: web::Path<i64>) -> Result<HttpResponse> {
    let team_id = path.into_inner();
    
    // 1. Fetch Team Info
    let team_row = sqlx::query("SELECT * FROM nba_teams WHERE team_id = $1")
        .bind(team_id)
        .fetch_optional(&state.db_pool)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
        
    if team_row.is_none() {
        return Ok(HttpResponse::NotFound().json(ApiResponse::<()>::error("404", "Team not found")));
    }
    let t = team_row.unwrap();
    let team_info = serde_json::json!({
        "id": t.try_get::<i64, _>("team_id").unwrap_or(0).to_string(),
        "name": t.try_get::<String, _>("full_name").unwrap_or_default(),
        "shortName": t.try_get::<String, _>("abbreviation").unwrap_or_default(),
        "city": t.try_get::<Option<String>, _>("city").ok().flatten(),
        "founded": t.try_get::<Option<i32>, _>("founded_year").ok().flatten(),
        "logo": t.try_get::<Option<String>, _>("logo_url").ok().flatten(),
        "league": "NBA",
        "conference": t.try_get::<Option<String>, _>("conference").ok().flatten(),
        "division": t.try_get::<Option<String>, _>("division").ok().flatten(),
    });

    // 2. Fetch Players
    let players_rows = sqlx::query("SELECT * FROM nba_players WHERE team_id = $1 AND active = true")
        .bind(team_id)
        .fetch_all(&state.db_pool)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
        
    let players: Vec<serde_json::Value> = players_rows.into_iter().map(|r| serde_json::json!({
        "id": r.try_get::<i64, _>("player_id").unwrap_or(0).to_string(),
        "name": r.try_get::<String, _>("full_name").unwrap_or_default(),
        "position": r.try_get::<Option<String>, _>("position").ok().flatten().unwrap_or_default(),
        "jerseyNumber": r.try_get::<Option<String>, _>("jersey_number").ok().flatten(),
        "age": r.try_get::<Option<i32>, _>("age").ok().flatten().unwrap_or(0),
        "height": r.try_get::<Option<String>, _>("height").ok().flatten().unwrap_or_default(),
        "weight": r.try_get::<Option<String>, _>("weight").ok().flatten().unwrap_or_default(),
        "photo": r.try_get::<Option<String>, _>("photo_url").ok().flatten().unwrap_or_default(),
        "teamId": team_id.to_string(),
    })).collect();

    // 3. Fetch Recent Matches (Finished)
    let recent_rows = sqlx::query(
        "SELECT * FROM fixtures WHERE (home_team_id = $1 OR away_team_id = $1) AND status = 'Finished' ORDER BY start_time DESC LIMIT 5"
    )
    .bind(team_id)
    .fetch_all(&state.db_pool)
    .await
    .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    // Helper to fetch opponent info
    // Optimization: We could join, but simple query is fine for now
    let mut recent_matches = Vec::new();
    for r in recent_rows {
        let home_id: i64 = r.try_get("home_team_id").unwrap_or(0);
        let away_id: i64 = r.try_get("away_team_id").unwrap_or(0);
        let is_home = home_id == team_id;
        let opponent_id = if is_home { away_id } else { home_id };
        
        let opp_row = sqlx::query("SELECT full_name, logo_url FROM nba_teams WHERE team_id = $1")
            .bind(opponent_id)
            .fetch_optional(&state.db_pool)
            .await.unwrap_or(None);
            
        let (opp_name, opp_logo) = if let Some(or) = opp_row {
            (or.try_get::<String, _>("full_name").unwrap_or_default(), or.try_get::<Option<String>, _>("logo_url").ok().flatten().unwrap_or_default())
        } else {
            ("Unknown".to_string(), "".to_string())
        };

        let home_score: i32 = r.try_get("home_score").unwrap_or(0);
        let away_score: i32 = r.try_get("away_score").unwrap_or(0);
        
        let result = if is_home {
            if home_score > away_score { "W" } else if home_score < away_score { "L" } else { "D" }
        } else {
            if away_score > home_score { "W" } else if away_score < home_score { "L" } else { "D" }
        };

        recent_matches.push(serde_json::json!({
            "id": r.try_get::<String, _>("external_id").unwrap_or_default(),
            "date": r.try_get::<chrono::DateTime<chrono::Utc>, _>("start_time").unwrap_or_default().format("%Y-%m-%d").to_string(),
            "opponent": {
                "id": opponent_id.to_string(),
                "name": opp_name,
                "logo": opp_logo
            },
            "isHome": is_home,
            "score": {
                "home": home_score,
                "away": away_score
            },
            "result": result,
            "competition": "NBA"
        }));
    }

    // 4. Fetch Upcoming Matches (Scheduled)
    let upcoming_rows = sqlx::query(
        "SELECT * FROM fixtures WHERE (home_team_id = $1 OR away_team_id = $1) AND status = 'Scheduled' ORDER BY start_time ASC LIMIT 5"
    )
    .bind(team_id)
    .fetch_all(&state.db_pool)
    .await
    .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    let mut upcoming_matches = Vec::new();
    for r in upcoming_rows {
        let home_id: i64 = r.try_get("home_team_id").unwrap_or(0);
        let away_id: i64 = r.try_get("away_team_id").unwrap_or(0);
        let is_home = home_id == team_id;
        let opponent_id = if is_home { away_id } else { home_id };
        
        let opp_row = sqlx::query("SELECT full_name, logo_url FROM nba_teams WHERE team_id = $1")
            .bind(opponent_id)
            .fetch_optional(&state.db_pool)
            .await.unwrap_or(None);
            
        let (opp_name, opp_logo) = if let Some(or) = opp_row {
            (or.try_get::<String, _>("full_name").unwrap_or_default(), or.try_get::<Option<String>, _>("logo_url").ok().flatten().unwrap_or_default())
        } else {
            ("Unknown".to_string(), "".to_string())
        };

        upcoming_matches.push(serde_json::json!({
            "id": r.try_get::<String, _>("external_id").unwrap_or_default(),
            "date": r.try_get::<chrono::DateTime<chrono::Utc>, _>("start_time").unwrap_or_default().format("%Y-%m-%d").to_string(),
            "time": r.try_get::<chrono::DateTime<chrono::Utc>, _>("start_time").unwrap_or_default().format("%H:%M").to_string(),
            "opponent": {
                "id": opponent_id.to_string(),
                "name": opp_name,
                "logo": opp_logo
            },
            "isHome": is_home,
            "competition": "NBA",
            "venue": r.try_get::<Option<String>, _>("venue").ok().flatten()
        }));
    }

    // 5. Calculate Basic Stats
    let wins: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM fixtures WHERE (home_team_id = $1 AND home_score > away_score) OR (away_team_id = $1 AND away_score > home_score)"
    ).bind(team_id).fetch_one(&state.db_pool).await.unwrap_or(0);

    let losses: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM fixtures WHERE (home_team_id = $1 AND home_score < away_score) OR (away_team_id = $1 AND away_score < home_score)"
    ).bind(team_id).fetch_one(&state.db_pool).await.unwrap_or(0);
    
    let stats = serde_json::json!({
        "teamId": team_id.to_string(),
        "season": "2024-25",
        "league": "NBA",
        "gamesPlayed": wins + losses, // Approximation
        "wins": wins,
        "losses": losses,
        "draws": 0,
        "points": wins, // Just use wins as points for now
        "position": 0, // Placeholder
        "goalsFor": 0,
        "goalsAgainst": 0,
        "goalDifference": 0,
        "homeRecord": {"wins": 0, "losses": 0, "draws": 0},
        "awayRecord": {"wins": 0, "losses": 0, "draws": 0},
        "form": [],
        "averageGoalsPerGame": 0,
        "averageGoalsConcededPerGame": 0,
        "cleanSheets": 0,
        "failedToScore": 0
    });

    let response = serde_json::json!({
        "info": team_info,
        "players": players,
        "recentMatches": recent_matches,
        "upcomingMatches": upcoming_matches,
        "stats": stats
    });

    Ok(HttpResponse::Ok().json(ApiResponse::success(response)))
}
