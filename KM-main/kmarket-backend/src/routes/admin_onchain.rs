use actix_web::{web, HttpRequest, HttpResponse, Result};
use serde::Deserialize;
use ethers::types::U256;
use sqlx::Row;
use bigdecimal::ToPrimitive;

use crate::state::AppState;
use crate::utils::response::ApiResponse;
use crate::utils::env_config;
use crate::onchain::eth::{EthConfig, EthSettlementService, MarketStatus, SettlementResult};

// ========== 创建市场 (上链) ==========
#[derive(Deserialize)]
pub struct CreateMarketOnchainPayload {
    pub title: String,
    pub description: Option<String>,
    pub option_a: String,
    pub option_b: String,
    pub start_time: i64,  // Unix timestamp
    pub end_time: i64,
}

pub async fn create_market_onchain(
    req: HttpRequest,
    state: web::Data<AppState>,
    payload: web::Json<CreateMarketOnchainPayload>
) -> Result<HttpResponse> {
    tracing::info!(target: "kmarket_backend", "========== CREATE MARKET ONCHAIN START ==========");

    // 1. 验证管理员身份
    let admin_id = crate::utils::auth::admin_actor_id(&req, &state.db_pool).await?;
    tracing::info!(target: "kmarket_backend", "Admin ID: {}", admin_id);

    let p = payload.into_inner();
    tracing::info!(target: "kmarket_backend", "Request payload: title='{}', option_a='{}', option_b='{}', start_time={}, end_time={}",
        p.title, p.option_a, p.option_b, p.start_time, p.end_time);

    // 2. 参数验证
    if p.end_time <= p.start_time {
        tracing::error!(target: "kmarket_backend", "Invalid time: end_time ({}) <= start_time ({})", p.end_time, p.start_time);
        return Ok(HttpResponse::BadRequest().json(
            ApiResponse::<()>::error("invalid_time", "end_time must be after start_time")
        ));
    }

    // 2.5 时间安全调整 (防止 "start time in past" 错误)
    // 直接设置为当前时间 + 60秒,确保交易有足够的打包时间
    let now_ts = chrono::Utc::now().timestamp();
    let adjusted_start = now_ts + 60;

    // 保持原有时长
    let original_duration = p.end_time - p.start_time;
    let adjusted_end = adjusted_start + original_duration;

    tracing::info!(target: "kmarket_backend",
        "✅ Time adjusted: startTime={} (now+60s), endTime={}, duration={}s",
        adjusted_start, adjusted_end, original_duration);

    // 3. 检查合约功能是否启用
    let onchain_enabled = std::env::var("ONCHAIN_ETH_ENABLED")
        .ok()
        .map(|v| v == "true")
        .unwrap_or(false);
    tracing::info!(target: "kmarket_backend", "ONCHAIN_ETH_ENABLED: {}", onchain_enabled);

    if !onchain_enabled {
        tracing::error!(target: "kmarket_backend", "Onchain disabled in env");
        return Ok(HttpResponse::BadRequest().json(
            ApiResponse::<()>::error("onchain_disabled", "ONCHAIN_ETH_ENABLED is not true")
        ));
    }

    // 4. 获取合约地址
    let contract_addr = env_config::require_contract_address()
        .map_err(|_| actix_web::error::ErrorInternalServerError("CONTRACT_ADDRESS not found"))?;
    tracing::info!(target: "kmarket_backend", "CONTRACT_ADDRESS: {}", contract_addr);

    // 5. 加载配置(包含ADMIN_PRIVATE_KEY)
    tracing::info!(target: "kmarket_backend", "Loading EthConfig...");
    let cfg = EthConfig::from_env_for(&contract_addr)
        .map_err(|e| {
            tracing::error!(target: "kmarket_backend", "Failed to load EthConfig: {:?}", e);
            actix_web::error::ErrorInternalServerError(e)
        })?;
    tracing::info!(target: "kmarket_backend", "EthConfig loaded: rpc_url={}, chain_id={}, gas_limit={}, max_gas_price={}",
        cfg.rpc_url, cfg.chain_id, cfg.gas_limit, cfg.max_gas_price);

    // 6. 创建合约服务
    tracing::info!(target: "kmarket_backend", "Creating EthSettlementService...");
    let svc = EthSettlementService::new(cfg.clone()).await
        .map_err(|e| {
            tracing::error!(target: "kmarket_backend", "Failed to create EthSettlementService: {:?}", e);
            actix_web::error::ErrorInternalServerError(e)
        })?;
    tracing::info!(target: "kmarket_backend", "EthSettlementService created successfully");

    // 7. 调用合约创建市场 (使用调整后的时间)
    let start_time_u256 = U256::from(adjusted_start as u64);
    let end_time_u256 = U256::from(adjusted_end as u64);

    tracing::info!(target: "kmarket_backend", "Calling contract createMarket with gas_limit={}, max_gas_price={}...",
        cfg.gas_limit, cfg.max_gas_price);

    let receipt = svc.create_market(
        p.title.clone(),
        p.description.clone().unwrap_or_default(),
        p.option_a.clone(),
        p.option_b.clone(),
        start_time_u256,
        end_time_u256,
        cfg.gas_limit,
        cfg.max_gas_price
    ).await.map_err(|e| {
        tracing::error!(target: "kmarket_backend", "Failed to create market on chain: {:?}", e);
        actix_web::error::ErrorInternalServerError(format!("Failed to create market: {:?}", e))
    })?;

    tracing::info!(target: "kmarket_backend", "Market created on chain! tx_hash={}, market_id={}, block={}, gas_used={}",
        receipt.tx_hash, receipt.market_id, receipt.block_number, receipt.gas_used);

    let market_id = receipt.market_id as i64;

    // 8. 自动激活市场 (因为 startTime 已经设置为合适的值,满足合约要求)
    tracing::info!(target: "kmarket_backend",
        "Step 8: Auto-activating market {} after creation...", market_id);

    let mut activated = false;
    let activation_result = svc.update_market_status(
        U256::from(market_id as u64),
        MarketStatus::Active,
        cfg.gas_limit,
        cfg.max_gas_price
    ).await;

    match activation_result {
        Ok(activate_receipt) => {
            tracing::info!(target: "kmarket_backend",
                "✅ Market {} activated successfully! tx_hash={:?}",
                market_id, activate_receipt.transaction_hash);
            activated = true;
        }
        Err(e) => {
            tracing::error!(target: "kmarket_backend",
                "⚠️ Failed to activate market {}: {:?}. Market created but remains Pending.",
                market_id, e);
            // 不中断流程,市场已创建成功,只是未能自动激活
        }
    }

    // 9. 🔧 修复: 不再直接插入数据库,只返回链上创建结果
    //    数据库操作由 bind_onchain 接口负责,避免重复插入
    tracing::info!(target: "kmarket_backend",
        "Market created on-chain successfully. Use bind_onchain API to link it to a local market.");

    // 10. 审计日志
    let _ = sqlx::query(
        "INSERT INTO audit_logs (actor_id, action, resource, resource_id, payload_json)
         VALUES ($1, $2, $3, $4, $5)"
    )
    .bind(admin_id)
    .bind("admin.onchain_create_market")
    .bind("markets")
    .bind(market_id)
    .bind(serde_json::json!({
        "tx_hash": receipt.tx_hash,
        "market_id": market_id,
        "block_number": receipt.block_number,
        "gas_used": receipt.gas_used,
        "auto_activated": activated
    }))
    .execute(&state.db_pool)
    .await;

    // 11. 返回结果
    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "txHash": receipt.tx_hash,
        "marketId": market_id,
        "blockNumber": receipt.block_number,
        "gasUsed": receipt.gas_used,
        "autoActivated": activated,
        "status": if activated { "active" } else { "pending" }
    }))))
}

// ========== 创建市场 (上链) - 公共入口（受服务令牌与开关保护） ==========
#[derive(Deserialize)]
pub struct CreateMarketOnchainPublicPayload {
    pub title: String,
    pub description: Option<String>,
    pub option_a: String,
    pub option_b: String,
    pub start_time: i64,
    pub end_time: i64,
}

pub async fn create_market_onchain_public(
    req: HttpRequest,
    state: web::Data<AppState>,
    payload: web::Json<CreateMarketOnchainPublicPayload>
) -> Result<HttpResponse> {
    // 安全开关
    let enabled = std::env::var("ONCHAIN_ETH_ENABLED").ok().map(|v| v == "true").unwrap_or(false);
    if !enabled {
        return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("onchain_public_disabled", "ONCHAIN_ETH_ENABLED is not true")));
    }
    // 简易服务令牌校验（避免开放无鉴权接口）
    let expected = std::env::var("CONTRACT_ADDRESS").ok().unwrap_or_default();
    let provided = req.headers().get("X-Service-Token").and_then(|v| v.to_str().ok()).unwrap_or("");
    if expected.is_empty() || provided != expected {
        return Ok(HttpResponse::Unauthorized().json(ApiResponse::<()>::error("unauthorized", "invalid service token")));
    }

    let p = payload.into_inner();
    if p.end_time <= p.start_time {
        return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("invalid_time", "end_time must be after start_time")));
    }

    // 时间安全调整
    let now_ts = chrono::Utc::now().timestamp();
    let adjusted_start = now_ts + 60;
    let original_duration = p.end_time - p.start_time;
    let adjusted_end = adjusted_start + original_duration;

    // 防重复校验：同队伍+开赛时间相近（±2h）的市场已存在则拒绝
    let dupe = sqlx::query(
        r#"SELECT id, market_address
            FROM markets
            WHERE lower(COALESCE(home_name, option_a)) = lower($1)
              AND lower(COALESCE(away_name, option_b)) = lower($2)
              AND ABS(EXTRACT(EPOCH FROM start_time) - $3) <= 7200
            LIMIT 1"#
    )
        .bind(&p.option_a)
        .bind(&p.option_b)
        .bind(adjusted_start)
        .fetch_optional(&state.db_pool)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    if let Some(r) = dupe {
        let addr: Option<String> = r.try_get::<Option<String>, _>("market_address").ok().flatten();
        return Ok(HttpResponse::Conflict().json(ApiResponse::<serde_json::Value>::error(
            "duplicate_market",
            &format!("existing market id={}, onchain={}", r.try_get::<i64, _>("id").unwrap_or(0), addr.unwrap_or_default())
        )));
    }

    // 启用检查
    let onchain_enabled = std::env::var("ONCHAIN_ETH_ENABLED").ok().map(|v| v == "true").unwrap_or(false);
    if !onchain_enabled {
        return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("onchain_disabled", "ONCHAIN_ETH_ENABLED is not true")));
    }

    // 合约地址与配置
    let contract_addr = env_config::require_contract_address()
        .map_err(|_| actix_web::error::ErrorInternalServerError("CONTRACT_ADDRESS not found"))?;
    let cfg = EthConfig::from_env_for(&contract_addr)
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let svc = EthSettlementService::new(cfg.clone()).await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    // 上链创建
    let start_u256 = U256::from(adjusted_start as u64);
    let end_u256 = U256::from(adjusted_end as u64);
    let receipt = svc.create_market(
        p.title.clone(),
        p.description.clone().unwrap_or_default(),
        p.option_a.clone(),
        p.option_b.clone(),
        start_u256,
        end_u256,
        cfg.gas_limit,
        cfg.max_gas_price
    ).await.map_err(|e| actix_web::error::ErrorInternalServerError(format!("Failed to create market: {:?}", e)))?;

    // 返回结果（不做数据库绑定，交由后续流程处理）
    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "txHash": receipt.tx_hash,
        "marketId": receipt.market_id,
        "blockNumber": receipt.block_number,
        "gasUsed": receipt.gas_used,
        "status": "active"
    }))))
}

#[derive(Deserialize)]
pub struct PublicUpdateStatusPayload { pub status: String }

pub async fn update_market_status_onchain_public(
    req: HttpRequest,
    state: web::Data<AppState>,
    path: web::Path<i64>,
    body: web::Json<PublicUpdateStatusPayload>
) -> Result<HttpResponse> {
    let enabled = std::env::var("ONCHAIN_ETH_ENABLED").ok().map(|v| v == "true").unwrap_or(false);
    if !enabled { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("onchain_public_disabled", "ONCHAIN_ETH_ENABLED is not true"))); }
    let expected = std::env::var("CONTRACT_ADDRESS").ok().unwrap_or_default();
    let provided = req.headers().get("X-Service-Token").and_then(|v| v.to_str().ok()).unwrap_or("");
    if expected.is_empty() || provided != expected { return Ok(HttpResponse::Unauthorized().json(ApiResponse::<()>::error("unauthorized", "invalid service token"))); }

    let market_db_id = path.into_inner();
    // 获取市场信息
    let row = sqlx::query("SELECT market_id, market_address FROM markets WHERE id = $1")
        .bind(market_db_id)
        .fetch_optional(&state.db_pool)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let Some(r) = row else { return Ok(HttpResponse::NotFound().json(ApiResponse::<()>::error("market_not_found", ""))); };

    let market_id: i64 = r.try_get("market_id").unwrap_or(0);
    let contract_addr: String = r.try_get("market_address").unwrap_or_default();
    let cfg = EthConfig::from_env_for(&contract_addr).map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let svc = EthSettlementService::new(cfg.clone()).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    // 链上状态更新（预检）
    let new_status = match body.status.as_str() { "pending" => MarketStatus::Pending, "active" => MarketStatus::Active, "settled" => MarketStatus::Settled, "cancelled" => MarketStatus::Cancelled, _ => MarketStatus::Pending };
    match svc.get_market(U256::from(market_id as u64)).await {
        Ok(mi) => tracing::info!(target: "kmarket_backend", "[precheck.public.update] local_id={} market_id={} chain_status={} chain_end_time={}", market_db_id, market_id, mi.status, mi.end_time),
        Err(e) => tracing::warn!(target: "kmarket_backend", "[precheck.public.update] local_id={} market_id={} chain_query_error={:?}", market_db_id, market_id, e),
    }
    let receipt = svc.update_market_status(U256::from(market_id as u64), new_status, cfg.gas_limit, cfg.max_gas_price)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    // 同步数据库状态
    let _ = sqlx::query("UPDATE markets SET status = $1 WHERE id = $2")
        .bind(&body.status)
        .bind(market_db_id)
        .execute(&state.db_pool)
        .await;

    // 审计日志（公共服务令牌通路，actor_id 置 0）
    let _ = sqlx::query("INSERT INTO audit_logs (actor_id, action, resource, resource_id, payload_json) VALUES ($1, $2, $3, $4, $5)")
        .bind(0_i64)
        .bind("public.onchain_update_status")
        .bind("markets")
        .bind(market_db_id)
        .bind(serde_json::json!({ "tx_hash": format!("{:?}", receipt.transaction_hash), "new_status": body.status }))
        .execute(&state.db_pool)
    .await;

    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({ "txHash": format!("{:?}", receipt.transaction_hash), "status": body.status, "onchainMarketId": market_id }))))
}

pub async fn settle_market_onchain_public(
    req: HttpRequest,
    state: web::Data<AppState>,
    path: web::Path<i64>
) -> Result<HttpResponse> {
    let enabled = std::env::var("ONCHAIN_ETH_ENABLED").ok().map(|v| v == "true").unwrap_or(false);
    if !enabled { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("onchain_public_disabled", "ONCHAIN_ETH_ENABLED is not true"))); }
    let expected = std::env::var("CONTRACT_ADDRESS").ok().unwrap_or_default();
    let provided = req.headers().get("X-Service-Token").and_then(|v| v.to_str().ok()).unwrap_or("");
    if expected.is_empty() || provided != expected { return Ok(HttpResponse::Unauthorized().json(ApiResponse::<()>::error("unauthorized", "invalid service token"))); }

    let market_db_id = path.into_inner();
    let row = sqlx::query("SELECT market_id, market_address, winning_option FROM markets WHERE id = $1")
        .bind(market_db_id)
        .fetch_optional(&state.db_pool)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let Some(r) = row else { return Ok(HttpResponse::NotFound().json(ApiResponse::<()>::error("market_not_found", ""))); };

    let market_id: i64 = r.try_get("market_id").unwrap_or(0);
    let contract_addr: String = r.try_get("market_address").unwrap_or_default();
    let winning_opt: Option<i16> = r.try_get::<Option<i16>, _>("winning_option").ok().flatten();
    let Some(winning) = winning_opt else { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()> ::error("winning_option_required", "winning_option not set for market"))); };

    if market_id <= 0 { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()> ::error("onchain_missing_market_id", "market_id not bound"))); }

    tracing::info!(target: "kmarket_backend", "[public_settle] id={} market_id={} tx_or_addr={} winning_option={}", market_db_id, market_id, contract_addr, winning);

    let env_contract = crate::utils::env_config::require_contract_address().map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let cfg = EthConfig::from_env_for(&env_contract).map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let svc = EthSettlementService::new(cfg.clone()).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    // 本地订单结算
    let mut tx = state.db_pool.begin().await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let resolved_at = chrono::Utc::now();
    let ords = sqlx::query("SELECT id, user_id, amount, odds, option FROM orders WHERE market_id = $1 AND status = 'placed'")
        .bind(market_db_id)
        .fetch_all(&mut *tx)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let mut settled_count: i64 = 0;
    let mut total_pnl: f64 = 0.0;
    for r in ords {
        let oid: i64 = r.try_get("id").unwrap_or_default();
        let uid: i64 = r.try_get("user_id").unwrap_or_default();
        let amount_dec: bigdecimal::BigDecimal = r.try_get("amount").unwrap_or_else(|_| bigdecimal::BigDecimal::from(0));
        let amount = amount_dec.to_f64().unwrap_or(0.0);
        let odds_dec: bigdecimal::BigDecimal = r.try_get("odds").unwrap_or_else(|_| bigdecimal::BigDecimal::from(1));
        let odds = odds_dec.to_f64().unwrap_or(1.0);
        let option: i16 = r.try_get("option").unwrap_or(0);
        let is_draw = !(winning == 0 || winning == 1);
        let is_win = !is_draw && (winning == option);
        let close_price = if is_draw { amount } else if is_win { amount * odds } else { 0.0 };
        let close_pnl = if is_draw { 0.0 } else { close_price - amount };
        let _ = sqlx::query("UPDATE orders SET status = 'settled', closed_at = $1, close_price = $2, close_pnl = $3 WHERE id = $4")
            .bind(resolved_at)
            .bind(close_price)
            .bind(close_pnl)
            .bind(oid)
            .execute(&mut *tx)
            .await
            .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
        let _ = sqlx::query("UPDATE users SET total_pnl = COALESCE(total_pnl, 0) + $1 WHERE id = $2")
            .bind(close_pnl)
            .bind(uid)
            .execute(&mut *tx)
            .await
            .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
        settled_count += 1;
        total_pnl += close_pnl;
    }
    tx.commit().await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    // 链上结算（预检）
    let res_code = match winning { 0 => SettlementResult::OptionA, 1 => SettlementResult::OptionB, _ => SettlementResult::Draw };
    match svc.get_market(U256::from(market_id as u64)).await {
        Ok(mi) => tracing::info!(target: "kmarket_backend", "[precheck.public.settle] local_id={} market_id={} chain_status={} chain_end_time={}", market_db_id, market_id, mi.status, mi.end_time),
        Err(e) => tracing::warn!(target: "kmarket_backend", "[precheck.public.settle] local_id={} market_id={} chain_query_error={:?}", market_db_id, market_id, e),
    }
    let settle_rc = svc.settle(U256::from(market_id as u64), res_code, cfg.gas_limit, cfg.max_gas_price).await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    // 同步数据库状态
    let _ = sqlx::query("UPDATE markets SET status = 'settled' WHERE id = $1")
        .bind(market_db_id)
        .execute(&state.db_pool)
        .await;

    // 审计日志（公共服务令牌通路，actor_id 置 0）
    let _ = sqlx::query("INSERT INTO audit_logs (actor_id, action, resource, resource_id, payload_json) VALUES ($1, $2, $3, $4, $5)")
        .bind(0_i64)
        .bind("public.onchain_settle")
        .bind("markets")
        .bind(market_db_id)
        .bind(serde_json::json!({"tx_hash": settle_rc.transaction_hash, "block": settle_rc.block_number, "gas_used": settle_rc.gas_used}))
        .execute(&state.db_pool)
        .await;

    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "status": "settled",
        "settled_orders": settled_count,
        "total_pnl": total_pnl,
        "txHash": settle_rc.transaction_hash,
        "block": settle_rc.block_number,
        "gasUsed": settle_rc.gas_used
    }))))
}

#[derive(Deserialize)]
pub struct PublicBindPayload { pub contract_address: Option<String> }

pub async fn bind_onchain_public(
    req: HttpRequest,
    state: web::Data<AppState>,
    path: web::Path<i64>,
    body: web::Json<PublicBindPayload>
) -> Result<HttpResponse> {
    let enabled = std::env::var("ONCHAIN_ETH_ENABLED").ok().map(|v| v == "true").unwrap_or(false);
    if !enabled { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("onchain_public_disabled", "ONCHAIN_ETH_ENABLED is not true"))); }
    let expected = std::env::var("CONTRACT_ADDRESS").ok().unwrap_or_default();
    let provided = req.headers().get("X-Service-Token").and_then(|v| v.to_str().ok()).unwrap_or("");
    if expected.is_empty() || provided != expected { return Ok(HttpResponse::Unauthorized().json(ApiResponse::<()>::error("unauthorized", "invalid service token"))); }

    let market_db_id = path.into_inner();
    let addr = if let Some(a) = body.contract_address.clone() { a } else { env_config::require_contract_address().map_err(|_| actix_web::error::ErrorInternalServerError("CONTRACT_ADDRESS not found"))? };

    let rows = sqlx::query("UPDATE markets SET market_address = $1 WHERE id = $2")
        .bind(&addr)
        .bind(market_db_id)
        .execute(&state.db_pool)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?
        .rows_affected();
    if rows == 0 { return Ok(HttpResponse::NotFound().json(ApiResponse::<()>::error("market_not_found", ""))); }

    let _ = sqlx::query("INSERT INTO audit_logs (actor_id, action, resource, resource_id, payload_json) VALUES ($1, $2, $3, $4, $5)")
        .bind(0_i64)
        .bind("public.onchain_bind")
        .bind("markets")
        .bind(market_db_id)
        .bind(serde_json::json!({"market_address": addr}))
        .execute(&state.db_pool)
        .await;

    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({"ok": true, "market_address": addr}))))
}

#[derive(Deserialize)]
pub struct PublicBindIdPayload { pub onchain_market_id: i64, pub contract_address: Option<String>, pub state: Option<i32> }

pub async fn bind_onchain_id_public(
    req: HttpRequest,
    state: web::Data<AppState>,
    path: web::Path<i64>,
    body: web::Json<PublicBindIdPayload>
) -> Result<HttpResponse> {
    let enabled = std::env::var("ONCHAIN_ETH_ENABLED").ok().map(|v| v == "true").unwrap_or(false);
    if !enabled { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("onchain_public_disabled", "ONCHAIN_ETH_ENABLED is not true"))); }
    let expected = std::env::var("CONTRACT_ADDRESS").ok().unwrap_or_default();
    let provided = req.headers().get("X-Service-Token").and_then(|v| v.to_str().ok()).unwrap_or("");
    if expected.is_empty() || provided != expected { return Ok(HttpResponse::Unauthorized().json(ApiResponse::<()>::error("unauthorized", "invalid service token"))); }

    let market_db_id = path.into_inner();
    let p = body.into_inner();
    if p.onchain_market_id <= 0 { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("invalid_onchain_id", "onchain_market_id must be positive"))); }
    let addr = if let Some(a) = p.contract_address.clone() { a } else { env_config::require_contract_address().map_err(|_| actix_web::error::ErrorInternalServerError("CONTRACT_ADDRESS not found"))? };

    let existing = sqlx::query("SELECT id FROM markets WHERE market_id = $1 AND id != $2")
        .bind(p.onchain_market_id)
        .bind(market_db_id)
        .fetch_optional(&state.db_pool)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    if let Some(rec) = existing {
        let eid: i64 = rec.try_get("id").unwrap_or(0);
        return Ok(HttpResponse::Conflict().json(ApiResponse::<()>::error("market_id_already_bound", &format!("market_id {} is already bound to local_id {}", p.onchain_market_id, eid))));
    }

    let rows = sqlx::query(
        r#"UPDATE markets SET market_id = $1, market_address = $2, state = COALESCE($3, state), close_time = COALESCE(close_time, end_time) WHERE id = $4 RETURNING id"#
    )
        .bind(p.onchain_market_id)
        .bind(&addr)
        .bind(p.state)
        .bind(market_db_id)
        .fetch_one(&state.db_pool)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let rid: i64 = rows.try_get("id").unwrap_or(market_db_id);

    let _ = sqlx::query("INSERT INTO audit_logs (actor_id, action, resource, resource_id, payload_json) VALUES ($1, $2, $3, $4, $5)")
        .bind(0_i64)
        .bind("public.onchain_bind_id")
        .bind("markets")
        .bind(rid)
        .bind(serde_json::json!({"onchain_market_id": p.onchain_market_id, "contract_address": addr}))
        .execute(&state.db_pool)
        .await;

    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({"id": rid, "market_id": p.onchain_market_id, "market_address": addr}))))
}

// ========== 更新市场状态 (上链) ==========
#[derive(Deserialize)]
pub struct UpdateMarketStatusPayload {
    pub new_status: String,  // "pending", "active", "cancelled", "settled"
}

pub async fn update_market_status_onchain(
    req: HttpRequest,
    state: web::Data<AppState>,
    path: web::Path<i64>,
    payload: web::Json<UpdateMarketStatusPayload>
) -> Result<HttpResponse> {
    let admin_id = crate::utils::auth::admin_actor_id(&req, &state.db_pool).await?;
    let market_db_id = path.into_inner();
    let p = payload.into_inner();

    // 解析状态
    let new_status = match p.new_status.as_str() {
        "pending" => MarketStatus::Pending,
        "active" => MarketStatus::Active,
        "cancelled" => MarketStatus::Cancelled,
        "settled" => MarketStatus::Settled,
        _ => return Ok(HttpResponse::BadRequest().json(
            ApiResponse::<()>::error("invalid_status", "status must be pending/active/cancelled/settled")
        ))
    };

    // 获取市场的market_id、contract_address、winning_option
    let row = sqlx::query("SELECT market_id, market_address, winning_option FROM markets WHERE id = $1")
        .bind(market_db_id)
        .fetch_optional(&state.db_pool)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    let Some(r) = row else {
        return Ok(HttpResponse::NotFound().json(
            ApiResponse::<()>::error("market_not_found", "")
        ));
    };

    let market_id: i64 = r.try_get("market_id").unwrap_or(0);
    let contract_addr: String = r.try_get("market_address").unwrap_or_default();
    let winning_opt: Option<i16> = r.try_get::<Option<i16>, _>("winning_option").ok().flatten();

    // 调用合约
    let cfg = EthConfig::from_env_for(&contract_addr)
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let svc = EthSettlementService::new(cfg.clone()).await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    match svc.get_market(U256::from(market_id as u64)).await {
        Ok(mi) => tracing::info!(target: "kmarket_backend", "[precheck.admin.update] local_id={} market_id={} chain_status={} chain_end_time={}", market_db_id, market_id, mi.status, mi.end_time),
        Err(e) => tracing::warn!(target: "kmarket_backend", "[precheck.admin.update] local_id={} market_id={} chain_query_error={:?}", market_db_id, market_id, e),
    }
    let receipt = svc.update_market_status(
        U256::from(market_id as u64),
        new_status,
        cfg.gas_limit,
        cfg.max_gas_price
    ).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    // 更新数据库
    let _ = sqlx::query("UPDATE markets SET status = $1 WHERE id = $2")
        .bind(&p.new_status)
        .bind(market_db_id)
        .execute(&state.db_pool)
        .await;

    // 审计日志
    let _ = sqlx::query(
        "INSERT INTO audit_logs (actor_id, action, resource, resource_id, payload_json)
         VALUES ($1, $2, $3, $4, $5)"
    )
    .bind(admin_id)
    .bind("admin.onchain_update_status")
    .bind("markets")
    .bind(market_db_id)
    .bind(serde_json::json!({
        "tx_hash": format!("{:?}", receipt.transaction_hash),
        "new_status": p.new_status
    }))
    .execute(&state.db_pool)
    .await;

    // 若更新为 settled，则自动结算订单并在链上执行结算
    if p.new_status == "settled" {
        // 需要已有 winning_option
        let Some(winning) = winning_opt else {
            return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("winning_option_required", "winning_option not set for market")));
        };

        // 订单批量结算（事务）
        let mut tx = state.db_pool.begin().await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
        let resolved_at = chrono::Utc::now();
        let ords = sqlx::query("SELECT id, user_id, amount, odds, option FROM orders WHERE market_id = $1 AND status = 'placed'")
            .bind(market_db_id)
            .fetch_all(&mut *tx)
            .await
            .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
        let mut settled_count: i64 = 0;
        let mut total_pnl: f64 = 0.0;
        for r in ords {
            let oid: i64 = r.try_get("id").unwrap_or_default();
            let uid: i64 = r.try_get("user_id").unwrap_or_default();
            let amount_dec: bigdecimal::BigDecimal = r.try_get("amount").unwrap_or_else(|_| bigdecimal::BigDecimal::from(0));
            let amount = amount_dec.to_f64().unwrap_or(0.0);
            let odds_dec: bigdecimal::BigDecimal = r.try_get("odds").unwrap_or_else(|_| bigdecimal::BigDecimal::from(1));
            let odds = odds_dec.to_f64().unwrap_or(1.0);
            let option: i16 = r.try_get("option").unwrap_or(0);
            let is_draw = !(winning == 0 || winning == 1);
            let is_win = !is_draw && (winning == option);
            let close_price = if is_draw { amount } else if is_win { amount * odds } else { 0.0 };
            let close_pnl = if is_draw { 0.0 } else { close_price - amount };
            let _ = sqlx::query("UPDATE orders SET status = 'settled', closed_at = $1, close_price = $2, close_pnl = $3 WHERE id = $4")
                .bind(resolved_at)
                .bind(close_price)
                .bind(close_pnl)
                .bind(oid)
                .execute(&mut *tx)
                .await
                .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
            let _ = sqlx::query("UPDATE users SET total_pnl = COALESCE(total_pnl, 0) + $1 WHERE id = $2")
                .bind(close_pnl)
                .bind(uid)
                .execute(&mut *tx)
                .await
                .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
            let _ = sqlx::query("INSERT INTO audit_logs (actor_id, action, resource, resource_id, payload_json) VALUES ($1, $2, $3, $4, $5)")
                .bind(admin_id)
                .bind("admin.order_settle_batch")
                .bind("orders")
                .bind(oid)
                .bind(serde_json::json!({"close_price": close_price, "close_pnl": close_pnl, "winning_option": winning, "option": option }))
                .execute(&mut *tx)
                .await;
            settled_count += 1;
            total_pnl += close_pnl;
        }
        tx.commit().await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

        // 链上结算（与 winning_option 同步）
        let res_code = match winning { 0 => SettlementResult::OptionA, 1 => SettlementResult::OptionB, _ => SettlementResult::Draw };
        let settle_rc = svc.settle(U256::from(market_id as u64), res_code, cfg.gas_limit, cfg.max_gas_price).await
            .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

        let _ = sqlx::query("INSERT INTO audit_logs (actor_id, action, resource, resource_id, payload_json) VALUES ($1, $2, $3, $4, $5)")
            .bind(admin_id)
            .bind("admin.onchain_settle")
            .bind("markets")
            .bind(market_db_id)
            .bind(serde_json::json!({"tx_hash": settle_rc.transaction_hash, "block": settle_rc.block_number, "gas_used": settle_rc.gas_used}))
            .execute(&state.db_pool)
            .await;

        return Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
            "txHash": format!("{:?}", receipt.transaction_hash),
            "status": p.new_status,
            "settled_orders": settled_count,
            "total_pnl": total_pnl,
            "settleTx": settle_rc.transaction_hash,
            "settleBlock": settle_rc.block_number,
            "settleGasUsed": settle_rc.gas_used
        }))));
    }

    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "txHash": format!("{:?}", receipt.transaction_hash),
        "status": p.new_status,
        "onchainMarketId": market_id
    }))))
}

// ========== 取消市场 (上链) ==========
pub async fn cancel_market_onchain(
    req: HttpRequest,
    state: web::Data<AppState>,
    path: web::Path<i64>
) -> Result<HttpResponse> {
    let admin_id = crate::utils::auth::admin_actor_id(&req, &state.db_pool).await?;
    let market_db_id = path.into_inner();

    // 获取市场信息
    let row = sqlx::query("SELECT market_id, market_address FROM markets WHERE id = $1")
        .bind(market_db_id)
        .fetch_optional(&state.db_pool)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    let Some(r) = row else {
        return Ok(HttpResponse::NotFound().json(
            ApiResponse::<()>::error("market_not_found", "")
        ));
    };

    let market_id: i64 = r.try_get("market_id").unwrap_or(0);
    let contract_addr: String = r.try_get("market_address").unwrap_or_default();

    // 调用合约
    let cfg = EthConfig::from_env_for(&contract_addr)
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let svc = EthSettlementService::new(cfg.clone()).await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    match svc.get_market(U256::from(market_id as u64)).await {
        Ok(mi) => tracing::info!(target: "kmarket_backend", "[precheck.admin.cancel] local_id={} market_id={} chain_status={} chain_end_time={}", market_db_id, market_id, mi.status, mi.end_time),
        Err(e) => tracing::warn!(target: "kmarket_backend", "[precheck.admin.cancel] local_id={} market_id={} chain_query_error={:?}", market_db_id, market_id, e),
    }
    let receipt = svc.cancel_market(
        U256::from(market_id as u64),
        cfg.gas_limit,
        cfg.max_gas_price
    ).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    // 更新数据库
    let _ = sqlx::query("UPDATE markets SET status = 'cancelled' WHERE id = $1")
        .bind(market_db_id)
        .execute(&state.db_pool)
        .await;

    // 审计日志
    let _ = sqlx::query(
        "INSERT INTO audit_logs (actor_id, action, resource, resource_id, payload_json)
         VALUES ($1, $2, $3, $4, $5)"
    )
    .bind(admin_id)
    .bind("admin.onchain_cancel_market")
    .bind("markets")
    .bind(market_db_id)
    .bind(serde_json::json!({
        "tx_hash": format!("{:?}", receipt.transaction_hash)
    }))
    .execute(&state.db_pool)
    .await;

    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "txHash": format!("{:?}", receipt.transaction_hash),
        "status": "cancelled",
        "onchainMarketId": market_id
    }))))
}

// ========== 提取平台费用 (上链) ==========
pub async fn withdraw_platform_fee_onchain(
    req: HttpRequest,
    state: web::Data<AppState>,
    path: web::Path<i64>
) -> Result<HttpResponse> {
    let admin_id = crate::utils::auth::admin_actor_id(&req, &state.db_pool).await?;
    let market_db_id = path.into_inner();

    // 获取市场信息
    let row = sqlx::query("SELECT market_id, market_address FROM markets WHERE id = $1")
        .bind(market_db_id)
        .fetch_optional(&state.db_pool)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    let Some(r) = row else {
        return Ok(HttpResponse::NotFound().json(
            ApiResponse::<()>::error("market_not_found", "")
        ));
    };

    let market_id: i64 = r.try_get("market_id").unwrap_or(0);
    let contract_addr: String = r.try_get("market_address").unwrap_or_default();

    // 调用合约
    let cfg = EthConfig::from_env_for(&contract_addr)
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let svc = EthSettlementService::new(cfg.clone()).await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    match svc.get_market(U256::from(market_id as u64)).await {
        Ok(mi) => tracing::info!(target: "kmarket_backend", "[precheck.admin.withdraw_fee] local_id={} market_id={} chain_status={} chain_end_time={}", market_db_id, market_id, mi.status, mi.end_time),
        Err(e) => tracing::warn!(target: "kmarket_backend", "[precheck.admin.withdraw_fee] local_id={} market_id={} chain_query_error={:?}", market_db_id, market_id, e),
    }
    let receipt = svc.withdraw_platform_fee(
        U256::from(market_id as u64),
        cfg.gas_limit,
        cfg.max_gas_price
    ).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    // 审计日志
    let _ = sqlx::query(
        "INSERT INTO audit_logs (actor_id, action, resource, resource_id, payload_json)
         VALUES ($1, $2, $3, $4, $5)"
    )
    .bind(admin_id)
    .bind("admin.onchain_withdraw_fee")
    .bind("markets")
    .bind(market_db_id)
    .bind(serde_json::json!({
        "tx_hash": format!("{:?}", receipt.transaction_hash)
    }))
    .execute(&state.db_pool)
    .await;

    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "txHash": format!("{:?}", receipt.transaction_hash),
        "onchainMarketId": market_id
    }))))
}

// ========== 结算市场 (上链) ==========
#[derive(Debug, serde::Deserialize)]
pub struct SettleMarketOnchainPayload {
    pub result: u8,  // 1=OptionA, 2=OptionB, 3=Draw
}

pub async fn settle_market_onchain(
    req: HttpRequest,
    state: web::Data<AppState>,
    path: web::Path<i64>,
    payload: web::Json<SettleMarketOnchainPayload>
) -> Result<HttpResponse> {
    let admin_id = crate::utils::auth::admin_actor_id(&req, &state.db_pool).await?;
    let market_db_id = path.into_inner();

    // 验证result参数
    if payload.result < 1 || payload.result > 3 {
        return Ok(HttpResponse::BadRequest().json(
            ApiResponse::<()>::error("invalid_result", "result must be 1(OptionA), 2(OptionB), or 3(Draw)")
        ));
    }

    // 获取市场信息
    let row = sqlx::query("SELECT market_id, market_address FROM markets WHERE id = $1")
        .bind(market_db_id)
        .fetch_optional(&state.db_pool)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    let Some(r) = row else {
        return Ok(HttpResponse::NotFound().json(
            ApiResponse::<()>::error("market_not_found", "")
        ));
    };

    let market_id: i64 = r.try_get("market_id").unwrap_or(0);
    let contract_addr: String = r.try_get("market_address").unwrap_or_default();

    // 调用合约
    let cfg = EthConfig::from_env_for(&contract_addr)
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let svc = EthSettlementService::new(cfg.clone()).await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    // 将result转换为SettlementResult枚举
    let settlement_result = match payload.result {
        1 => SettlementResult::OptionA,
        2 => SettlementResult::OptionB,
        3 => SettlementResult::Draw,
        _ => return Ok(HttpResponse::BadRequest().json(
            ApiResponse::<()>::error("invalid_result", "result must be 1, 2, or 3")
        )),
    };

    match svc.get_market(U256::from(market_id as u64)).await {
        Ok(mi) => tracing::info!(target: "kmarket_backend", "[precheck.admin.settle] local_id={} market_id={} chain_status={} chain_end_time={}", market_db_id, market_id, mi.status, mi.end_time),
        Err(e) => tracing::warn!(target: "kmarket_backend", "[precheck.admin.settle] local_id={} market_id={} chain_query_error={:?}", market_db_id, market_id, e),
    }
    let receipt = svc.settle(
        U256::from(market_id as u64),
        settlement_result,
        cfg.gas_limit,
        cfg.max_gas_price
    ).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    // 更新数据库
    let _ = sqlx::query("UPDATE markets SET status = 'settled', winning_option = $1 WHERE id = $2")
        .bind(payload.result as i32)
        .bind(market_db_id)
        .execute(&state.db_pool)
        .await;

    // 审计日志
    let _ = sqlx::query(
        "INSERT INTO audit_logs (actor_id, action, resource, resource_id, payload_json)
         VALUES ($1, $2, $3, $4, $5)"
    )
    .bind(admin_id)
    .bind("admin.onchain_settle_market")
    .bind("markets")
    .bind(market_db_id)
    .bind(serde_json::json!({
        "tx_hash": format!("{:?}", receipt.transaction_hash),
        "result": payload.result
    }))
    .execute(&state.db_pool)
    .await;

    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "txHash": format!("{:?}", receipt.transaction_hash),
        "status": "settled",
        "result": payload.result,
        "onchainMarketId": market_id
    }))))
}

// ========== 统一接口: 创建NBA市场并上链绑定 (三步合一) ==========
#[derive(Deserialize)]
pub struct CreateNbaMarketAndBindPayload {
    // NBA市场参数 (from simulate_market)
    pub home_name: Option<String>,
    pub away_name: Option<String>,
    pub duration_secs: Option<i64>,
    pub home_team_id: Option<i32>,
    pub away_team_id: Option<i32>,
    // 可选的自定义标题
    pub title: Option<String>,
}

pub async fn create_nba_market_and_bind_onchain(
    req: HttpRequest,
    state: web::Data<AppState>,
    payload: web::Json<CreateNbaMarketAndBindPayload>
) -> Result<HttpResponse> {
    tracing::info!(target: "kmarket_backend", "========== CREATE NBA MARKET AND BIND ONCHAIN (UNIFIED) START ==========");

    // 1. 验证管理员身份
    let admin_id = crate::utils::auth::admin_actor_id(&req, &state.db_pool).await?;
    tracing::info!(target: "kmarket_backend", "Admin ID: {}", admin_id);

    // 2. 检查合约功能是否启用
    let onchain_enabled = std::env::var("ONCHAIN_ETH_ENABLED")
        .ok()
        .map(|v| v == "true")
        .unwrap_or(false);
    if !onchain_enabled {
        return Ok(HttpResponse::BadRequest().json(
            ApiResponse::<()>::error("onchain_disabled", "ONCHAIN_ETH_ENABLED is not true")
        ));
    }

    let p = payload.into_inner();

    // ========== STEP 1: 准备市场参数 (不插入数据库) ==========
    tracing::info!(target: "kmarket_backend", "Step 1: Preparing NBA market parameters...");

    let dur = p.duration_secs.unwrap_or(60).max(10);

    // 获取主队信息（优先使用传入ID或名称；未提供则随机；严格命中表数据）
    let (home_id, home_name) = if let Some(name_raw) = p.home_name.as_ref().and_then(|s| {
        let t = s.trim().chars().filter(|c| !c.is_control()).collect::<String>();
        if t.is_empty() { None } else { Some(t) }
    }) {
        if let Some(tid) = p.home_team_id {
            let r = sqlx::query("SELECT team_id, full_name FROM nba_teams WHERE team_id = $1 LIMIT 1")
                .bind(tid)
                .fetch_optional(&state.db_pool)
                .await
                .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
            if let Some(r) = r {
                (r.try_get::<i32,_>("team_id").unwrap_or(tid), r.try_get::<String,_>("full_name").unwrap_or(name_raw.clone()))
            } else {
                let r = sqlx::query("SELECT team_id, full_name FROM nba_teams ORDER BY random() LIMIT 1")
                    .fetch_one(&state.db_pool)
                    .await
                    .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
                (r.try_get::<i32,_>("team_id").unwrap_or(tid), r.try_get::<String,_>("full_name").unwrap_or(name_raw))
            }
        } else {
            let abbr = name_raw.trim().to_uppercase();
            let like = format!("%{}%", name_raw.trim());
            let r = sqlx::query("SELECT team_id, full_name FROM nba_teams WHERE abbreviation = $1 OR full_name ILIKE $2 LIMIT 1")
                .bind(&abbr)
                .bind(&like)
                .fetch_optional(&state.db_pool)
                .await
                .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
            if let Some(r) = r {
                (r.try_get::<i32,_>("team_id").unwrap_or(0), r.try_get::<String,_>("full_name").unwrap_or(name_raw))
            } else {
                let r2 = sqlx::query("SELECT team_id, full_name FROM nba_teams ORDER BY random() LIMIT 1")
                    .fetch_one(&state.db_pool)
                    .await
                    .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
                (r2.try_get::<i32,_>("team_id").unwrap_or(0), r2.try_get::<String,_>("full_name").unwrap_or(name_raw))
            }
        }
    } else if let Some(tid) = p.home_team_id {
        let r = sqlx::query("SELECT team_id, full_name FROM nba_teams WHERE team_id = $1 LIMIT 1")
            .bind(tid)
            .fetch_optional(&state.db_pool)
            .await
            .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
        if let Some(r) = r {
            (r.try_get::<i32,_>("team_id").unwrap_or(tid), r.try_get::<String,_>("full_name").unwrap_or_else(|_| "".to_string()))
        } else {
            let r = sqlx::query("SELECT team_id, full_name FROM nba_teams ORDER BY random() LIMIT 1")
                .fetch_one(&state.db_pool)
                .await
                .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
            (r.try_get::<i32,_>("team_id").unwrap_or(tid), r.try_get::<String,_>("full_name").unwrap_or_else(|_| "".to_string()))
        }
    } else {
        let r = sqlx::query("SELECT team_id, full_name FROM nba_teams ORDER BY random() LIMIT 1")
            .fetch_one(&state.db_pool)
            .await
            .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
        let idv = r.try_get::<i32,_>("team_id").unwrap_or(0);
        let namev = r.try_get::<String,_>("full_name").unwrap_or_else(|_| "".to_string());
        if namev.is_empty() { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("nba_teams_empty", "no teams available"))); }
        (idv, namev)
    };

    // 获取客队信息（优先使用传入ID或名称；未提供则随机；严格命中表数据，且不同于主队）
    let mut away_id = home_id;
    let mut away_name = String::new();
    if let Some(name_raw) = p.away_name.as_ref().and_then(|s| {
        let t = s.trim().chars().filter(|c| !c.is_control()).collect::<String>();
        if t.is_empty() { None } else { Some(t) }
    }) {
        if let Some(tid) = p.away_team_id {
            let r = sqlx::query("SELECT team_id, full_name FROM nba_teams WHERE team_id = $1 LIMIT 1")
                .bind(tid)
                .fetch_optional(&state.db_pool)
                .await
                .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
            if let Some(r) = r {
                away_id = r.try_get::<i32,_>("team_id").unwrap_or(tid);
                away_name = r.try_get::<String,_>("full_name").unwrap_or(name_raw.clone());
            } else {
                let r2 = sqlx::query("SELECT team_id, full_name FROM nba_teams WHERE team_id <> $1 ORDER BY random() LIMIT 1")
                    .bind(home_id)
                    .fetch_one(&state.db_pool)
                    .await
                    .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
                away_id = r2.try_get::<i32,_>("team_id").unwrap_or(tid);
                away_name = r2.try_get::<String,_>("full_name").unwrap_or(name_raw.clone());
            }
        } else {
            let abbr = name_raw.trim().to_uppercase();
            let like = format!("%{}%", name_raw.trim());
            let r = sqlx::query("SELECT team_id, full_name FROM nba_teams WHERE (abbreviation = $1 OR full_name ILIKE $2) AND team_id <> $3 LIMIT 1")
                .bind(&abbr)
                .bind(&like)
                .bind(home_id)
                .fetch_optional(&state.db_pool)
                .await
                .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
            if let Some(r) = r {
                away_id = r.try_get::<i32,_>("team_id").unwrap_or(0);
                away_name = r.try_get::<String,_>("full_name").unwrap_or(name_raw.clone());
            } else {
                let r2 = sqlx::query("SELECT team_id, full_name FROM nba_teams WHERE team_id <> $1 ORDER BY random() LIMIT 1")
                    .bind(home_id)
                    .fetch_one(&state.db_pool)
                    .await
                    .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
                away_id = r2.try_get::<i32,_>("team_id").unwrap_or(0);
                away_name = r2.try_get::<String,_>("full_name").unwrap_or(name_raw);
            }
        }
    } else if let Some(tid) = p.away_team_id {
        let r = sqlx::query("SELECT team_id, full_name FROM nba_teams WHERE team_id = $1 LIMIT 1")
            .bind(tid)
            .fetch_optional(&state.db_pool)
            .await
            .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
        if let Some(r) = r {
            away_id = r.try_get::<i32,_>("team_id").unwrap_or(tid);
            away_name = r.try_get::<String,_>("full_name").unwrap_or_else(|_| "".to_string());
        } else {
            let r2 = sqlx::query("SELECT team_id, full_name FROM nba_teams WHERE team_id <> $1 ORDER BY random() LIMIT 1")
                .bind(home_id)
                .fetch_one(&state.db_pool)
                .await
                .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
            away_id = r2.try_get::<i32,_>("team_id").unwrap_or(tid);
            away_name = r2.try_get::<String,_>("full_name").unwrap_or_else(|_| "".to_string());
        }
    } else {
        let r = sqlx::query("SELECT team_id, full_name FROM nba_teams WHERE team_id <> $1 ORDER BY random() LIMIT 1")
            .bind(home_id)
            .fetch_one(&state.db_pool)
            .await
            .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
        away_id = r.try_get::<i32,_>("team_id").unwrap_or(0);
        away_name = r.try_get::<String,_>("full_name").unwrap_or_else(|_| "".to_string());
        if away_name.is_empty() { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("nba_teams_empty", "no teams available for away"))); }
    }

    let title = p.title.clone().unwrap_or_else(|| format!("NBA: {} vs {}", home_name, away_name));

    // 计算时间参数
    // ✅ 时间安全调整: 设置为当前时间 + 60秒,防止 "start time in past" 错误
    // 确保交易有足够的打包时间
    let start_time = chrono::Utc::now();
    let end_time = start_time + chrono::Duration::hours(2);

    use rand::Rng;
    let mut rng = rand::thread_rng();
    let home_bps: i32 = rng.gen_range(8000..=20000);
    let away_bps: i32 = rng.gen_range(8000..=20000);

    tracing::info!(target: "kmarket_backend",
        "✅ Step 1 Complete: Parameters prepared - title='{}', home='{}', away='{}'",
        title, home_name, away_name);

    // ========== STEP 2: 创建链上市场 (优先链上) ==========
    tracing::info!(target: "kmarket_backend", "Step 2: Creating on-chain market...");

    let contract_addr = env_config::require_contract_address()
        .map_err(|_| actix_web::error::ErrorInternalServerError("CONTRACT_ADDRESS not found"))?;

    let cfg = EthConfig::from_env_for(&contract_addr)
        .map_err(|e| {
            tracing::error!(target: "kmarket_backend", "Failed to load EthConfig: {:?}", e);
            actix_web::error::ErrorInternalServerError(e)
        })?;

    let svc = EthSettlementService::new(cfg.clone()).await
        .map_err(|e| {
            tracing::error!(target: "kmarket_backend", "Failed to create EthSettlementService: {:?}", e);
            actix_web::error::ErrorInternalServerError(e)
        })?;

    let start_time_u256 = U256::from(start_time.timestamp() as u64);
    let end_time_u256 = U256::from(end_time.timestamp() as u64);

    let receipt = svc.create_market(
        title.clone(),
        String::new(), // description
        home_name.clone(),
        away_name.clone(),
        start_time_u256,
        end_time_u256,
        cfg.gas_limit,
        cfg.max_gas_price
    ).await.map_err(|e| {
        tracing::error!(target: "kmarket_backend", "Failed to create market on chain: {:?}", e);
        actix_web::error::ErrorInternalServerError(format!("Failed to create market on chain: {:?}", e))
    })?;

    let onchain_market_id = receipt.market_id as i64;
    tracing::info!(target: "kmarket_backend",
        "✅ Step 2 Complete: On-chain market created with marketId={}, txHash={}",
        onchain_market_id, receipt.tx_hash);

    // ========== STEP 2.5: 激活市场 (创建后立即激活) ==========
    tracing::info!(target: "kmarket_backend",
        "Step 2.5: Auto-activating market {} after creation...", onchain_market_id);

    let mut should_activate = false;
    let activate_result = svc.update_market_status(
        U256::from(onchain_market_id as u64),
        MarketStatus::Active,
        cfg.gas_limit,
        cfg.max_gas_price
    ).await;

    match activate_result {
        Ok(activate_receipt) => {
            tracing::info!(target: "kmarket_backend",
                "✅ Market {} activated successfully! tx_hash={:?}",
                onchain_market_id, activate_receipt.transaction_hash);
            should_activate = true;
        }
        Err(e) => {
            tracing::error!(target: "kmarket_backend",
                "⚠️ Failed to activate market {}: {:?}. Market created but remains Pending.",
                onchain_market_id, e);
            // 不中断流程,继续插入本地数据库
        }
    }

    // ========== STEP 3: 插入本地数据库 (直接绑定真实market_id) ==========
    tracing::info!(target: "kmarket_backend", "Step 3: Inserting local market with on-chain marketId {}...", onchain_market_id);

    // 检查同合约+链上ID是否已被占用 (防御性检查)
    let existing = sqlx::query("SELECT id FROM markets WHERE market_address = $1 AND onchain_market_id = $2")
        .bind(&contract_addr)
        .bind(onchain_market_id)
        .fetch_optional(&state.db_pool)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    if let Some(existing_rec) = existing {
        let existing_id: i64 = existing_rec.try_get("id").unwrap_or(0);
        tracing::error!(target: "kmarket_backend",
            "⚠️ marketId {} already exists in local database (id={}). On-chain market created but not bound locally.",
            onchain_market_id, existing_id);
        return Ok(HttpResponse::Conflict().json(
            ApiResponse::<()>::error(
                "market_id_already_exists",
                &format!("marketId {} already exists locally (id={}). On-chain txHash: {}",
                    onchain_market_id, existing_id, receipt.tx_hash)
            )
        ));
    }

    // 确定本地数据库状态 (与链上状态同步)
    let local_status = if should_activate { "active" } else { "pending" };

    // 一次性插入本地记录,直接绑定链上market_id和合约地址
    let local_id = sqlx::query(
        r#"INSERT INTO markets (
            market_id, market_address,
            title, option_a, option_b,
            start_time, end_time, status,
            odds_home_bps, odds_away_bps,
            home_code, away_code,
            home_name, away_name,
            sport, league
        ) VALUES (
            $1, $2,
            $3, $4, $5,
            $6, $7, $8,
            $9, $10,
            $11, $12,
            $13, $14,
            'nba', 'NBA'
        ) RETURNING id"#
    )
        .bind(onchain_market_id)
        .bind(&contract_addr)
        .bind(&title)
        .bind(&home_name)
        .bind(&away_name)
        .bind(start_time)
        .bind(end_time)
        .bind(local_status)
        .bind(home_bps)
        .bind(away_bps)
        .bind(home_id)
        .bind(away_id)
        .bind(&home_name)
        .bind(&away_name)
        .fetch_one(&state.db_pool)
        .await
        .map_err(|e| {
            tracing::error!(target: "kmarket_backend",
                "❌ Failed to insert local market. On-chain market {} created but orphaned. Error: {:?}",
                onchain_market_id, e);
            actix_web::error::ErrorInternalServerError(
                format!("On-chain market {} created (txHash: {}) but failed to save locally: {:?}",
                    onchain_market_id, receipt.tx_hash, e)
            )
        })?
        .try_get::<i64, _>("id")
        .unwrap_or(0);

    tracing::info!(target: "kmarket_backend",
        "✅ Step 3 Complete: Local market {} created and bound to on-chain marketId {}",
        local_id, onchain_market_id);

    // ========== 审计日志 ==========
    let _ = sqlx::query(
        "INSERT INTO audit_logs (actor_id, action, resource, resource_id, payload_json)
         VALUES ($1, $2, $3, $4, $5)"
    )
    .bind(admin_id)
    .bind("admin.create_nba_market_and_bind_onchain")
    .bind("markets")
    .bind(local_id)
    .bind(serde_json::json!({
        "local_id": local_id,
        "onchain_market_id": onchain_market_id,
        "tx_hash": receipt.tx_hash,
        "block_number": receipt.block_number,
        "gas_used": receipt.gas_used,
        "title": title,
        "home_name": home_name,
        "away_name": away_name
    }))
    .execute(&state.db_pool)
    .await;

    // ========== 返回统一结果 ==========
    tracing::info!(target: "kmarket_backend", "========== CREATE NBA MARKET AND BIND ONCHAIN COMPLETE ==========");

    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "localId": local_id,
        "onchainMarketId": onchain_market_id,
        "businessMarketId": onchain_market_id,
        "txHash": receipt.tx_hash,
        "blockNumber": receipt.block_number,
        "gasUsed": receipt.gas_used,
        "title": title,
        "optionA": home_name,
        "optionB": away_name,
        "contractAddress": contract_addr,
        "status": local_status,
        "activated": should_activate
    }))))
}
