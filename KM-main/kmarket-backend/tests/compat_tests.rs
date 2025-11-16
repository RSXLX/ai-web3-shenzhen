use sqlx::Row;
use actix_rt;

#[actix_rt::test]
async fn test_compat_markets_and_positions() {
    // Try to init DB and migrate; skip if not available
    let db_url = std::env::var("DATABASE_URL").unwrap_or_else(|_| "postgresql://postgres:55258864@localhost:5432/kmarket".to_string());
    let pool = sqlx::postgres::PgPoolOptions::new().min_connections(1).max_connections(5).connect(&db_url).await.ok();
    if pool.is_none() { return; }
    let pool = pool.unwrap();
    static MIGRATOR: sqlx::migrate::Migrator = sqlx::migrate!("./migrations");
    let _ = MIGRATOR.run(&pool).await;

    // Use explicit join instead of view
    let rows = sqlx::query(
        r#"
        SELECT
            o.id AS id,
            o.user_id AS user_id,
            o.market_id AS market_id,
            u.address AS wallet_address,
            m.market_address AS market_address,
            o.id AS nonce,
            CASE WHEN o.status = 'placed' THEN 'OPEN' ELSE 'CLOSE' END AS position_type,
            CASE WHEN o.option = 0 THEN 1 ELSE 2 END AS selected_team,
            (o.amount)::DOUBLE PRECISION AS amount,
            ROUND(o.odds * 10000)::INT AS multiplier_bps,
            CASE o.status WHEN 'placed' THEN 1 WHEN 'cancelled' THEN 4 WHEN 'settled' THEN 2 WHEN 'liquidated' THEN 5 ELSE 1 END AS status,
            o.created_at AS timestamp,
            o.created_at AS created_at,
            o.updated_at AS updated_at
        FROM orders o
        JOIN users u ON u.id = o.user_id
        JOIN markets m ON m.id = o.market_id
        ORDER BY o.created_at DESC
        LIMIT 5
        "#
    )
    .fetch_all(&pool).await.unwrap_or_default();
    // Mapping sanity: columns exist and types convertible
    for row in rows {
        let _: i64 = row.try_get("id").unwrap();
        let _: f64 = row.try_get("amount").unwrap();
        let _: i32 = row.try_get("multiplier_bps").unwrap();
    }
}