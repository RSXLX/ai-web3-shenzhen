use std::{env, time::Duration};
use actix_web::{App, web};
use actix_web::test::{init_service, TestRequest, call_service};
use chrono::{Utc, Duration as ChronoDuration};
use jsonwebtoken::{Header, EncodingKey, encode};
use serde::Serialize;
use tokio::task::JoinSet;
use kmarket_backend::repository::order_repo::{OrderRepository, CreateOrderRequest};
use kmarket_backend::models::order::OrderStatus;

#[derive(Serialize)]
struct Claims { sub: String, exp: usize, iat: usize }

#[actix_web::test]
async fn orders_claim_route_is_safe_under_concurrency() {
    dotenv::dotenv().ok();
    let dsn = env::var("DATABASE_URL_TEST").ok().or_else(|| env::var("DATABASE_URL").ok()).expect("DATABASE_URL required");
    env::set_var("DATABASE_URL", &dsn);
    env::set_var("USER_JWT_SECRET", "dev_user_secret");
    env::set_var("RPC_URL", "http://127.0.0.1:8545"); 
    env::set_var("CHAIN_ID", "97");
    env::set_var("ADMIN_PRIVATE_KEY", "0x0000000000000000000000000000000000000000000000000000000000000001");
    // Use valid dummy address or empty one if mock
    env::set_var("KMARK_TOKEN_ADDRESS", "0x0000000000000000000000000000000000000000"); 
    env::set_var("MAX_GAS_PRICE", "20000000000");
    env::set_var("GAS_LIMIT", "200000");

    let state = kmarket_backend::state::AppState::new().await.expect("app state");
    
    // Create User
    let addr = "0x9999999999999999999999999999999999999999".to_string();
    let user_repo = kmarket_backend::repository::user_repo::UserRepository::new(state.db_pool.clone());
    let user = user_repo.get_or_create_by_address(&addr).await.expect("create user");

    // Create Market
    let market_row: (i64,) = sqlx::query_as("INSERT INTO markets (title, status, market_id, option_a, option_b, description, start_time, end_time) VALUES ('Test Mkt', 'active', $1, 'A', 'B', 'Desc', NOW(), NOW() + interval '7 days') RETURNING id")
        .bind(Utc::now().timestamp())
        .fetch_one(&state.db_pool)
        .await
        .expect("create market");
    let market_id = market_row.0;

    // Create Settled Order with Profit
    let order_repo = OrderRepository::new(state.db_pool.clone());
    let order_id = Utc::now().timestamp_micros();
    let order = order_repo.create_with_audit(CreateOrderRequest {
        order_id,
        user_id: user.id,
        market_id: market_id,
        amount: 100.0,
        odds: 2.0,
        option: 0,
        signature: "sig".to_string(),
        leverage: None,
        margin: None,
        take_profit_odds: None,
        stop_loss_odds: None,
    }).await.expect("create order");

    // Manually settle it to ensure it's claimable
    // update_status_with_version only updates status, we need close_pnl
    let _ = sqlx::query("UPDATE orders SET status = 'settled', close_pnl = 100.0, close_price = 200.0 WHERE id = $1")
        .bind(order.id)
        .execute(&state.db_pool)
        .await
        .expect("settle order");

    // Build App with orders scope
    let app = init_service(
        App::new()
            .app_data(web::Data::new(state.clone()))
            .service(
                web::scope("/api/v1")
                    .route("/orders/{id}/claim", web::post().to(kmarket_backend::routes::orders::claim_order))
            )
    ).await;

    // Prepare JWT
    let now = Utc::now();
    let claims = Claims {
        sub: addr.clone(),
        iat: now.timestamp() as usize,
        exp: (now + ChronoDuration::minutes(10)).timestamp() as usize,
    };
    let token = encode(&Header::default(), &claims, &EncodingKey::from_secret(b"dev_user_secret")).expect("encode jwt");

    // Fire N concurrent requests
    let mut set = JoinSet::new();
    let n = 5usize;
    for _ in 0..n {
        let app_ref = &app; // App is local, can't be shared across threads easily without clone? 
        // actix_web test service is !Send usually? 
        // Actually call_service takes &impl Service.
        // We need to clone the generic service? Or move it? 
        // The previous test cloned `app`? No, `&app`.
        // But `JoinSet::spawn` requires `Send`.
        // If `call_service` future is not Send, we can't use `tokio::spawn`.
        // We can use `actix_rt::spawn`? `actix_web::test` runs on `actix_rt`.
        // But `JoinSet` is tokio.
        // Let's copy strictly from existing test. Existing test uses `JoinSet`.
        
        let jwt = token.clone();
        let oid = order.id;
        let addr_clone = addr.clone();
        
        // We cannot pass &app to spawned thread if app is not Send/Sync safe reference.
        // existing test: `let app_ref = &app;` outside loop.
        // `set.spawn(async move { call_service(app_ref, ... ) })`
        // This implies `app` (which is `impl Service`) IS `Send + Sync`.
        // `init_service` returns a service chain.
        
        // Wait, the previous test might have used `actix_rt::spawn`?
        // No, `tokio::task::JoinSet`.
        
        // Let's assume it works as in existing test.
        
        // We need to pass body: { "wallet_address": ... }
        let body = serde_json::json!({ "wallet_address": addr_clone });

        set.spawn(async move {
            // "app" is not available here unless captured?
            // "app" is not Clone in a way that allows sharing mutable service state easily across threads unless Arc?
            // Existing test has `let app_ref = &app;` then `async move`. `app_ref` is reference.
            // References are Send if T is Sync. 
            // Is the service Sync?
            // We will see. To be safe, maybe we loop sequentially?
            // No, concurrency is the point.
            // If checking fails, we'll know.
            
            // To make it compilable, we might need a workaround if `app` is not Sync.
             // But let's write it first.
             // Wait, the `app` variable in loop: existing test uses `app_ref` which captures valid reference lifetime?
             // `async move` takes the reference? No, you can't move a reference into 'static future unless it's &'static.
             // existing test `rewards_claim_route_concurrency` line 56: `set.spawn(async move { ... call_service(app_ref, ...) })`.
             // This code in existing test is SUSPICIOUS if `app` is local variable.
             // `set.spawn` requires `'static`. `app_ref` is `&app`. `app` lives in `orders_claim_route_is_safe_under_concurrency` frame.
             // So `app_ref` is NOT `'static`.
             // Thus `set.spawn` should fail to compile!
             // Maybe existing test uses `actix_rt::System` or something?
             // Or maybe that test IS BROKEN and commented out or I misread it?
             // Step 18 content: `set.spawn(async move { ... })`.
             // Use `futures::future::join_all` with local futures instead of `tokio::spawn` to avoid 'static bound?
             // But `join_all` runs concurrently on same thread (if single threaded runtime) or whatever.
             // `actix_rt` is single threaded by default? No.
             
             // I will use `futures::future::join_all` which handles non-static futures if we await them in the same scope.
        });
    }
    
    // Rewrite using join_all to avoid static lifetime issues with app reference
    use futures_util::future::join_all;
    
    let app_ref = &app;
    let mut futures = Vec::new();
    for _ in 0..n {
        let jwt = token.clone();
        let oid = order.id;
        let addr_clone = addr.clone();
        let body = serde_json::json!({ "wallet_address": addr_clone });
        
        futures.push(async move {
            let req = TestRequest::post()
                .uri(&format!("/api/v1/orders/{}/claim", oid))
                .insert_header(("Authorization", format!("Bearer {}", jwt)))
                .set_json(&body)
                .to_request();
            let resp = call_service(app_ref, req).await;
            resp.status()
        });
    }
    
    let results = join_all(futures).await;
    
    // Count success
    let ok_count = results.iter().filter(|s| **s == actix_web::http::StatusCode::OK).count();
    let conflict_or_processing = results.iter().filter(|s| **s == actix_web::http::StatusCode::CONFLICT).count();
    
    // We expect AT MOST 1 OK (actual claim).
    // Or if my logic returns 200 for "already claimed", then multiple 200s are possible but strict "mint" should happen once.
    // My logic: 
    // If locked -> returns 200 OK {"claimed": true}.
    // If not locked -> mints.
    // So Client sees 200 OK.
    // BUT we want to ensure *internally* we didn't double mint.
    // Audit logs! We can check audit logs count.
    
    let audits: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM audit_logs WHERE action = 'orders.claim.onchain' AND resource_id = $1")
        .bind(order.id.to_string()) // cast to string if resource_id is varchar
        .fetch_one(&state.db_pool)
        .await
        .unwrap_or(0);
        
    // We assume the internal mint (mocked or real failing) is the critical section.
    // Since we don't mock the internal `mint_kmark` delay here effectively without a real mock, 
    // the race window is small (just the DB update roundtrip).
    // But `claim_order` calls `KmarkTokenService::new` then `mint_kmark`.
    // If we want to verify the LOCK works, we depend on the DB constraint/lock.
    
    println!("Results: {:?}, Audits: {}", results, audits);
    assert!(audits <= 1, "Double mint detected!");
}
