use std::{env, time::Duration};
use actix_web::{App, web};
use actix_web::test::{init_service, TestRequest, call_service};
use chrono::{Utc, Duration as ChronoDuration};
use jsonwebtoken::{Header, EncodingKey, encode};
use serde::Serialize;
use tokio::task::JoinSet;

#[derive(Serialize)]
struct Claims { sub: String, exp: usize, iat: usize }

#[actix_web::test]
async fn rewards_claim_route_is_idempotent_under_concurrency() {
    dotenv::dotenv().ok();
    // Prepare DB and env for onchain service (use dummy values; mint will likely fail but route idempotence should hold)
    let dsn = env::var("DATABASE_URL_TEST").ok().or_else(|| env::var("DATABASE_URL").ok()).expect("DATABASE_URL required");
    env::set_var("DATABASE_URL", &dsn);
    env::set_var("USER_JWT_SECRET", "dev_user_secret");
    env::set_var("RPC_URL", "http://127.0.0.1:8545");
    env::set_var("CHAIN_ID", "97");
    env::set_var("ADMIN_PRIVATE_KEY", "0x0000000000000000000000000000000000000000000000000000000000000001");
    env::set_var("KMARK_TOKEN_ADDRESS", "0x0000000000000000000000000000000000000000");
    env::set_var("MAX_GAS_PRICE", "20000000000");
    env::set_var("GAS_LIMIT", "200000");
    env::set_var("DAILY_REWARD_AMOUNT_KMARK", "1");

    // Initialize state and ensure tables
    let state = kmarket_backend::state::AppState::new().await.expect("app state");

    // Build minimal app with rewards scope
    let app = init_service(
        App::new()
            .app_data(web::Data::new(state.clone()))
            .service(
                web::scope("/api/v1")
                    .route("/rewards/claim", web::post().to(kmarket_backend::routes::rewards::claim))
            )
    ).await;

    // Prepare JWT for address
    let addr = "0x1111111111111111111111111111111111111111".to_string();
    let now = Utc::now();
    let claims = Claims {
        sub: addr.clone(),
        iat: now.timestamp() as usize,
        exp: (now + ChronoDuration::minutes(10)).timestamp() as usize,
    };
    let token = encode(&Header::default(), &claims, &EncodingKey::from_secret(b"dev_user_secret")).expect("encode jwt");

    // Fire N concurrent requests
    let mut set = JoinSet::new();
    let n = 8usize;
    for _ in 0..n {
        let app_ref = &app;
        let jwt = token.clone();
        set.spawn(async move {
            let req = TestRequest::post()
                .uri("/api/v1/rewards/claim")
                .insert_header(("Authorization", format!("Bearer {}", jwt)))
                .set_json(&serde_json::json!({}))
                .to_request();
            let resp = call_service(app_ref, req).await;
            let status = resp.status();
            let body = actix_web::body::to_bytes(resp.into_body()).await.unwrap_or_default();
            (status.as_u16(), String::from_utf8_lossy(&body).to_string())
        });
        // small jitter
        tokio::time::sleep(Duration::from_millis(10)).await;
    }

    // Collect responses
    let mut ok = 0usize;
    let mut server_error = 0usize;
    let mut claim_ids: Vec<String> = Vec::new();
    while let Some(res) = set.join_next().await {
        let (code, body) = res.expect("join");
        if code == 200 { ok += 1; }
        if code >= 500 { server_error += 1; }
        if let Ok(v) = serde_json::from_str::<serde_json::Value>(&body) {
            let cid = v.pointer("/data/claimId").and_then(|x| x.as_i64()).map(|x| x.to_string())
                .or_else(|| v.pointer("/claimId").and_then(|x| x.as_i64()).map(|x| x.to_string()));
            if let Some(id) = cid { claim_ids.push(id); }
        }
    }

    // At least one should succeed (200) depending on chain env; others may be 500 from mint failed, but must all reference same claim id
    assert!(ok >= 1, "at least one 200 OK expected");
    assert!(server_error + ok == n, "all responses accounted");
    claim_ids.sort(); claim_ids.dedup();
    assert_eq!(claim_ids.len(), 1, "all responses should refer to the same single claim id");
}