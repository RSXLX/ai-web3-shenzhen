use actix_rt;
use actix_web::{test, http::header, HttpRequest};
use kmarket_backend::state::AppState;
use sqlx::Row;

#[actix_rt::test]
async fn test_post_finish_triggers_admin_settle_and_batch() {
    std::env::set_var("ADMIN_JWT_EMAIL", "admin@kmarket.local");
    std::env::set_var("ADMIN_JWT_SECRET", "dev_admin_secret");
    std::env::set_var("SERVER_ADDR", "127.0.0.1:8080");
    let app = AppState::new().await.unwrap();
    // create admin if not exists (state ensures)
    // create market and orders
    let mid_business = 700100i64;
    let rec = sqlx::query("INSERT INTO markets (market_id, title, option_a, option_b, start_time, end_time, status) VALUES ($1,$2,'Home','Away',NOW(),NOW()+interval '1 hour','active') RETURNING id")
        .bind(mid_business)
        .bind("Fixture 700100")
        .fetch_one(&app.db_pool)
        .await
        .unwrap();
    let mid_internal: i64 = rec.try_get("id").unwrap();
    // create user
    let uid: i64 = sqlx::query("INSERT INTO users (address, status) VALUES ($1,'active') RETURNING id")
        .bind("user_test_1")
        .fetch_one(&app.db_pool)
        .await
        .unwrap()
        .try_get("id").unwrap();
    // orders: one win option=1, one lose option=0
    let _ = sqlx::query("INSERT INTO orders (order_id, user_id, market_id, amount, odds, option, status) VALUES ($1,$2,$3,$4,$5,$6,'placed')")
        .bind(11111i64).bind(uid).bind(mid_internal)
        .bind(bigdecimal::BigDecimal::from(10)).bind(bigdecimal::BigDecimal::from(2)).bind(1i16)
        .execute(&app.db_pool).await;
    let _ = sqlx::query("INSERT INTO orders (order_id, user_id, market_id, amount, odds, option, status) VALUES ($1,$2,$3,$4,$5,$6,'placed')")
        .bind(22222i64).bind(uid).bind(mid_internal)
        .bind(bigdecimal::BigDecimal::from(10)).bind(bigdecimal::BigDecimal::from(2)).bind(0i16)
        .execute(&app.db_pool).await;

    // spin minimal server for handler call
    let srv = test::init_service(
        actix_web::App::new()
            .app_data(actix_web::web::Data::new(app.clone()))
            .route("/api/v1/sports/live/finish", actix_web::web::post().to(kmarket_backend::routes::sports_live::post_finish))
            .route("/api/v1/admin/markets/{id}/settle", actix_web::web::post().to(kmarket_backend::routes::admin_markets::settle_market))
            .route("/api/v1/admin/markets/{id}/settle-and-orders", actix_web::web::post().to(kmarket_backend::routes::admin_markets::settle_market_and_orders))
    ).await;

    let req = test::TestRequest::post()
        .uri("/api/v1/sports/live/finish")
        .set_json(&serde_json::json!({"market_id": mid_business.to_string(), "home": 1, "away": 0}))
        .to_request();
    let resp = test::call_service(&srv, req).await;
    assert!(resp.status().is_success());
    
    // verify market settled and orders settled
    let mrow = sqlx::query("SELECT status, winning_option FROM markets WHERE id = $1")
        .bind(mid_internal)
        .fetch_one(&app.db_pool).await.unwrap();
    let mstatus: String = mrow.try_get("status").unwrap();
    let winning: i16 = mrow.try_get("winning_option").unwrap();
    assert_eq!(mstatus, "settled");
    assert_eq!(winning, 1);
    let cnt_row = sqlx::query("SELECT COUNT(*) AS c FROM orders WHERE market_id = $1 AND status = 'settled'")
        .bind(mid_internal)
        .fetch_one(&app.db_pool).await.unwrap();
    let c: i64 = cnt_row.try_get("c").unwrap();
    assert_eq!(c, 2);
}