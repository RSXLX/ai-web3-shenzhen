use dotenv::dotenv;
use sqlx::{postgres::PgPoolOptions, Row};
use rand::{Rng, thread_rng};
use chrono::{Utc, Duration};
use std::env;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    dotenv().ok();
    let database_url = env::var("DATABASE_URL").expect("DATABASE_URL must be set");

    let pool = PgPoolOptions::new()
        .max_connections(5)
        .connect(&database_url)
        .await?;

    let match_id = "137"; // As per request
    println!("Seeding odds for match_id: {}", match_id);

    // Clean up existing ticks for this match to avoid unique constraint conflicts if re-running
    sqlx::query("DELETE FROM odds_ticks WHERE match_id = $1")
        .bind(match_id)
        .execute(&pool)
        .await?;

    let mut rng = thread_rng();
    let total_points = 200;
    
    // Start time: 2 hours ago
    let start_time = Utc::now() - Duration::hours(2);
    let interval_seconds = (2.0 * 3600.0 / total_points as f64) as i64; // ~36 seconds

    let mut home_odds = 1.90f64;
    let mut away_odds = 1.90f64;

    for i in 0..total_points {
        let ts = start_time + Duration::seconds(i as i64 * interval_seconds);
        
        // Random walk
        let change_home = rng.gen_range(-0.05..0.05);
        home_odds = (home_odds + change_home).max(1.1).min(10.0);
        
        // Calculate away odds roughly inversely (margin ~1.05)
        // 1/H + 1/A = 1.05 => 1/A = 1.05 - 1/H => A = 1 / (1.05 - 1/H)
        let implied_home = 1.0 / home_odds;
        let margin = 1.05;
        let implied_away = margin - implied_home;
        if implied_away > 0.05 {
             away_odds = 1.0 / implied_away;
        } else {
             away_odds = 20.0; // cap
        }
        
        // Add some noise to away odds too so it's not perfectly correlated
        let change_away = rng.gen_range(-0.02..0.02);
        away_odds = (away_odds + change_away).max(1.1).min(15.0);

        // Period logic (mock)
        let period = if i < 50 { 1 } else if i < 100 { 2 } else if i < 150 { 3 } else { 4 };
        let clock = (i as i32 * 10) % 720;

        sqlx::query(
            r#"
            INSERT INTO odds_ticks (match_id, ts, home_odds, away_odds, source, period, clock_seconds)
            VALUES ($1, $2, $3, $4, 'seed', $5, $6)
            "#
        )
        .bind(match_id)
        .bind(ts)
        .bind(home_odds)
        .bind(away_odds)
        .bind(period)
        .bind(clock)
        .execute(&pool)
        .await?;
        
        if i % 20 == 0 {
            println!("Inserted {}/{}", i, total_points);
        }
    }

    println!("Done! Inserted {} points.", total_points);
    Ok(())
}
