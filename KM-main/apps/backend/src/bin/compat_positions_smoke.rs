use actix_web::{web};
use sqlx::Row;
use kmarket_backend::{state::AppState, routes::compat::{get_frontend_positions_by_wallet, PositionsByWalletQuery}};
use actix_web::body::to_bytes;

#[tokio::main]
async fn main() {
    if std::env::var("DATABASE_URL").is_err() {
        eprintln!("ERROR: DATABASE_URL not set");
        std::process::exit(1);
    }
    let state = AppState::new().await.expect("state init");
    let addr = std::env::var("TEST_WALLET_ADDRESS").unwrap_or_else(|_| "0x53C1844Af058fE3B3195e49fEC8f97E0a4F87772".to_string());
    let market_id_env = std::env::var("TEST_MARKET_ID").ok().and_then(|s| s.parse::<i64>().ok());

    // Ensure user exists
    let user_repo = kmarket_backend::repository::user_repo::UserRepository::new(state.db_pool.clone());
    let user = user_repo.get_or_create_by_address(&addr.to_ascii_lowercase()).await.expect("user");

    // Ensure market exists
    let market_id: i64 = if let Some(mid) = market_id_env { mid } else {
        let ts = chrono::Utc::now().timestamp();
        let row = sqlx::query("INSERT INTO markets (market_id, title, home_name, away_name, status) VALUES ($1, $2, $3, $4, 'active') RETURNING id")
            .bind(ts)
            .bind(format!("Fixture {}", ts))
            .bind("Home")
            .bind("Away")
            .fetch_one(&state.db_pool)
            .await
            .expect("insert market");
        row.try_get("id").unwrap_or(0)
    };

    // Insert an order for the user if none exists in market
    let exists: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM orders WHERE user_id = $1 AND market_id = $2")
        .bind(user.id)
        .bind(market_id)
        .fetch_one(&state.db_pool)
        .await
        .expect("count orders");
    if exists.0 == 0 {
        let ord_repo = kmarket_backend::repository::order_repo::OrderRepository::new(state.db_pool.clone());
        let req = kmarket_backend::repository::order_repo::CreateOrderRequest { 
            order_id: chrono::Utc::now().timestamp_millis(), 
            user_id: user.id, 
            market_id, 
            fixture_id: None,
            amount: 10.0, 
            odds: 1.85, 
            option: 0,
            signature: String::new(),
            leverage: None,
            margin: None,
            take_profit_odds: None,
            stop_loss_odds: None,
        };
        let _order = ord_repo.create(req).await.expect("create order");
    }

    // Call handler
    let q = PositionsByWalletQuery { wallet_address: Some(addr.clone()), status: None, fixture_id: None, market_id: Some(market_id), page: Some(1), limit: Some(50) };
    let resp = get_frontend_positions_by_wallet(web::Data::new(state.clone()), web::Query(q)).await.expect("resp");
    println!("Status: {}", resp.status());
    let bytes = to_bytes(resp.into_body()).await.expect("bytes");
    println!("Body: {}", String::from_utf8_lossy(&bytes));
}