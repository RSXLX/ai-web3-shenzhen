use kmarket_backend::state::AppState;
use sqlx::Row;

#[actix_rt::test]
async fn test_cancel_close_updates_order_and_user() {
    let app = AppState::new().await.unwrap();
    let _ = sqlx::query("INSERT INTO users (address, status) VALUES ($1, 'active') ON CONFLICT DO NOTHING")
        .bind("test_user")
        .execute(&app.db_pool)
        .await;
    let uid: i64 = sqlx::query("SELECT id FROM users WHERE address = $1")
        .bind("test_user")
        .fetch_one(&app.db_pool)
        .await
        .unwrap()
        .try_get("id")
        .unwrap();
    let _ = sqlx::query("INSERT INTO markets (market_id, title, status) VALUES ($1, $2, 'active') ON CONFLICT DO NOTHING")
        .bind(1001i64)
        .bind("Fixture 1001")
        .execute(&app.db_pool)
        .await;
    let mid: i64 = sqlx::query("SELECT id FROM markets WHERE market_id = $1")
        .bind(1001i64)
        .fetch_one(&app.db_pool)
        .await
        .unwrap()
        .try_get("id")
        .unwrap();
    let row = sqlx::query("INSERT INTO orders (order_id, user_id, market_id, amount, odds, option, status, version) VALUES ($1,$2,$3,$4,$5,$6,'placed',0) RETURNING id")
        .bind(9999i64)
        .bind(uid)
        .bind(mid)
        .bind(sqlx::types::BigDecimal::from(10))
        .bind(sqlx::types::BigDecimal::from(2))
        .bind(0i16)
        .fetch_one(&app.db_pool)
        .await
        .unwrap();
    let oid: i64 = row.try_get("id").unwrap();
    let updated = kmarket_backend::repository::order_repo::OrderRepository::new(app.db_pool.clone())
        .cancel_with_close_fields(oid, 0, Some(12.0), Some(2.0), serde_json::json!({"t":"unit"}))
        .await
        .unwrap();
    assert!(matches!(updated.status, kmarket_backend::models::order::OrderStatus::Cancelled));
    let pnl: sqlx::types::BigDecimal = sqlx::query("SELECT close_pnl FROM orders WHERE id = $1")
        .bind(oid)
        .fetch_one(&app.db_pool)
        .await
        .unwrap()
        .try_get("close_pnl")
        .unwrap();
    assert_eq!(pnl.to_string(), "2");
}

#[actix_rt::test]
async fn test_liquidation_sets_status_and_fields() {
    let app = AppState::new().await.unwrap();
    let _ = sqlx::query("INSERT INTO users (address, status) VALUES ($1, 'active') ON CONFLICT DO NOTHING")
        .bind("liq_user")
        .execute(&app.db_pool)
        .await;
    let uid: i64 = sqlx::query("SELECT id FROM users WHERE address = $1")
        .bind("liq_user")
        .fetch_one(&app.db_pool)
        .await
        .unwrap()
        .try_get("id")
        .unwrap();
    let _ = sqlx::query("INSERT INTO markets (market_id, title, status, live_odds_home_bps, live_odds_away_bps) VALUES ($1, $2, 'active', 15000, 25000) ON CONFLICT DO NOTHING")
        .bind(2002i64)
        .bind("Fixture 2002")
        .execute(&app.db_pool)
        .await;
    let mid: i64 = sqlx::query("SELECT id FROM markets WHERE market_id = $1")
        .bind(2002i64)
        .fetch_one(&app.db_pool)
        .await
        .unwrap()
        .try_get("id")
        .unwrap();
    let row = sqlx::query("INSERT INTO orders (order_id, user_id, market_id, amount, odds, option, status, version) VALUES ($1,$2,$3,$4,$5,$6,'placed',0) RETURNING id")
        .bind(8888i64)
        .bind(uid)
        .bind(mid)
        .bind(sqlx::types::BigDecimal::from(10))
        .bind(sqlx::types::BigDecimal::from(2))
        .bind(0i16)
        .fetch_one(&app.db_pool)
        .await
        .unwrap();
    let oid: i64 = row.try_get("id").unwrap();
    let repo = kmarket_backend::repository::order_repo::OrderRepository::new(app.db_pool.clone());
    let updated = repo.liquidate_with_close_fields(oid, 0, Some(15.0), Some(5.0), Some("drawdown".to_string())).await.unwrap();
    assert!(matches!(updated.status, kmarket_backend::models::order::OrderStatus::Liquidated));
}