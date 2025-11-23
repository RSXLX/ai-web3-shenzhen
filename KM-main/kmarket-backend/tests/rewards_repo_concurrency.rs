use std::env;
use chrono::Utc;
use sqlx::PgPool;
use kmarket_backend::repository::rewards_repo;

#[tokio::test]
async fn create_claim_unique_is_idempotent_under_concurrency() {
    dotenv::dotenv().ok();
    let dsn = env::var("DATABASE_URL_TEST").ok().or_else(|| env::var("DATABASE_URL").ok()).expect("DATABASE_URL required for tests");
    let pool = kmarket_backend::state::connect_with_retry(&kmarket_backend::state::apply_sslmode_to_url(&dsn), 3).await.expect("db connect");

    // Ensure tables exist
    kmarket_backend::state::ensure_rewards_tables(&pool).await.ok();

    let addr = "0x1111111111111111111111111111111111111111".to_string();
    let today = Utc::now().date_naive();

    // Cleanup any pre-existing rows for today
    let _ = sqlx::query("DELETE FROM claims WHERE address = $1 AND claim_date_utc = $2").bind(&addr).bind(today).execute(&pool).await;
    let _ = sqlx::query("DELETE FROM daily_checkins WHERE address = $1 AND date_utc = $2").bind(&addr).bind(today).execute(&pool).await;

    // Create today's checkin first (idempotent)
    let _ = rewards_repo::create_daily_checkin(&pool, &addr, today).await.expect("checkin");

    let amount_wei = "1000000000000000000"; // 1e18
    let network = "97";

    // Spawn concurrent unique-claim attempts
    let mut handles = Vec::new();
    for _ in 0..10 {
        let p = pool.clone();
        let a = addr.clone();
        let am = amount_wei.to_string();
        let net = network.to_string();
        handles.push(tokio::spawn(async move {
            rewards_repo::create_claim_unique(&p, None, &a, &am, &net).await
        }));
    }

    // Collect results
    let mut created = 0usize;
    for h in handles {
        let res = h.await.expect("join").expect("db");
        if res.is_some() { created += 1; }
    }

    // Exactly one insert should succeed
    assert_eq!(created, 1, "exactly one claim should be created");

    // DB should contain only one claim for today
    let rows: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM claims WHERE address = $1 AND claim_date_utc = $2")
        .bind(&addr)
        .bind(today)
        .fetch_one(&pool)
        .await
        .expect("count");
    assert_eq!(rows.0, 1, "db should contain one claim for today");
}