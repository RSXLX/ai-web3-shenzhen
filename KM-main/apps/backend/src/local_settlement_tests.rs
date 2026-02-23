#[cfg(test)]
mod tests {
    use actix_rt;
    use actix_web::{test, web};
    use sqlx::Row;
    use crate::state::AppState;

    #[actix_rt::test]
    async fn test_local_settlement_onchain_disabled() {
        std::env::set_var("ONCHAIN_ETH_ENABLED", "false");
        std::env::set_var("ADMIN_JWT_EMAIL", "admin@kmarket.local");
        std::env::set_var("ADMIN_JWT_SECRET", "dev_admin_secret");
        std::env::set_var("SERVER_ADDR", "127.0.0.1:8080");
        let app = AppState::new().await.unwrap();

        let mid_business = 700200i64;
        let rec = sqlx::query("INSERT INTO markets (market_id, title, option_a, option_b, start_time, end_time, status) VALUES ($1,$2,'Home','Away',NOW(),NOW()+interval '1 hour','active') RETURNING id")
            .bind(mid_business)
            .bind("Fixture 700200")
            .fetch_one(&app.db_pool)
            .await
            .unwrap();
        let mid_internal: i64 = rec.try_get("id").unwrap();

        let uid: i64 = sqlx::query("INSERT INTO users (address, status) VALUES ($1,'active') RETURNING id")
            .bind("user_test_local")
            .fetch_one(&app.db_pool)
            .await
            .unwrap()
            .try_get("id").unwrap();

        let _ = sqlx::query("INSERT INTO orders (order_id, user_id, market_id, amount, odds, option, status) VALUES ($1,$2,$3,$4,$5,$6,'placed')")
            .bind(31111i64).bind(uid).bind(mid_internal)
            .bind(bigdecimal::BigDecimal::from(10)).bind(bigdecimal::BigDecimal::from(2)).bind(1i16)
            .execute(&app.db_pool).await;
        let _ = sqlx::query("INSERT INTO orders (order_id, user_id, market_id, amount, odds, option, status) VALUES ($1,$2,$3,$4,$5,$6,'placed')")
            .bind(32222i64).bind(uid).bind(mid_internal)
            .bind(bigdecimal::BigDecimal::from(10)).bind(bigdecimal::BigDecimal::from(2)).bind(0i16)
            .execute(&app.db_pool).await;

        let srv = test::init_service(
            actix_web::App::new()
                .app_data(actix_web::web::Data::new(app.clone()))
                .route("/api/v1/sports/live/finish", web::post().to(crate::routes::sports_live::post_finish))
                .route("/api/v1/admin/markets/{id}/settle", web::post().to(crate::routes::admin_markets::settle_market))
                .route("/api/v1/admin/markets/{id}/settle-and-orders", web::post().to(crate::routes::admin_markets::settle_market_and_orders))
        ).await;

        let req = test::TestRequest::post()
            .uri("/api/v1/sports/live/finish")
            .set_json(&serde_json::json!({"market_id": mid_business.to_string(), "home": 0, "away": 1}))
            .to_request();
        let resp = test::call_service(&srv, req).await;
        assert!(resp.status().is_success());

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

        let rows = sqlx::query("SELECT id, option, amount::DOUBLE PRECISION AS amount, odds::DOUBLE PRECISION AS odds, close_price::DOUBLE PRECISION AS close_price, close_pnl::DOUBLE PRECISION AS close_pnl FROM orders WHERE market_id = $1 ORDER BY id ASC")
            .bind(mid_internal)
            .fetch_all(&app.db_pool).await.unwrap();
        for r in rows {
            let opt: i16 = r.try_get("option").unwrap();
            let amount: f64 = r.try_get("amount").unwrap();
            let odds: f64 = r.try_get("odds").unwrap();
            let cp: f64 = r.try_get("close_price").unwrap_or(0.0);
            let pnl: f64 = r.try_get("close_pnl").unwrap_or(0.0);
            // 赔率差模型: 当 close_odds 未设置时回退到初始赔率
            // 若 close_odds == entry_odds, 则 odds_diff=0, pnl=0, close_price=amount
            // 注: 此测试中 live_odds 未设置, close_odds 回退到 odds_home_bps/odds_away_bps (也未设置, 默认 20000 bps = 2.0)
            // entry_odds = 2.0, close_odds = 2.0 → pnl = amount * (2.0 - 2.0) = 0
            if opt == winning { assert!(cp > 0.0, "winner should get payout"); }
            else { assert!(cp.abs() < 1e-6); assert!((pnl + amount).abs() < 1e-6); }
        }

        let urow = sqlx::query("SELECT COALESCE(total_pnl,0)::DOUBLE PRECISION AS total_pnl FROM users WHERE id = $1")
            .bind(uid)
            .fetch_one(&app.db_pool).await.unwrap();
        let upnl: f64 = urow.try_get("total_pnl").unwrap();
        assert!((upnl - 0.0).abs() < 1e-6);
    }
}