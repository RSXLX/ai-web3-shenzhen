#![allow(warnings)]
use actix_web::{App, HttpServer, web, middleware};
use actix_files::Files;
use actix_cors::Cors;
use tracing_subscriber;

mod state;
mod routes;
mod repository;
mod models;
mod utils;
mod risk_daemon;
mod claims_worker;
mod payout_worker;
mod limit_order_daemon;
mod order_recovery_daemon;
mod tp_sl_daemon;
mod onchain;

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    dotenv::dotenv().ok();

    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::from_default_env()
                .add_directive(tracing::Level::INFO.into())
        )
        .init();

    let app_state = state::AppState::new()
        .await
        .expect("Failed to initialize AppState");

    // Recover pending orders
    let _ = onchain::tx_worker::recover_pending_orders(&app_state.db_pool, &app_state.tx_sender).await;

    let _ = routes::sports_live::ensure_odds_ticks_table(&app_state).await;

    let server_addr = std::env::var("SERVER_ADDR")
        .unwrap_or_else(|_| "127.0.0.1:8080".to_string());
    tracing::info!("Server listening on http://{}", server_addr);

    // 壁纸静态目录：可通过环境变量 WALLPAPER_DIR 覆盖；默认指向前端仓库中的资源目录
    // 注意：默认目录名按现有路径拼写为 "wallpapaer"
    let wallpaper_dir = std::env::var("WALLPAPER_DIR")
        .unwrap_or_else(|_| "../fronted/lib/wallpapaer".to_string());

    let _risk = risk_daemon::spawn_risk_daemon(app_state.clone());
    let _claims = claims_worker::spawn_claims_worker(std::sync::Arc::new(app_state.clone()));
    let _payout = payout_worker::spawn_payout_worker(std::sync::Arc::new(app_state.clone()));
    let _limit_order = limit_order_daemon::spawn_limit_order_daemon(std::sync::Arc::new(app_state.clone()));
    let _recovery = order_recovery_daemon::spawn_order_recovery_daemon(std::sync::Arc::new(app_state.clone()));
    let _tp_sl = tp_sl_daemon::spawn_tp_sl_daemon(std::sync::Arc::new(app_state.clone()));

    // CORS配置: 支持通过FRONTEND_URL环境变量指定前端域名
    // 开发环境可以不设置FRONTEND_URL,默认允许所有源
    let frontend_url = std::env::var("FRONTEND_URL").ok();

    HttpServer::new(move || {
        let cors = if let Some(ref url) = frontend_url {
            tracing::info!("CORS configured for frontend: {}", url);
            Cors::default()
                .allowed_origin(url)
                .allowed_methods(vec!["GET", "POST", "PUT", "DELETE", "OPTIONS"])
                .allowed_headers(vec![
                    actix_web::http::header::AUTHORIZATION,
                    actix_web::http::header::CONTENT_TYPE,
                    actix_web::http::header::ACCEPT,
                    actix_web::http::header::HeaderName::from_static("x-payment"),
                    actix_web::http::header::HeaderName::from_static("x-requested-with"),
                ])
                .allowed_header(actix_web::http::header::HeaderName::from_static("x-no-401-auto"))
                .supports_credentials()
                .max_age(3600)
        } else {
            let dev_origin = std::env::var("DEV_FRONTEND_URL").unwrap_or_else(|_| "http://localhost:5173".to_string());
            tracing::info!("CORS configured for development frontend: {}", dev_origin);
            Cors::default()
                .allowed_origin(&dev_origin)
                .allowed_methods(vec!["GET", "POST", "PUT", "DELETE", "OPTIONS"])
                .allowed_headers(vec![
                    actix_web::http::header::AUTHORIZATION,
                    actix_web::http::header::CONTENT_TYPE,
                    actix_web::http::header::ACCEPT,
                    actix_web::http::header::HeaderName::from_static("x-payment"),
                    actix_web::http::header::HeaderName::from_static("x-requested-with"),
                ])
                .allowed_header(actix_web::http::header::HeaderName::from_static("x-no-401-auto"))
                .supports_credentials()
                .max_age(3600)
        };

        App::new()
            .app_data(web::Data::new(app_state.clone()))
            .wrap(cors)
            .wrap(middleware::Logger::default())
            .wrap(middleware::Compress::default())
            .route("/leaderboard", web::get().to(routes::leaderboard::alias_list))
            .route("/leaderboard/{address}", web::get().to(routes::leaderboard::alias_one))
            // 静态壁纸服务：直接映射文件系统目录到 /api/wallpaper
            .service(
                Files::new("/api/wallpaper", wallpaper_dir.clone())
                    .prefer_utf8(true)
                    .use_last_modified(true)
            )
            // 头像静态目录
            .service(
                Files::new("/uploads/avatars", "./public/uploads/avatars")
                    .prefer_utf8(true)
                    .use_last_modified(true)
            )
            .service(
                web::scope("/api/v1")
                    .route("/markets", web::get().to(routes::markets::get_markets))
                    .route("/markets", web::post().to(routes::markets::create_market))
                    .route("/markets/{id}", web::get().to(routes::markets::get_market_detail))
                    .route("/markets/{id}", web::delete().to(routes::markets::delete_market))
                    .route("/markets/{id}", web::put().to(routes::markets::update_market_status))
                    .route("/markets/{id}/stats", web::get().to(routes::markets::get_market_stats))
                    .route("/markets/raw/by-market-id", web::get().to(routes::markets::get_market_raw_by_market_id))
                    .route("/orders", web::post().to(routes::orders::create_order))
                    .route("/orders/address", web::post().to(routes::orders::create_order_by_address))
                    .route("/orders/sign-message", web::get().to(routes::orders::get_sign_message_template))
                    .route("/orders/{id}", web::get().to(routes::orders::get_order))
                    .route("/orders/{id}", web::put().to(routes::orders::update_order_status))
                    .route("/orders/{id}", web::delete().to(routes::orders::delete_order))
                    .route("/orders/{id}/claim", web::post().to(routes::orders::claim_order))
                    .route("/orders/{id}/claim-status", web::get().to(routes::orders::get_claim_status))
                    .route("/orders/{id}/cash-out-quote", web::get().to(routes::orders::get_cash_out_quote))
                    .route("/orders/{id}/cash-out", web::post().to(routes::orders::execute_cash_out))
                    .route("/users/{address}/orders", web::get().to(routes::orders::get_user_orders))
                    .route("/users/{address}/stats", web::get().to(routes::orders::get_user_stats))
                    .route("/users/stats", web::get().to(routes::orders::get_user_stats_by_query))
                    .route("/users", web::post().to(routes::users::create_user))
                    .route("/users/{id}", web::get().to(routes::users::get_user))
                    .route("/users/{id}", web::put().to(routes::users::update_user_email))
                    .route("/users/{id}", web::delete().to(routes::users::delete_user))
                    .route("/users/{address}/profile", web::get().to(routes::users::get_user_profile))
                    .route("/users/{address}/profile", web::put().to(routes::users::update_user_profile))
                    .route("/users/{address}/avatar", web::post().to(routes::users::upload_avatar))
                    .route("/users/{address}/social/twitter", web::delete().to(routes::users::disconnect_twitter))
                    // 本地KMARK余额API
                    .route("/users/{address}/balance", web::get().to(routes::users::get_user_balance))
                    .route("/users/{address}/balance/reset", web::post().to(routes::users::reset_user_balance))
                    // Leaderboard
                    .route("/leaderboard", web::get().to(routes::leaderboard::list))
                    .route("/leaderboard/{address}", web::get().to(routes::leaderboard::get_one))
                    .route("/sports/fixtures", web::get().to(routes::sports::get_fixtures))
                    .route("/sports/nba/teams", web::get().to(routes::sports::get_nba_teams))
                    .route("/sports/teams/{id}", web::get().to(routes::sports::get_team_details))
                    .route("/sports/nba/players", web::get().to(routes::sports::get_nba_players))
                    .route("/sports/live/scores", web::post().to(routes::sports_live::post_scores))
                    .route("/sports/live/odds", web::post().to(routes::sports_live::post_odds))
                    .route("/sports/live/events", web::post().to(routes::sports_live::post_events))
                    .route("/sports/live/finish", web::post().to(routes::sports_live::post_finish))
                    .route("/sports/live/stream", web::get().to(routes::sports_live::stream))
                    .route("/sports/live/ws", web::get().to(routes::sports_live::ws_stream))
                    .route("/sports/live/view", web::get().to(routes::sports_live::view))
                    .route("/sports/live/odds/random", web::get().to(routes::sports_live::get_random_odds))
                    .route("/sports/history/odds", web::get().to(routes::sports_live::get_history_odds))
            .route("/sports/history/events", web::get().to(routes::sports_live::get_history_events))
                    // SSE 事件推送
                    .route("/events/stream", web::get().to(routes::sse_events::events_stream))
                    .route("/events/ping", web::post().to(routes::sse_events::ping_event))
                    .route("/odds_ticks/history", web::get().to(routes::sports_live::get_odds_ticks_history))
                    .route("/odds_ticks/latest", web::get().to(routes::sports_live::get_odds_ticks_latest))
                    .route("/sports/live/sim/start", web::post().to(routes::sports_live::sim_start))
                    .route("/sports/live/sim/stop", web::post().to(routes::sports_live::sim_stop))
                    .route("/auth/wallet/login", web::post().to(routes::user_auth::wallet_login))
                    .route("/auth/siwe/nonce", web::get().to(routes::user_auth::siwe_nonce))
                    .route("/auth/siwe/verify", web::post().to(routes::user_auth::siwe_verify))
                    .route("/auth/logout", web::post().to(routes::user_auth::logout))
                                        .route("/rewards/config", web::get().to(routes::rewards::get_config))

                    .route("/rewards/checkin", web::post().to(routes::rewards::checkin_write))

                    .route("/rewards/claim", web::post().to(routes::rewards::claim))
                    .route("/rewards/claim/status", web::get().to(routes::rewards::claim_status))

                    .route("/rewards/status", web::get().to(routes::rewards::status))

                    .route("/rewards/history", web::get().to(routes::rewards::history))

                    .route("/rewards/calendar", web::get().to(routes::rewards::calendar))
                    .route("/wallets/{address}/kmark_balance", web::get().to(routes::wallet::kmark_balance))
                    .route("/wallets/{address}/allowance", web::get().to(routes::wallet::kmark_allowance))
                    .route("/auth/session/exchange", web::post().to(routes::session_exchange::exchange))
                    .route("/admin/auth/login", web::post().to(routes::admin_auth::login))
                    // Admin markets
                    .route("/admin/markets", web::get().to(routes::admin_markets::list_markets))
                    .route("/admin/markets", web::post().to(routes::admin_markets::create_market))
                    .route("/admin/markets/create-nba", web::post().to(routes::admin_markets::create_nba_manual))
                    .route("/admin/markets/{id}", web::get().to(routes::admin_markets::get_market_detail))
                    .route("/admin/markets/{id}", web::put().to(routes::admin_markets::update_market))
                    .route("/admin/markets/{id}/deactivate", web::post().to(routes::admin_markets::deactivate_market))
                    .route("/admin/markets/dedupe", web::post().to(|state: web::Data<state::AppState>, body: web::Json<routes::admin_maintenance::DedupeBody>, req: actix_web::HttpRequest| async move { routes::admin_maintenance::dedupe_markets(state, body, req).await }))
                    .service(routes::admin_maintenance::inspect_markets)
                    .route("/admin/markets/{id}/settle", web::post().to(routes::admin_markets::settle_market))
                    .route("/admin/markets/{id}/settle-and-orders", web::post().to(routes::admin_markets::settle_market_and_orders))
                    .route("/admin/markets/{id}/bind_onchain", web::post().to(routes::admin_markets::bind_onchain))
                    .route("/admin/markets/binding-suggestions", web::get().to(routes::admin_markets::binding_suggestions))
                    .route("/admin/markets/{id}/onchain-settle-retry", web::post().to(routes::admin_markets::onchain_settle_retry))
                    // Admin onchain operations
                    .route("/admin/onchain/markets/create", web::post().to(routes::admin_onchain::create_market_onchain))
                    .route("/admin/onchain/markets/create-market", web::post().to(routes::admin_onchain::create_nba_market_and_bind_onchain))
                    .route("/admin/onchain/markets/{id}/status", web::put().to(routes::admin_onchain::update_market_status_onchain))
                    .route("/admin/onchain/markets/{id}/settle", web::post().to(routes::admin_onchain::settle_market_onchain))
                    .route("/admin/onchain/markets/{id}/cancel", web::post().to(routes::admin_onchain::cancel_market_onchain))
                    .route("/admin/onchain/markets/{id}/withdraw-fee", web::post().to(routes::admin_onchain::withdraw_platform_fee_onchain))
                    // Public onchain creation (service token protected)
                    .route("/onchain/public/markets/create", web::post().to(routes::admin_onchain::create_market_onchain_public))
                    .route("/onchain/public/markets/{id}/status", web::put().to(routes::admin_onchain::update_market_status_onchain_public))
                    .route("/onchain/public/markets/{id}/settle", web::post().to(routes::admin_onchain::settle_market_onchain_public))
                    .route("/onchain/public/markets/{id}/bind", web::post().to(routes::admin_onchain::bind_onchain_public))
                    // Admin NBA import
                    .route("/admin/nba/teams/import", web::post().to(routes::admin_nba::import_teams))
                    .route("/admin/nba/players/import", web::post().to(routes::admin_nba::import_players))
                    .route("/admin/nba/teams/resolve", web::get().to(routes::admin_nba::resolve_teams))
                    .route("/admin/nba/import/stats", web::get().to(routes::admin_nba::import_stats))
                    .route("/admin/nba/simulate-market", web::post().to(routes::admin_nba::simulate_market))
                    
                    // Admin orders
                    .route("/admin/orders", web::get().to(routes::admin_orders::list_orders))
                    .route("/admin/orders/{id}", web::get().to(routes::admin_orders::get_order_detail))
                    .route("/admin/orders/{id}/cancel", web::post().to(routes::admin_orders::cancel_order))
                    .route("/admin/orders/{id}/settle", web::post().to(routes::admin_orders::settle_order))
                    // Admin users
                    .route("/admin/users", web::get().to(routes::admin_users::list_users))
                    .route("/admin/users/batch/status", web::put().to(routes::admin_users::batch_update_status))
                    .route("/admin/users/export", web::get().to(routes::admin_users::export_users_csv))
                    .route("/admin/users/{id}", web::get().to(routes::admin_users::get_user_detail))
                    .route("/admin/users/{id}/status", web::put().to(routes::admin_users::update_user_status))
                    .route("/admin/users/{id}/blacklist", web::post().to(routes::admin_users::set_blacklist))
                    .route("/admin/users/{id}/whitelist", web::post().to(routes::admin_users::set_whitelist))
                    .route("/admin/users/{id}/stats", web::get().to(routes::admin_users::get_user_stats))
                    .route("/admin/users/{id}/orders", web::get().to(routes::admin_users::get_user_orders))
                    // Admin dashboard
                    .route("/admin/dashboard/stats", web::get().to(routes::admin_dashboard::get_stats))
                    .route("/admin/dashboard/pending-orders", web::get().to(routes::admin_dashboard::get_pending_orders))
                    .route("/admin/dashboard/pending-markets", web::get().to(routes::admin_dashboard::get_pending_markets))
                    .route("/admin/dashboard/order-trends", web::get().to(routes::admin_dashboard::get_order_trends))
                    .route("/admin/dashboard/market-distribution", web::get().to(routes::admin_dashboard::get_market_distribution))
                    // Admin audit
                    .route("/admin/audit", web::get().to(routes::admin_audit::list_audit))
                    // Admin carousel
                    .route("/admin/carousel", web::get().to(routes::admin_carousel::list_items))
                    .route("/admin/carousel", web::post().to(routes::admin_carousel::create_item))
                    .route("/admin/carousel/{id}", web::put().to(routes::admin_carousel::update_item))
                    .route("/admin/carousel/{id}", web::delete().to(routes::admin_carousel::delete_item))
                    .route("/payments/x402/intents", web::post().to(routes::payments_x402::create_intent))
                    .route("/payments/x402/status", web::get().to(routes::payments_x402::get_intent_status))
                    // Wallet balances pull from RPC (EVM only)
                    .route("/wallet/balances/pull-evm", web::post().to(routes::wallet_balance::pull_wallet_balances_evm))
                    .route("/wallet/balances/{address}", web::get().to(routes::wallet_balance::get_wallet_balances))
                    .route("/agent/chat", web::post().to(routes::agent::chat::chat))
                    .route("/agent/chat/ws", web::get().to(routes::agent::chat_ws::chat_ws))
                    // 兼容输出：前端 database.ts 对齐结构
                    .service(
                        web::scope("/compat")
                            .route("/markets", web::get().to(routes::compat::get_frontend_markets))
                            .route("/users/{address}/positions", web::get().to(routes::compat::get_frontend_positions))
                            .route("/positions/by-wallet", web::get().to(routes::compat::get_frontend_positions_by_wallet))
                            .route("/positions", web::post().to(routes::compat::create_frontend_position))
                            .route("/positions/close", web::post().to(routes::compat::close_frontend_position))
                            .route("/markets/resolve", web::post().to(routes::compat::resolve_market_compat))
                            .route("/positions/claim", web::post().to(routes::compat::claim_position_compat))
                    )
                    .route("/positions", web::get().to(routes::compat::get_frontend_positions_by_query))
            )
            .route("/health", web::get().to(routes::health::health_check))
    })
    .bind(&server_addr)?
    .run()
    .await
}
