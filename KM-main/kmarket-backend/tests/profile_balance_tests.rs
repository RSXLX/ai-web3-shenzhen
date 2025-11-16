use actix_web::{web, HttpResponse};
use kmarket_backend::{state::AppState, repository::user_repo::{UserRepository, CreateUserRequest}};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;

#[path = "common/helpers.rs"]
mod helpers;

#[actix_rt::test]
async fn test_profile_get_put_by_address() {
    let Some(pool) = helpers::maybe_init_test_db().await else { return; };
    let state = AppState { db_pool: pool.clone(), live_channels: Arc::new(RwLock::new(HashMap::new())), sim_handles: Arc::new(RwLock::new(HashMap::new())) };
    let data = web::Data::new(state);

    // seed user
    let repo = UserRepository::new(pool.clone());
    let user = repo.create(CreateUserRequest { address: "0xprofile".into(), username: Some("u".into()), email: Some("u@km.local".into()), password_hash: None, salt: None, status: Some("active".into()) }).await.unwrap();

    // GET profile
    let resp = kmarket_backend::routes::users::get_user_profile(data.clone(), web::Path::from(kmarket_backend::routes::users::AddressPath { address: "0xprofile".into() })).await.unwrap();
    assert_eq!(resp.status(), actix_web::http::StatusCode::OK);

    // PUT profile with correct version
    let body = kmarket_backend::routes::users::UpdateProfileBody { expected_version: user.version, username: Some("u2".into()), email: Some("u2@km.local".into()) };
    let resp2 = kmarket_backend::routes::users::update_user_profile(data.clone(), web::Path::from(kmarket_backend::routes::users::AddressPath { address: "0xprofile".into() }), web::Json(body)).await.unwrap();
    assert_eq!(resp2.status(), actix_web::http::StatusCode::OK);
}

#[actix_rt::test]
async fn test_wallet_balance_get() {
    let Some(pool) = helpers::maybe_init_test_db().await else { return; };
    let state = AppState { db_pool: pool.clone(), live_channels: Arc::new(RwLock::new(HashMap::new())), sim_handles: Arc::new(RwLock::new(HashMap::new())) };
    let data = web::Data::new(state);

    // seed balances
    let _ = sqlx::query("INSERT INTO wallet_balances (wallet_address, mint, amount_base, decimals) VALUES ($1,$2,$3,$4)")
        .bind("0xbal")
        .bind("USDC")
        .bind("1000000")
        .bind(6)
        .execute(&data.db_pool)
        .await;

    let resp = kmarket_backend::routes::wallet_balance::get_wallet_balances(data.clone(), web::Path::from(kmarket_backend::routes::wallet_balance::AddrPath { address: "0xbal".into() }), web::Query(kmarket_backend::routes::wallet_balance::ListQuery { mint: None, limit: Some(10), offset: Some(0) })).await.unwrap();
    assert_eq!(resp.status(), actix_web::http::StatusCode::OK);
}