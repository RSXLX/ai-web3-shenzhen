use actix_rt;
use actix_web::{test};
use kmarket_backend::state::AppState;
use sqlx::Row;

#[actix_rt::test]
async fn test_compat_resolve_and_claim() {
    std::env::set_var("ADMIN_JWT_EMAIL", "admin@kmarket.local");
    std::env::set_var("ADMIN_JWT_SECRET", "dev_admin_secret");
    std::env::set_var("SERVER_ADDR", "127.0.0.1:8080");
    let app = AppState::new().await.unwrap();
    let mid_business = 800200i64;
    let rec = sqlx::query("INSERT INTO markets (market_id, title, option_a, option_b, start_time, end_time, status) VALUES ($1,$2,'Home','Away',NOW(),NOW()+interval '1 hour','active') RETURNING id")
        .bind(mid_business)
        .bind("Fixture 800200")
        .fetch_one(&app.db_pool)
        .await
        .unwrap();
    let mid_internal: i64 = rec.try_get("id").unwrap();
    let uid: i64 = sqlx::query("INSERT INTO users (address, status) VALUES ($1,'active') RETURNING id")
        .bind("user_test_2")
        .fetch_one(&app.db_pool)
        .await
        .unwrap()
        .try_get("id").unwrap();
    let _ = sqlx::query("INSERT INTO orders (order_id, user_id, market_id, amount, odds, option, status) VALUES ($1,$2,$3,$4,$5,$6,'placed')")
        .bind(33333i64).bind(uid).bind(mid_internal)
        .bind(bigdecimal::BigDecimal::from(10)).bind(bigdecimal::BigDecimal::from(2)).bind(1i16)
        .execute(&app.db_pool).await;

    let srv = test::init_service(
        actix_web::App::new()
            .app_data(actix_web::web::Data::new(app.clone()))
            .route("/api/v1/compat/markets/resolve", actix_web::web::post().to(kmarket_backend::routes::compat::resolve_market_compat))
            .route("/api/v1/admin/markets/{id}/settle", actix_web::web::post().to(kmarket_backend::routes::admin_markets::settle_market))
            .route("/api/v1/admin/markets/{id}/settle-and-orders", actix_web::web::post().to(kmarket_backend::routes::admin_markets::settle_market_and_orders))
            .route("/api/v1/compat/positions/claim", actix_web::web::post().to(kmarket_backend::routes::compat::claim_position_compat))
    ).await;

    let req_resolve = test::TestRequest::post()
        .uri("/api/v1/compat/markets/resolve")
        .set_json(&serde_json::json!({"fixture_id": mid_business, "result": 1}))
        .to_request();
    let resp_resolve = test::call_service(&srv, req_resolve).await;
    assert!(resp_resolve.status().is_success());

    let mrow = sqlx::query("SELECT status FROM markets WHERE id = $1")
        .bind(mid_internal)
        .fetch_one(&app.db_pool).await.unwrap();
    let mstatus: String = mrow.try_get("status").unwrap();
    assert_eq!(mstatus, "settled");

    let req_claim = test::TestRequest::post()
        .uri("/api/v1/compat/positions/claim")
        .set_json(&serde_json::json!({"order_id": 0, "wallet_address": "user_test_2", "payout": 20.0}))
        .to_request();
    let resp_claim = test::call_service(&srv, req_claim).await;
    assert!(resp_claim.status().is_success());
}