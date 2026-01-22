
use actix_web::{test, web, App};
use kmarket_backend::routes::agent::chat::{chat, ChatRequest, ChatMessage};
use kmarket_backend::state::AppState;
use std::sync::Arc;
use tokio::sync::{RwLock, mpsc};
use std::collections::HashMap;
use sqlx::postgres::PgPoolOptions;
use kmarket_backend::onchain::chain_service::ChainService;
use kmarket_backend::onchain::nonce_manager::InMemoryNonceManager;
use kmarket_backend::onchain::provider_pool::{ProviderPool, NodeConfig};

#[actix_rt::test]
async fn test_chat_rate_limiting() {
    // 1. Create Lazy Pool (won't connect, but fine since chat doesn't use DB)
    let pool = PgPoolOptions::new().connect_lazy("postgres://fake:fake@localhost:5432/fake").unwrap();

    // 2. Mock ChainService components
    let node_configs = vec![NodeConfig { url: "http://localhost:8545".to_string(), priority: 0 }];
    let provider_pool = Arc::new(ProviderPool::new(node_configs).unwrap());
    let chain_service = Arc::new(ChainService::new(provider_pool, None));
    let nonce_manager = Arc::new(InMemoryNonceManager::new(chain_service.clone()));
    let (tx_sender, _) = mpsc::channel(1);

    // 3. Create AppState
    let app_state = AppState {
        db_pool: pool,
        live_channels: Arc::new(RwLock::new(HashMap::new())),
        sim_handles: Arc::new(RwLock::new(HashMap::new())),
        onchain_lock: Arc::new(tokio::sync::Mutex::new(())),
        chain_service,
        tx_sender,
        nonce_manager,
        rate_limiter: Arc::new(tokio::sync::Mutex::new(HashMap::new())),
    };

    // 4. Create App and Service
    let app = test::init_service(
        App::new()
            .app_data(web::Data::new(app_state.clone()))
            .route("/api/v1/agent/chat", web::post().to(chat))
    ).await;

    // 5. Send requests
    for i in 0..12 {
        let req = test::TestRequest::post()
            .uri("/api/v1/agent/chat")
            .set_json(ChatRequest {
                messages: vec![ChatMessage { role: "user".to_string(), content: "hello".to_string() }]
            })
            // Mock IP
            .peer_addr(std::net::SocketAddr::from(([127, 0, 0, 1], 12345)))
            .to_request();

        let resp = test::call_service(&app, req).await;
        
        if i < 10 {
            // First 10 might fail due to missing API KEY (Internal Server Error) 
            // OR succeed if we mocked the client (we didn't).
            // But they should NOT be 429.
            // Since we don't have DASHSCOPE_API_KEY env var set, it will panic at `expect` or return 500?
            // `expect` panics. Panic in handler returns 500 usually.
            assert_ne!(resp.status(), actix_web::http::StatusCode::TOO_MANY_REQUESTS);
        } else {
            // 11th and 12th should be 429
            assert_eq!(resp.status(), actix_web::http::StatusCode::TOO_MANY_REQUESTS);
        }
    }
}
