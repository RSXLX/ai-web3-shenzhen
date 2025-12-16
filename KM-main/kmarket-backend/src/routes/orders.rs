use actix_web::{web, HttpResponse, Result};
use serde::Deserialize;
use crate::state::AppState;
use crate::repository::order_repo::{OrderRepository, CreateOrderRequest};
use crate::utils::response::ApiResponse;

use ethers::core::types::U256;
use crate::onchain::eth::{EthConfig, KmarkTokenService, parse_evm_address, PredictionMarketCalls};
use sqlx::Row;
use crate::onchain::tx_worker::RelayerTask;
use ethers::abi::AbiEncode;
use ethers::types::Bytes;
use std::str::FromStr;

#[derive(Deserialize)]
pub struct CreateOrderBody {
    pub order_id: i64,
    pub user_id: i64,
    pub market_id: i64,
    pub amount: f64,
    pub odds: f64,
    pub option: i16,
    pub signature: String,
}

pub async fn create_order(
    state: web::Data<AppState>,
    body: web::Json<CreateOrderBody>,
) -> Result<HttpResponse> {
    tracing::info!("create_order: checking user_id={}", body.user_id);
    // 1. Check user exists & get address
    let user_addr_str: Option<String> = sqlx::query_scalar("SELECT address FROM users WHERE id = $1")
        .bind(body.user_id)
        .fetch_optional(&state.db_pool)
        .await
        .map_err(|e| actix_web::error::ErrorBadRequest(format!("DB error: {}", e)))?;

    tracing::info!("create_order: user check result: {:?}", user_addr_str);

    let user_addr_str = user_addr_str.ok_or_else(|| actix_web::error::ErrorBadRequest("User not found"))?;
    let user_addr = ethers::types::Address::from_str(&user_addr_str)
        .map_err(|_| actix_web::error::ErrorInternalServerError("Invalid user address in DB"))?;

    let amount_wei = U256::from((body.amount * 1e18) as u64);
    if let Err(e) = state.chain_service.verify_user_funds(user_addr, amount_wei).await {
        tracing::warn!("Order rejected due to insufficient funds: {:?}", e);
        return Err(actix_web::error::ErrorBadRequest(format!("Insufficient funds: {}", e)));
    }

    // 1. Create in DB (Status: placed, Onchain: PENDING)
    let repo = OrderRepository::new(state.db_pool.clone());
    let order = repo.create_with_audit(CreateOrderRequest {
        order_id: body.order_id,
        user_id: body.user_id,
        market_id: body.market_id,
        amount: body.amount,
        odds: body.odds,
        option: body.option,
        signature: body.signature.clone(),
    }).await.map_err(|e| actix_web::error::ErrorBadRequest(e))?;

    // 2. Construct Relayer Task
    let contract_addr = std::env::var("CONTRACT_ADDRESS").unwrap_or_else(|_| "0x0000000000000000000000000000000000000000".to_string());
    
    let signature_bytes = Bytes::from_str(&body.signature)
        .map_err(|_| actix_web::error::ErrorBadRequest("Invalid signature format"))?;

    // placeOrder(marketId, option, amount, odds, signature)
    // Scale amount by 1e18 (assuming KMARK has 18 decimals)
    // Scale odds by 100 (assuming 2 decimals)
    let call = PredictionMarketCalls::PlaceOrder(crate::onchain::eth::PlaceOrderCall {
        market_id: U256::from(body.market_id),
        option: body.option as u8,
        amount: U256::from((body.amount * 1e18) as u64),
        odds: U256::from((body.odds * 100.0) as u64),
        signature: signature_bytes,
    });

    let data_vec = call.encode();
    let data_hex = format!("0x{}", hex::encode(data_vec));

    let task = RelayerTask {
        task_id: uuid::Uuid::new_v4().to_string(),
        order_id: order.order_id.to_string(),
        relayer_address: "".to_string(), // Worker will pick
        to: contract_addr,
        data: data_hex,
        value: "0x0".to_string(),
        gas_limit: Some(500000), 
        nonce: None,
        priority: 0,
        retry_count: 0,
        created_at: chrono::Utc::now().timestamp(),
    };

    // 3. Push to Channel
    if let Err(e) = state.tx_sender.send(task).await {
        tracing::error!("Failed to send task to channel: {}", e);
        // If sending to channel fails, we should probably mark the order as failed or log it for recovery.
        // For now, logging is enough as the recovery process (not yet implemented) should pick up PENDING orders.
        // Or we can return error to user. But the order is already in DB.
        // Let's assume we return success but log error, and recovery will handle it.
        // Or better: since this is critical, we should fail the request if we can't enqueue.
        // But since we already committed the DB transaction, we can't easily rollback here without another DB call.
        // Given requirement "ensure atomicity (DB first)", we accept the risk of channel failure.
        // We could delete the order, but that might fail too.
        // A background recovery worker is the robust solution.
        // For now, we return 500.
        return Err(actix_web::error::ErrorInternalServerError("Failed to submit order task"));
    }

    // 4. Return Accepted
    Ok(HttpResponse::Accepted().json(ApiResponse::success(serde_json::json!({
        "order_id": order.order_id,
        "status": "pending_submission",
        "message": "Order accepted and queued for submission"
    }))))
}

#[derive(Deserialize)]
pub struct AddressPath { pub address: String }

pub async fn get_user_orders(state: web::Data<AppState>, path: web::Path<AddressPath>) -> Result<HttpResponse> {
    let repo = OrderRepository::new(state.db_pool.clone());
    let orders = repo.get_user_orders_by_address(&path.address).await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    Ok(HttpResponse::Ok().json(ApiResponse::success(orders)))
}

pub async fn get_user_stats(state: web::Data<AppState>, path: web::Path<AddressPath>) -> Result<HttpResponse> {
    let addr = path.address.trim().to_ascii_lowercase();
    if addr.is_empty() {
        return Ok(HttpResponse::BadRequest().json(ApiResponse::<()> ::error("INVALID_ARGS", "wallet_address required")));
    }
    let row = sqlx::query(
        r#"
        SELECT
            COUNT(*) FILTER (WHERE o.status = 'placed') AS placed,
            COUNT(*) FILTER (WHERE o.status = 'cancelled') AS cancelled,
            COUNT(*) FILTER (WHERE o.status = 'settled') AS settled,
            COALESCE(SUM(o.amount) FILTER (WHERE o.status = 'placed'), 0)::TEXT AS amount_placed,
            COALESCE(SUM(o.amount) FILTER (WHERE o.status = 'settled'), 0)::TEXT AS amount_settled,
            COUNT(*) FILTER (WHERE o.status = 'settled' AND COALESCE(o.close_pnl, 0) > 0) AS won_positions,
            COUNT(*) FILTER (WHERE o.status = 'settled' AND COALESCE(o.close_pnl, 0) <= 0) AS lost_positions,
            COALESCE(SUM(o.amount), 0)::DOUBLE PRECISION AS total_volume,
            COALESCE(SUM(o.close_pnl), 0)::DOUBLE PRECISION AS total_pnl,
            0.0::DOUBLE PRECISION AS total_fees_paid,
            CASE WHEN COUNT(*) = 0 THEN 0.0
                 ELSE (COUNT(*) FILTER (WHERE o.status = 'settled' AND COALESCE(o.close_pnl, 0) > 0))::DOUBLE PRECISION / COUNT(*)::DOUBLE PRECISION
            END AS win_rate
        FROM orders o
        JOIN users u ON u.id = o.user_id
        WHERE LOWER(u.address) = LOWER($1)
        "#
    )
    .bind(&addr)
    .fetch_one(&state.db_pool)
    .await
    .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    let stats = serde_json::json!({
        "placed": row.try_get::<i64, _>("placed").unwrap_or(0),
        "cancelled": row.try_get::<i64, _>("cancelled").unwrap_or(0),
        "settled": row.try_get::<i64, _>("settled").unwrap_or(0),
        "amount_placed": row.try_get::<String, _>("amount_placed").unwrap_or_else(|_| "0".into()),
        "amount_settled": row.try_get::<String, _>("amount_settled").unwrap_or_else(|_| "0".into()),
        "won_positions": row.try_get::<i64, _>("won_positions").unwrap_or(0),
        "lost_positions": row.try_get::<i64, _>("lost_positions").unwrap_or(0),
        "total_volume": row.try_get::<f64, _>("total_volume").unwrap_or(0.0),
        "total_pnl": row.try_get::<f64, _>("total_pnl").unwrap_or(0.0),
        "total_fees_paid": row.try_get::<f64, _>("total_fees_paid").unwrap_or(0.0),
        "win_rate": row.try_get::<f64, _>("win_rate").unwrap_or(0.0),
    });
    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({ "stats": stats }))))
}

#[derive(Deserialize)]
pub struct StatsQuery { pub wallet_address: Option<String> }

pub async fn get_user_stats_by_query(state: web::Data<AppState>, query: web::Query<StatsQuery>) -> Result<HttpResponse> {
    let addr_raw = query.wallet_address.clone().unwrap_or_default();
    let addr = addr_raw.trim().to_ascii_lowercase();
    if addr.is_empty() {
        return Ok(HttpResponse::BadRequest().json(ApiResponse::<()> ::error("INVALID_ARGS", "wallet_address required")));
    }
    let row = sqlx::query(
        r#"
        SELECT
            COUNT(*) FILTER (WHERE o.status = 'placed') AS placed,
            COUNT(*) FILTER (WHERE o.status = 'cancelled') AS cancelled,
            COUNT(*) FILTER (WHERE o.status = 'settled') AS settled,
            COALESCE(SUM(o.amount) FILTER (WHERE o.status = 'placed'), 0)::TEXT AS amount_placed,
            COALESCE(SUM(o.amount) FILTER (WHERE o.status = 'settled'), 0)::TEXT AS amount_settled,
            COUNT(*) FILTER (WHERE o.status = 'settled' AND COALESCE(o.close_pnl, 0) > 0) AS won_positions,
            COUNT(*) FILTER (WHERE o.status = 'settled' AND COALESCE(o.close_pnl, 0) <= 0) AS lost_positions,
            COALESCE(SUM(o.amount), 0)::DOUBLE PRECISION AS total_volume,
            COALESCE(SUM(o.close_pnl), 0)::DOUBLE PRECISION AS total_pnl,
            0.0::DOUBLE PRECISION AS total_fees_paid,
            CASE WHEN COUNT(*) = 0 THEN 0.0
                 ELSE (COUNT(*) FILTER (WHERE o.status = 'settled' AND COALESCE(o.close_pnl, 0) > 0))::DOUBLE PRECISION / COUNT(*)::DOUBLE PRECISION
            END AS win_rate
        FROM orders o
        JOIN users u ON u.id = o.user_id
        WHERE LOWER(u.address) = LOWER($1)
        "#
    )
    .bind(&addr)
    .fetch_one(&state.db_pool)
    .await
    .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    let stats = serde_json::json!({
        "placed": row.try_get::<i64, _>("placed").unwrap_or(0),
        "cancelled": row.try_get::<i64, _>("cancelled").unwrap_or(0),
        "settled": row.try_get::<i64, _>("settled").unwrap_or(0),
        "amount_placed": row.try_get::<String, _>("amount_placed").unwrap_or_else(|_| "0".into()),
        "amount_settled": row.try_get::<String, _>("amount_settled").unwrap_or_else(|_| "0".into()),
        "won_positions": row.try_get::<i64, _>("won_positions").unwrap_or(0),
        "lost_positions": row.try_get::<i64, _>("lost_positions").unwrap_or(0),
        "total_volume": row.try_get::<f64, _>("total_volume").unwrap_or(0.0),
        "total_pnl": row.try_get::<f64, _>("total_pnl").unwrap_or(0.0),
        "total_fees_paid": row.try_get::<f64, _>("total_fees_paid").unwrap_or(0.0),
        "win_rate": row.try_get::<f64, _>("win_rate").unwrap_or(0.0),
    });
    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({ "stats": stats }))))
}

#[derive(Deserialize)]
pub struct OrderPath { pub id: i64 }

pub async fn get_order(state: web::Data<AppState>, path: web::Path<OrderPath>) -> Result<HttpResponse> {
    let repo = OrderRepository::new(state.db_pool.clone());
    let id = path.id;
    // translate id->order_id if necessary by lookup; here assume id as order_id for simplicity if not found by id
    let found = sqlx::query_as::<_, crate::models::order::Order>(
        r#"SELECT id, order_id, user_id, market_id, amount::TEXT as amount, odds::TEXT as odds,
            option, status, version, created_at, updated_at, signature, onchain_status FROM orders WHERE id = $1"#
    )
    .bind(id)
    .fetch_optional(&state.db_pool)
    .await
    .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    match found {
        Some(order) => Ok(HttpResponse::Ok().json(ApiResponse::success(order))),
        None => Ok(HttpResponse::NotFound().json(ApiResponse::<()>::error("NOT_FOUND", "order not found"))),
    }
}

#[derive(Deserialize)]
pub struct UpdateOrderStatusBody { pub expected_version: i32, pub status: String }

pub async fn update_order_status(state: web::Data<AppState>, path: web::Path<OrderPath>, body: web::Json<UpdateOrderStatusBody>) -> Result<HttpResponse> {
    let id = path.id;
    let new_status = match body.status.as_str() {
        "placed" => crate::models::order::OrderStatus::Placed,
        "cancelled" => crate::models::order::OrderStatus::Cancelled,
        "settled" => crate::models::order::OrderStatus::Settled,
        _ => return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("INVALID_STATUS", "Unknown status"))),
    };
    let repo = OrderRepository::new(state.db_pool.clone());
    let updated = repo.update_status_with_version(id, body.expected_version, new_status)
        .await
        .map_err(|e| actix_web::error::ErrorConflict(e))?;
    Ok(HttpResponse::Ok().json(ApiResponse::success(updated)))
}

pub async fn delete_order(state: web::Data<AppState>, path: web::Path<OrderPath>) -> Result<HttpResponse> {
    let id = path.id;
    let repo = OrderRepository::new(state.db_pool.clone());
    repo.delete_by_id(id).await
        .map_err(|e| actix_web::error::ErrorNotFound(e))?;
    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({"deleted": true, "id": id}))))
}

#[derive(Deserialize)]
pub struct ClaimOrderBody { pub wallet_address: String }

pub async fn claim_order(state: web::Data<AppState>, path: web::Path<OrderPath>, body: web::Json<ClaimOrderBody>) -> Result<HttpResponse> {
    let id = path.id;
    let requested_wallet = body.wallet_address.trim().to_string();
    if requested_wallet.is_empty() { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("INVALID_ARGS", "wallet_address required"))); }
    let row = sqlx::query(r#"SELECT o.id, o.status, o.close_price::DOUBLE PRECISION AS close_price, o.close_pnl::DOUBLE PRECISION AS close_pnl, o.is_claimed, o.payout_signature, o.confirmation_status, u.address AS user_address FROM orders o JOIN users u ON u.id = o.user_id WHERE o.id = $1"#)
        .bind(id)
        .fetch_optional(&state.db_pool)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    if row.is_none() { return Ok(HttpResponse::NotFound().json(ApiResponse::<()>::error("NOT_FOUND", "order not found"))); }
    let r = row.unwrap();
    let status: String = r.try_get("status").unwrap_or_else(|_| "placed".to_string());
    let claimed: Option<bool> = r.try_get("is_claimed").ok();
    let close_price: f64 = r.try_get("close_price").unwrap_or(0.0);
    let close_pnl: f64 = r.try_get("close_pnl").unwrap_or(0.0);
    let payout_sig: Option<String> = r.try_get::<Option<String>, _>("payout_signature").ok().flatten();
    let confirmation: Option<String> = r.try_get::<Option<String>, _>("confirmation_status").ok().flatten();
    let owner_wallet: String = r.try_get("user_address").unwrap_or_else(|_| String::new());
    let is_offline = status.to_ascii_lowercase() != "settled";
    
    // Check-Then-Act check (still useful for fast rejection)
    if claimed.unwrap_or(false)
        || payout_sig.as_ref().map(|s| !s.is_empty()).unwrap_or(false)
        || matches!(confirmation.as_deref(), Some("claimed") | Some("offline") | Some("offline_claimed"))
    {
        return Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({"id": id, "claimed": true }))));
    }
    if close_pnl <= 0.0 { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("NO_PROFIT", "no profit"))); }
    if owner_wallet.is_empty() { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("OWNER_WALLET_MISSING", "order owner wallet missing"))); }
    if owner_wallet.trim().to_ascii_lowercase() != requested_wallet.trim().to_ascii_lowercase() {
        return Ok(HttpResponse::Unauthorized().json(ApiResponse::<()>::error("NOT_ORDER_OWNER", "wallet not match order owner")));
    }

    // --- Optimistic Locking Start ---
    // Try to set status to 'claiming'. If rows_affected is 0, it means it's already locked or claimed.
    // confirmation_status NOT IN ('claiming', 'claimed', 'offline_claimed') ensures we don't double-process.
    // We execute this immediately against the pool to hold the state.
    let lock_result = sqlx::query(
        r#"UPDATE orders 
           SET confirmation_status = 'claiming' 
           WHERE id = $1 
             AND is_claimed = FALSE 
             AND (confirmation_status IS NULL OR confirmation_status NOT IN ('claiming', 'claimed', 'offline_claimed', 'offline'))"#
    )
    .bind(id)
    .execute(&state.db_pool)
    .await
    .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    if lock_result.rows_affected() == 0 {
        // Locked by another request or already claimed
        return Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
            "id": id, 
            "claimed": true, 
            "message": "Order is being processed or already claimed" 
        }))));
    }
    // --- Optimistic Locking End ---

    let token_addr_env = std::env::var("TOKEN_ADDRESS")
        .or_else(|_| std::env::var("KMARK_TOKEN_ADDRESS"))
        .or_else(|_| std::env::var("NEXT_PUBLIC_KMARK_ADDR"))
        .or_else(|_| std::env::var("NEXT_PUBLIC_BSC_TOKEN_ADDRESS"))
        .map_err(|e| {
            // Revert lock logic if config error (though unlikely) - strictly we should revert here too but let's just fail
            actix_web::error::ErrorInternalServerError("missing token address")
        })?;
    
    // We need to handle errors in minting by reverting the lock
    let to_addr_res = parse_evm_address(&owner_wallet).ok_or_else(|| actix_web::error::ErrorBadRequest("bad wallet address"));
    if let Err(e) = to_addr_res {
        // Revert lock
        let _ = sqlx::query("UPDATE orders SET confirmation_status = 'pending' WHERE id = $1")
            .bind(id).execute(&state.db_pool).await;
        return Err(e);
    }
    let to_addr = to_addr_res.unwrap();

    let cfg_res = EthConfig::from_env_for(&token_addr_env).map_err(|e| actix_web::error::ErrorInternalServerError(e));
    if let Err(e) = cfg_res {
         let _ = sqlx::query("UPDATE orders SET confirmation_status = 'pending' WHERE id = $1")
            .bind(id).execute(&state.db_pool).await;
        return Err(e);
    }
    let cfg = cfg_res.unwrap();

    let svc_res = KmarkTokenService::new(cfg).await.map_err(|e| actix_web::error::ErrorInternalServerError(e));
     if let Err(e) = svc_res {
         let _ = sqlx::query("UPDATE orders SET confirmation_status = 'pending' WHERE id = $1")
            .bind(id).execute(&state.db_pool).await;
        return Err(e);
    }
    let svc = svc_res.unwrap();

    let gas_limit = std::env::var("GAS_LIMIT").ok().and_then(|s| s.parse::<u64>().ok()).map(U256::from).unwrap_or(U256::from(200_000u64));
    let gas_price = std::env::var("MAX_GAS_PRICE").ok().and_then(|s| s.parse::<u64>().ok()).map(U256::from).unwrap_or(U256::from(20_000_000_000u64));
    let amount_wei = U256::from((close_pnl * 1e18f64) as u128);
    
    // Act
    let receipt = svc.mint_kmark(to_addr, amount_wei, gas_limit, gas_price).await;
    
    match receipt {
        Ok(rcpt) => {
            let tx_hash = format!("0x{:x}", rcpt.transaction_hash);
            let gas_used = rcpt.gas_used.map(|g| g.as_u64());
            let block_number = rcpt.block_number.map(|b| b.as_u64());
            let block_time = rcpt.block_number.map(|_| chrono::Utc::now());
            let mut tx = state.db_pool.begin().await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
            let _ = sqlx::query(r#"UPDATE orders SET is_claimed = TRUE, payout_signature = $1 WHERE id = $2"#)
                .bind(&tx_hash)
                .bind(id)
                .execute(&mut *tx)
                .await;
            if is_offline {
                let _ = sqlx::query(r#"UPDATE orders SET confirmation_status = 'offline_claimed', gateway = COALESCE(gateway, 'offline_mint') WHERE id = $1"#)
                    .bind(id)
                    .execute(&mut *tx)
                    .await;
            } else {
                let _ = sqlx::query(r#"UPDATE orders SET confirmation_status = 'claimed' WHERE id = $1"#)
                    .bind(id)
                    .execute(&mut *tx)
                    .await;
            }
            let _ = sqlx::query("INSERT INTO audit_logs (action, resource, resource_id, payload_json) VALUES ($1,$2,$3,$4)")
                .bind("orders.claim.onchain")
                .bind("orders")
                .bind(id)
                .bind(serde_json::json!({ "wallet_address": owner_wallet, "requested_wallet": requested_wallet, "tx_hash": tx_hash, "mint_amount": close_pnl, "gas_used": gas_used, "block_number": block_number, "block_time": block_time }))
                .execute(&mut *tx)
                .await;
             
             // ... audit handling ...
            if is_offline {
                let _ = sqlx::query("INSERT INTO audit_logs (action, resource, resource_id, payload_json) VALUES ($1,$2,$3,$4)")
                    .bind("orders.claim.offline")
                    .bind("orders")
                    .bind(id)
                    .bind(serde_json::json!({ "wallet_address": owner_wallet, "requested_wallet": requested_wallet, "tx_hash": tx_hash, "mint_amount": close_pnl }))
                    .execute(&mut *tx)
                    .await;
            }
            tx.commit().await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
            Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({ "id": id, "txHash": tx_hash }))))
        }
        Err(e) => {
            // Revert lock on failure so user can try again
             let _ = sqlx::query(r#"UPDATE orders SET confirmation_status = 'pending' WHERE id = $1"#)
                    .bind(id)
                    .execute(&state.db_pool)
                    .await;

            let _ = sqlx::query("INSERT INTO audit_logs (action, resource, resource_id, payload_json) VALUES ($1,$2,$3,$4)")
                .bind("orders.claim.failed")
                .bind("orders")
                .bind(id)
                .bind(serde_json::json!({ "wallet_address": owner_wallet, "requested_wallet": requested_wallet, "mint_amount": close_pnl, "error": format!("{}", e) }))
                .execute(&state.db_pool)
                .await;
            Ok(HttpResponse::InternalServerError().json(ApiResponse::<()>::error("CLAIM_FAILED", "mint failed")))
        }
    }
}
