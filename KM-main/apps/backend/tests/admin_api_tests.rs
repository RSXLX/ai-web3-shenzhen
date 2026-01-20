use actix_web::{test, body::to_bytes, http::header::{HeaderValue, AUTHORIZATION}, web};
use kmarket_backend::state::AppState;
use kmarket_backend::routes::{admin_auth, admin_markets, admin_orders, admin_users};
use serde_json::Value;
use std::time::Instant;

#[actix_rt::test]
async fn admin_login_and_list_endpoints() {
    let state = AppState::new().await.expect("init state");

    // 登录获取 token（默认管理员: admin@kmarket.local / admin123）
    let login_req = admin_auth::LoginRequest { email: "admin@kmarket.local".into(), password: "admin123".into() };
    let login_resp = admin_auth::login(web::Data::new(state.clone()), web::Json(login_req)).await.unwrap();
    let body: Value = {
        let b = to_bytes(login_resp.into_body()).await.unwrap();
        serde_json::from_slice(&b).unwrap()
    };
    let token = body.get("data").and_then(|d| d.get("token")).and_then(|t| t.as_str()).unwrap_or("");
    assert!(!token.is_empty(), "token should be issued");

    // 构造带授权的请求
    let req = test::TestRequest::default()
        .insert_header((AUTHORIZATION, HeaderValue::from_str(&format!("Bearer {}", token)).unwrap()))
        .to_http_request();

    // Markets 列表（功能/性能）
    let qs = admin_markets::AdminMarketsQuery { page: Some(1), limit: Some(10), status: Some("active".into()), q: Some("NBA".into()) };
    let t0 = Instant::now();
    let resp = admin_markets::list_markets(req.clone(), web::Data::new(state.clone()), web::Query(qs)).await.unwrap();
    let dur = t0.elapsed();
    let mbody: Value = {
        let b = to_bytes(resp.into_body()).await.unwrap();
        serde_json::from_slice(&b).unwrap()
    };
    assert!(mbody.get("success").and_then(|s| s.as_bool()).unwrap_or(false));
    // Orders：日期范围 + 排序
    let oqs2 = admin_orders::AdminOrdersQuery {
        page: Some(1), limit: Some(10), status: None, user: None, market_id: None,
        date_begin: Some(chrono::Utc::now() - chrono::Duration::days(7)),
        date_end: Some(chrono::Utc::now()),
        sort_by: Some("created_at".into()), sort_dir: Some("desc".into()),
    };
    let _ = admin_orders::list_orders(req.clone(), web::Data::new(state.clone()), web::Query(oqs2)).await.unwrap();
    assert!(mbody.get("data").is_some());
    assert!(dur.as_millis() < 500, "markets list should respond <500ms, got {}ms", dur.as_millis());

    // Orders 列表（参数兼容）
    let oqs = admin_orders::AdminOrdersQuery {
        page: Some(1),
        limit: Some(10),
        status: Some("open".into()),
        user: Some("0x".into()),
        market_id: Some(1),
        date_begin: None,
        date_end: None,
        sort_by: Some("created_at".into()),
        sort_dir: Some("desc".into()),
    };
    let oresp = admin_orders::list_orders(req.clone(), web::Data::new(state.clone()), web::Query(oqs)).await.unwrap();
    let obody: Value = {
        let b = to_bytes(oresp.into_body()).await.unwrap();
        serde_json::from_slice(&b).unwrap()
    };
    assert!(obody.get("success").and_then(|s| s.as_bool()).unwrap_or(false));
    assert!(obody.get("data").is_some());

    // Users 列表（布尔与模糊）
    let uqs = admin_users::AdminUsersQuery { page: Some(1), limit: Some(10), status: Some("active".into()), blacklisted: Some(false), whitelisted: Some(false), q: Some("admin".into()) };
    let uresp = admin_users::list_users(req.clone(), web::Data::new(state.clone()), web::Query(uqs)).await.unwrap();
    let ubody: Value = {
        let b = to_bytes(uresp.into_body()).await.unwrap();
        serde_json::from_slice(&b).unwrap()
    };
    assert!(ubody.get("success").and_then(|s| s.as_bool()).unwrap_or(false));
    assert!(ubody.get("data").is_some());
}

#[actix_rt::test]
async fn admin_unauthorized_and_injection() {
    let state = AppState::new().await.expect("init state");

    // 未授权应返回 401
    let req = test::TestRequest::default().to_http_request();
    let qs = admin_markets::AdminMarketsQuery { page: Some(1), limit: Some(10), status: None, q: None };
    let err = admin_markets::list_markets(req.clone(), web::Data::new(state.clone()), web::Query(qs)).await.err().expect("should be unauthorized");
    let status = err.error_response().status();
    assert_eq!(status, actix_web::http::StatusCode::UNAUTHORIZED);

    // 注入字符的模糊查询不应崩溃
    // 准备授权头
    let login_req = admin_auth::LoginRequest { email: "admin@kmarket.local".into(), password: "admin123".into() };
    let login_resp = admin_auth::login(web::Data::new(state.clone()), web::Json(login_req)).await.unwrap();
    let body: Value = {
        let b = to_bytes(login_resp.into_body()).await.unwrap();
        serde_json::from_slice(&b).unwrap()
    };
    let token = body.get("data").and_then(|d| d.get("token")).and_then(|t| t.as_str()).unwrap_or("");
    let req2 = test::TestRequest::default()
        .insert_header((AUTHORIZATION, HeaderValue::from_str(&format!("Bearer {}", token)).unwrap()))
        .to_http_request();

    let inj = "'; DROP TABLE markets; --".to_string();
    let qs2 = admin_markets::AdminMarketsQuery { page: Some(1), limit: Some(10), status: None, q: Some(inj) };
    let resp = admin_markets::list_markets(req2.clone(), web::Data::new(state.clone()), web::Query(qs2)).await.unwrap();
    let mbody: Value = {
        let b = to_bytes(resp.into_body()).await.unwrap();
        serde_json::from_slice(&b).unwrap()
    };
    assert!(mbody.get("success").and_then(|s| s.as_bool()).unwrap_or(false));
}