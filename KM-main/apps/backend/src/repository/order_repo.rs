use anyhow::Result;
use sqlx::{PgPool, Row};

use crate::models::order::{Order, OrderStatus};
use crate::models::dto::FrontendPosition;
use crate::utils::errors::{DataAccessError, translate_sqlx_error};
use crate::repository::user_repo::DEFAULT_KMARK_BALANCE;

pub struct OrderRepository { db_pool: PgPool }

impl OrderRepository {
    pub fn new(db_pool: PgPool) -> Self { Self { db_pool } }

    pub async fn create(&self, req: CreateOrderRequest) -> Result<Order, DataAccessError> {
        if req.order_id <= 0 || req.user_id <= 0 || req.market_id <= 0 || req.amount <= 0.0 || req.odds <= 0.0 || (req.option != 1 && req.option != 2 && req.option != 0) {
            return Err(DataAccessError::InvalidArgument("order fields".into()));
        }
        let rec = sqlx::query_as::<_, Order>(
            r#"
            INSERT INTO orders (order_id, user_id, market_id, fixture_id, amount, odds, option, signature, status, leverage, margin, take_profit_odds, stop_loss_odds, tp_sl_status)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'placed', $9, $10, $11, $12, 'none')
            RETURNING id, order_id, user_id, market_id, fixture_id, amount::TEXT as amount, odds::TEXT as odds,
                      option, status, version, created_at, updated_at, signature, onchain_status,
                      order_type, limit_odds::TEXT as limit_odds, close_price::TEXT as close_price,
                      close_pnl::TEXT as close_pnl, closed_at, leverage, margin::TEXT as margin,
                      liquidation_price::TEXT as liquidation_price, liquidated_at, liquidation_reason,
                      take_profit_odds::TEXT as take_profit_odds, stop_loss_odds::TEXT as stop_loss_odds, tp_sl_status
            "#
        )
        .bind(req.order_id)
        .bind(req.user_id)
        .bind(req.market_id)
        .bind(req.fixture_id)
        .bind(req.amount)
        .bind(req.odds)
        .bind(req.option)
        .bind(&req.signature)
        .bind(req.leverage)
        .bind(req.margin)
        .bind(req.take_profit_odds)
        .bind(req.stop_loss_odds)
        .fetch_one(&self.db_pool)
        .await
        .map_err(translate_sqlx_error)?;

        Ok(rec)
    }

    /// Create order and write audit log atomically in a transaction
    pub async fn create_with_audit(&self, req: CreateOrderRequest) -> Result<Order, DataAccessError> {
        if req.order_id <= 0 || req.user_id <= 0 || req.market_id <= 0 || req.amount <= 0.0 || req.odds <= 0.0 || (req.option != 1 && req.option != 2 && req.option != 0) {
            return Err(DataAccessError::InvalidArgument("order fields".into()));
        }
        let mut tx = self.db_pool.begin().await.map_err(translate_sqlx_error)?;

        let order = sqlx::query_as::<_, Order>(
            r#"
            INSERT INTO orders (order_id, user_id, market_id, fixture_id, amount, odds, option, signature, status, leverage, margin, take_profit_odds, stop_loss_odds, tp_sl_status)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'placed', $9, $10, $11, $12, 'none')
            RETURNING id, order_id, user_id, market_id, fixture_id, amount::TEXT as amount, odds::TEXT as odds,
                      option, status, version, created_at, updated_at, signature, onchain_status,
                      order_type, limit_odds::TEXT as limit_odds, close_price::TEXT as close_price,
                      close_pnl::TEXT as close_pnl, closed_at, leverage, margin::TEXT as margin,
                      liquidation_price::TEXT as liquidation_price, liquidated_at, liquidation_reason,
                      take_profit_odds::TEXT as take_profit_odds, stop_loss_odds::TEXT as stop_loss_odds, tp_sl_status
            "#
        )
        .bind(req.order_id)
        .bind(req.user_id)
        .bind(req.market_id)
        .bind(req.fixture_id)
        .bind(req.amount)
        .bind(req.odds)
        .bind(req.option)
        .bind(&req.signature)
        .bind(req.leverage)
        .bind(req.margin)
        .bind(req.take_profit_odds)
        .bind(req.stop_loss_odds)
        .fetch_one(&mut *tx)
        .await
        .map_err(translate_sqlx_error)?;

        sqlx::query(
            r#"INSERT INTO order_audits (order_id, action, detail) VALUES ($1, 'created', '{}'::jsonb)"#
        )
        .bind(order.order_id)
        .execute(&mut *tx)
        .await
        .map_err(translate_sqlx_error)?;

        tx.commit().await.map_err(translate_sqlx_error)?;
        Ok(order)
    }

    /// Create order and write audit log with detail atomically in a transaction
    pub async fn create_with_audit_detail(&self, req: CreateOrderRequest, detail: serde_json::Value) -> Result<Order, DataAccessError> {
        tracing::debug!(target: "kmarket_backend", "order_repo: create_with_audit_detail start, order_id={}, user_id={}, market_id={}", req.order_id, req.user_id, req.market_id);

        if req.order_id <= 0 || req.user_id <= 0 || req.market_id <= 0 || req.amount <= 0.0 || req.odds <= 0.0 || (req.option != 1 && req.option != 2 && req.option != 0) {
            tracing::error!(target: "kmarket_backend", "order_repo: invalid arguments, order_id={}, user_id={}, market_id={}, amount={}, odds={}, option={}", req.order_id, req.user_id, req.market_id, req.amount, req.odds, req.option);
            return Err(DataAccessError::InvalidArgument("order fields".into()));
        }
        let mut tx = self.db_pool.begin().await.map_err(|e| {
            tracing::error!(target: "kmarket_backend", "order_repo: failed to begin transaction, error={:?}", e);
            translate_sqlx_error(e)
        })?;

        let order = sqlx::query_as::<_, Order>(
            r#"
            INSERT INTO orders (order_id, user_id, market_id, fixture_id, amount, odds, option, signature, status, leverage, margin, take_profit_odds, stop_loss_odds, tp_sl_status)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'placed', $9, $10, $11, $12, 'none')
            RETURNING id, order_id, user_id, market_id, fixture_id, amount::TEXT as amount, odds::TEXT as odds,
                      option, status, version, created_at, updated_at, signature, onchain_status,
                      order_type, limit_odds::TEXT as limit_odds, close_price::TEXT as close_price,
                      close_pnl::TEXT as close_pnl, closed_at, leverage, margin::TEXT as margin,
                      liquidation_price::TEXT as liquidation_price, liquidated_at, liquidation_reason,
                      take_profit_odds::TEXT as take_profit_odds, stop_loss_odds::TEXT as stop_loss_odds, tp_sl_status
            "#
        )
        .bind(req.order_id)
        .bind(req.user_id)
        .bind(req.market_id)
        .bind(req.fixture_id)
        .bind(req.amount)
        .bind(req.odds)
        .bind(req.option)
        .bind(&req.signature)
        .bind(req.leverage)
        .bind(req.margin)
        .bind(req.take_profit_odds)
        .bind(req.stop_loss_odds)
        .fetch_one(&mut *tx)
        .await
        .map_err(|e| {
            tracing::error!(target: "kmarket_backend", "order_repo: failed to insert order, order_id={}, user_id={}, market_id={}, error={:?}", req.order_id, req.user_id, req.market_id, e);
            translate_sqlx_error(e)
        })?;

        tracing::debug!(target: "kmarket_backend", "order_repo: order inserted, id={}, now inserting audit log", order.id);

        sqlx::query(
            r#"INSERT INTO order_audits (order_id, action, detail) VALUES ($1, 'created', $2::jsonb)"#
        )
        .bind(order.order_id)
        .bind(detail)
        .execute(&mut *tx)
        .await
        .map_err(|e| {
            tracing::error!(target: "kmarket_backend", "order_repo: failed to insert audit log, order_id={}, error={:?}", order.order_id, e);
            translate_sqlx_error(e)
        })?;

        tracing::debug!(target: "kmarket_backend", "order_repo: audit log inserted, committing transaction");

        tx.commit().await.map_err(|e| {
            tracing::error!(target: "kmarket_backend", "order_repo: failed to commit transaction, order_id={}, error={:?}", order.order_id, e);
            translate_sqlx_error(e)
        })?;

        tracing::info!(target: "kmarket_backend", "order_repo: order created successfully, id={}, order_id={}", order.id, order.order_id);
        Ok(order)
    }

    pub async fn find_by_order_id(&self, order_id: i64) -> Result<Option<Order>, DataAccessError> {
        if order_id <= 0 { return Err(DataAccessError::InvalidArgument("order_id".into())); }
        let rec = sqlx::query_as::<_, Order>(
            r#"
            SELECT id, order_id, user_id, market_id, amount::TEXT as amount, odds::TEXT as odds,
                   option, status, version, created_at, updated_at, signature, onchain_status
            FROM orders WHERE order_id = $1
            "#
        )
        .bind(order_id)
        .fetch_optional(&self.db_pool)
        .await
        .map_err(translate_sqlx_error)?;
        Ok(rec)
    }

    pub async fn update_status_with_version(&self, id: i64, expected_version: i32, new_status: OrderStatus) -> Result<Order, DataAccessError> {
        if id <= 0 { return Err(DataAccessError::InvalidArgument("id".into())); }
        let rec = sqlx::query_as::<_, Order>(
            r#"
            UPDATE orders SET status = $1, version = version + 1
            WHERE id = $2 AND version = $3
            RETURNING id, order_id, user_id, market_id, amount::TEXT as amount, odds::TEXT as odds,
                      option, status, version, created_at, updated_at, signature, onchain_status
            "#
        )
        .bind(new_status)
        .bind(id)
        .bind(expected_version)
        .fetch_optional(&self.db_pool)
        .await
        .map_err(translate_sqlx_error)?
        .ok_or(DataAccessError::ConcurrencyConflict("orders".into()))?;
        Ok(rec)
    }

    /// Cancel order with close fields (price, pnl, closed_at) and audit, with optimistic version check
    pub async fn cancel_with_close_fields(&self, id: i64, expected_version: i32, close_price: Option<f64>, close_pnl: Option<f64>, audit_detail: serde_json::Value) -> Result<Order, DataAccessError> {
        if id <= 0 { return Err(DataAccessError::InvalidArgument("id".into())); }
        let mut tx = self.db_pool.begin().await.map_err(translate_sqlx_error)?;
        let rec = sqlx::query_as::<_, Order>(
            r#"
            UPDATE orders
            SET status = 'cancelled', version = version + 1,
                closed_at = NOW(), close_price = COALESCE($1, close_price), close_pnl = COALESCE($2, close_pnl)
            WHERE id = $3 AND version = $4
            RETURNING id, order_id, user_id, market_id, amount::TEXT as amount, odds::TEXT as odds,
                      option, status, version, created_at, updated_at, signature, onchain_status
            "#
        )
        .bind(close_price)
        .bind(close_pnl)
        .bind(id)
        .bind(expected_version)
        .fetch_optional(&mut *tx)
        .await
        .map_err(translate_sqlx_error)?
        .ok_or(DataAccessError::ConcurrencyConflict("orders".into()))?;

        // write audit with detail
        sqlx::query(r#"INSERT INTO order_audits (order_id, action, detail) VALUES ($1, 'cancelled', $2::jsonb)"#)
            .bind(rec.order_id)
            .bind(audit_detail)
            .execute(&mut *tx)
            .await
            .map_err(translate_sqlx_error)?;

        // update users.total_pnl aggregate
        let _ = sqlx::query(r#"
            UPDATE users SET total_pnl = COALESCE(total_pnl, 0) + COALESCE((SELECT close_pnl FROM orders WHERE id = $1), 0)
            WHERE id = (SELECT user_id FROM orders WHERE id = $1)
        "#)
        .bind(id)
        .execute(&mut *tx)
        .await;

        // Refund KMARK balance if close_price is provided (indicating a refund amount)
        if let Some(refund_amount) = close_price {
            if refund_amount > 0.0 {
                let refund_wei = (refund_amount * 1e18) as u128;
                let refund_wei_str = refund_wei.to_string();
                
                // Update user kmark_balance
                let _ = sqlx::query(r#"
                    UPDATE users 
                    SET kmark_balance = COALESCE(kmark_balance, $3::NUMERIC) + $1::NUMERIC 
                    WHERE id = $2
                "#)
                .bind(refund_wei_str)
                .bind(rec.user_id)
                .bind(DEFAULT_KMARK_BALANCE)
                .execute(&mut *tx)
                .await
                .map_err(translate_sqlx_error)?;
            }
        }

        tx.commit().await.map_err(translate_sqlx_error)?;
        Ok(rec)
    }

    pub async fn liquidate_with_close_fields(&self, id: i64, expected_version: i32, liquidation_price: Option<f64>, close_pnl: Option<f64>, reason: Option<String>) -> Result<Order, DataAccessError> {
        if id <= 0 { return Err(DataAccessError::InvalidArgument("id".into())); }
        let mut tx = self.db_pool.begin().await.map_err(translate_sqlx_error)?;
        let cols = sqlx::query("SELECT column_name FROM information_schema.columns WHERE table_name = 'orders' AND column_name IN ('liquidated_at','liquidation_price','liquidation_reason')")
            .fetch_all(&mut *tx)
            .await
            .unwrap_or_default();
        let has_liq = cols.iter().any(|r| r.try_get::<String, _>("column_name").ok().as_deref() == Some("liquidated_at"));
        let has_liq_price = cols.iter().any(|r| r.try_get::<String, _>("column_name").ok().as_deref() == Some("liquidation_price"));
        let has_liq_reason = cols.iter().any(|r| r.try_get::<String, _>("column_name").ok().as_deref() == Some("liquidation_reason"));
        let rec = if has_liq && has_liq_price && has_liq_reason {
            sqlx::query_as::<_, Order>(
                r#"
                UPDATE orders
                SET status = 'liquidated', version = version + 1,
                    liquidated_at = NOW(), liquidation_price = COALESCE($1, liquidation_price), close_pnl = COALESCE($2, close_pnl), closed_at = NOW(), liquidation_reason = COALESCE($5, liquidation_reason), close_price = COALESCE($1, close_price)
                WHERE id = $3 AND version = $4
                RETURNING id, order_id, user_id, market_id, amount::TEXT as amount, odds::TEXT as odds,
                      option, status, version, created_at, updated_at, signature, onchain_status
            "#
        )
            .bind(liquidation_price)
            .bind(close_pnl)
            .bind(id)
            .bind(expected_version)
            .bind(reason.clone())
            .fetch_optional(&mut *tx)
            .await
            .map_err(translate_sqlx_error)?
        } else {
            sqlx::query_as::<_, Order>(
                r#"
                UPDATE orders
                SET status = 'liquidated', version = version + 1,
                    close_price = COALESCE($1, close_price), close_pnl = COALESCE($2, close_pnl), closed_at = NOW()
                WHERE id = $3 AND version = $4
                RETURNING id, order_id, user_id, market_id, amount::TEXT as amount, odds::TEXT as odds,
                          option, status, version, created_at, updated_at, signature, onchain_status
                "#
            )
            .bind(liquidation_price)
            .bind(close_pnl)
            .bind(id)
            .bind(expected_version)
            .fetch_optional(&mut *tx)
            .await
            .map_err(translate_sqlx_error)?
        }
        .ok_or(DataAccessError::ConcurrencyConflict("orders".into()))?;

        sqlx::query(r#"INSERT INTO audit_logs (action, resource, resource_id, payload_json) VALUES ($1, $2, $3, $4)"#)
            .bind("system.liquidate")
            .bind("orders")
            .bind(rec.id)
            .bind(serde_json::json!({"reason": reason}))
            .execute(&mut *tx)
            .await
            .map_err(translate_sqlx_error)?;

        let _ = sqlx::query(r#"
            UPDATE users SET total_pnl = COALESCE(total_pnl, 0) + COALESCE((SELECT close_pnl FROM orders WHERE id = $1), 0)
            WHERE id = (SELECT user_id FROM orders WHERE id = $1)
        "#)
        .bind(id)
        .execute(&mut *tx)
        .await;

        tx.commit().await.map_err(translate_sqlx_error)?;
        Ok(rec)
    }

    /// Get orders for a user by address with pagination and status filter
    pub async fn get_user_orders_paged(&self, address: &str, page: i64, limit: i64, status_filter: Option<String>) -> Result<(Vec<Order>, i64), DataAccessError> {
        if address.trim().is_empty() { return Err(DataAccessError::InvalidArgument("address".into())); }
        
        // 1. Count total
        let mut count_sql = String::from("SELECT COUNT(*) AS total FROM orders o JOIN users u ON u.id = o.user_id WHERE LOWER(u.address) = LOWER($1)");
        let mut idx = 2;
        if let Some(st) = &status_filter {
            match st.as_str() {
                "open" | "placed" => { count_sql.push_str(&format!(" AND o.status = 'placed'")); }
                "closed" | "settled" => { count_sql.push_str(&format!(" AND (o.status = 'settled' OR o.status = 'cancelled' OR o.status = 'liquidated')")); }
                "history" => { /* no filter */ }
                _ => {}
            }
        }
        
        let row = sqlx::query(&count_sql)
            .bind(address)
            .fetch_one(&self.db_pool)
            .await
            .map_err(translate_sqlx_error)?;
        let total: i64 = row.try_get("total").unwrap_or(0);

        // 2. Fetch data
        let mut data_sql = String::from(r#"
            SELECT o.id, o.order_id, o.user_id, o.market_id, 
                   o.fixture_id,
                   o.amount::TEXT as amount, o.odds::TEXT as odds,
                   o.option, o.status, o.version, 
                   o.created_at, o.updated_at, o.signature, o.onchain_status,
                   o.order_type, o.limit_odds::TEXT as limit_odds,
                   o.close_price::TEXT as close_price,
                   o.close_pnl::TEXT as close_pnl, o.closed_at,
                   o.leverage, o.margin::TEXT as margin,
                   o.liquidation_price::TEXT as liquidation_price,
                   o.liquidated_at, o.liquidation_reason
            FROM orders o
            JOIN users u ON u.id = o.user_id
            WHERE LOWER(u.address) = LOWER($1)
        "#);
        
        if let Some(st) = &status_filter {
            match st.as_str() {
                "open" | "placed" => { data_sql.push_str(" AND o.status = 'placed'"); }
                "closed" | "settled" => { data_sql.push_str(" AND (o.status = 'settled' OR o.status = 'cancelled' OR o.status = 'liquidated')"); }
                _ => {}
            }
        }
        
        data_sql.push_str(" ORDER BY o.created_at DESC LIMIT $2 OFFSET $3");

        let offset = (page - 1) * limit;
        
        let rows = sqlx::query_as::<_, Order>(&data_sql)
            .bind(address)
            .bind(limit)
            .bind(offset)
            .fetch_all(&self.db_pool)
            .await
            .map_err(translate_sqlx_error)?;

        Ok((rows, total))
    }

    /// Get orders for a user by address
    pub async fn get_user_orders_by_address(&self, address: &str) -> Result<Vec<Order>, DataAccessError> {
        if address.trim().is_empty() { return Err(DataAccessError::InvalidArgument("address".into())); }
        let rows = sqlx::query_as::<_, Order>(
            r#"
            SELECT o.id, o.order_id, o.user_id, o.market_id, 
                   o.fixture_id,
                   o.amount::TEXT as amount, o.odds::TEXT as odds,
                   o.option, o.status, o.version, 
                   o.created_at, o.updated_at, o.signature, o.onchain_status,
                   o.order_type, o.limit_odds::TEXT as limit_odds,
                   o.close_price::TEXT as close_price,
                   o.close_pnl::TEXT as close_pnl, o.closed_at,
                   o.leverage, o.margin::TEXT as margin,
                   o.liquidation_price::TEXT as liquidation_price,
                   o.liquidated_at, o.liquidation_reason
            FROM orders o
            JOIN users u ON u.id = o.user_id
            WHERE LOWER(u.address) = LOWER($1)
            ORDER BY o.created_at DESC
            "#
        )
        .bind(address)
        .fetch_all(&self.db_pool)
        .await
        .map_err(translate_sqlx_error)?;
        Ok(rows)
    }

    /// Aggregate user stats by address
    pub async fn get_user_stats(&self, address: &str) -> Result<UserStats, DataAccessError> {
        if address.trim().is_empty() { return Err(DataAccessError::InvalidArgument("address".into())); }
        let row = sqlx::query(
            r#"
            SELECT
                COUNT(*) FILTER (WHERE o.status = 'placed') AS placed,
                COUNT(*) FILTER (WHERE o.status = 'cancelled') AS cancelled,
                COUNT(*) FILTER (WHERE o.status = 'settled') AS settled,
                COALESCE(SUM(o.amount) FILTER (WHERE o.status = 'placed'), 0)::TEXT AS amount_placed,
                COALESCE(SUM(o.amount) FILTER (WHERE o.status = 'settled'), 0)::TEXT AS amount_settled
            FROM orders o
            JOIN users u ON u.id = o.user_id
            WHERE u.address = $1
            "#
        )
        .bind(address)
        .fetch_one(&self.db_pool)
        .await
        .map_err(translate_sqlx_error)?;
        Ok(UserStats {
            placed: row.try_get("placed").unwrap_or(0),
            cancelled: row.try_get("cancelled").unwrap_or(0),
            settled: row.try_get("settled").unwrap_or(0),
            amount_placed: row.try_get("amount_placed").unwrap_or_else(|_| "0".into()),
            amount_settled: row.try_get("amount_settled").unwrap_or_else(|_| "0".into()),
        })
    }

    #[allow(unused_assignments)]
    pub async fn get_frontend_positions(&self, address: &str, status: Option<String>, fixture_id: Option<String>, page: i64, limit: i64) -> Result<(Vec<FrontendPosition>, i64), DataAccessError> {
        if address.trim().is_empty() { return Err(DataAccessError::InvalidArgument("address".into())); }
        let page = page.max(1);
        let limit = limit.clamp(1, 100);
        let offset = (page - 1) * limit;

        let mut count_sql = String::from("SELECT COUNT(*) AS total FROM orders o JOIN users u ON u.id = o.user_id JOIN markets m ON m.id = o.market_id WHERE LOWER(u.address) = LOWER($1)");
        let mut idx = 2;
        if let Some(st) = &status {
            match st.as_str() {
                "current" | "open" => { count_sql.push_str(&format!(" AND o.status = ${}::order_status", idx)); idx += 1; }
                "history" | "closed" => { count_sql.push_str(&format!(" AND o.status <> ${}::order_status", idx)); idx += 1; }
                _ => {}
            }
        }
        if let Some(fid) = &fixture_id {
            if fid.chars().all(|c| c.is_ascii_digit()) {
                count_sql.push_str(&format!(" AND m.market_id = ${}", idx)); idx += 1;
            } else {
                count_sql.push_str(&format!(" AND m.market_address = ${}", idx)); idx += 1;
            }
        }
        let mut qc = sqlx::query(&count_sql).bind(address);
        if let Some(st) = &status { match st.as_str() { "current" | "open" => { qc = qc.bind("placed"); }, "history" | "closed" => { qc = qc.bind("placed"); }, _ => {} } }
        if let Some(fid) = &fixture_id { if fid.chars().all(|c| c.is_ascii_digit()) { qc = qc.bind(fid.parse::<i64>().unwrap_or(0)); } else { qc = qc.bind(fid.to_string()); } }
        let row = qc.fetch_one(&self.db_pool).await.map_err(translate_sqlx_error)?;
        let total: i64 = row.try_get("total").unwrap_or(0);

        let mut data_sql = String::from(
            r#"SELECT
                o.id AS id,
                o.user_id AS user_id,
                o.market_id AS market_id,
                u.address AS wallet_address,
                m.market_address AS market_address,
                NULL::TEXT AS bet_address,
                o.id AS nonce,
                CASE WHEN o.status = 'placed' THEN 'OPEN' ELSE 'CLOSE' END AS position_type,
                CASE WHEN o.option = 0 THEN 1 ELSE 2 END AS selected_team,
                (o.amount)::DOUBLE PRECISION AS amount,
                ROUND(o.odds * 10000)::INT AS multiplier_bps,
                m.odds_home_bps AS odds_home_bps,
                m.odds_away_bps AS odds_away_bps,
                m.home_name AS home_name,
                m.away_name AS away_name,
                m.state AS state,
                m.result AS result,
                m.start_time AS start_time,
                m.close_time AS close_time,
                (o.amount * o.odds)::TEXT AS payout_expected,
                CASE o.status WHEN 'placed' THEN 1 WHEN 'cancelled' THEN 4 WHEN 'settled' THEN 2 WHEN 'liquidated' THEN 5 ELSE 1 END AS status,
                FALSE AS is_claimed,
                COALESCE(o.close_pnl, 0)::DOUBLE PRECISION AS pnl,
                0::DOUBLE PRECISION AS fee_paid,
                o.close_price::DOUBLE PRECISION AS close_price,
                o.close_pnl::DOUBLE PRECISION AS close_pnl,
                o.created_at AS timestamp,
                o.created_at AS created_at,
                o.updated_at AS updated_at,
                o.closed_at AS closed_at,
                o.signature AS signature,
                NULL::BIGINT AS block_slot,
                'pending'::TEXT AS confirmation_status
            FROM orders o
            JOIN users u ON u.id = o.user_id
            JOIN markets m ON m.id = o.market_id
            WHERE LOWER(u.address) = LOWER($1)"#
        );
        let mut didx = 2;
        if let Some(st) = &status {
            match st.as_str() {
                "current" | "open" => { data_sql.push_str(&format!(" AND o.status = ${}::order_status", didx)); didx += 1; }
                "history" | "closed" => { data_sql.push_str(&format!(" AND o.status <> ${}::order_status", didx)); didx += 1; }
                _ => {}
            }
        }
        if let Some(fid) = &fixture_id {
            if fid.chars().all(|c| c.is_ascii_digit()) { data_sql.push_str(&format!(" AND m.market_id = ${}", didx)); didx += 1; } else { data_sql.push_str(&format!(" AND m.market_address = ${}", didx)); didx += 1; }
        }
        data_sql.push_str(" ORDER BY o.created_at DESC LIMIT $"); data_sql.push_str(&(didx.to_string())); data_sql.push_str(" OFFSET $"); data_sql.push_str(&(didx + 1).to_string());

        let mut qd = sqlx::query(&data_sql).bind(address);
        if let Some(st) = &status { match st.as_str() { "current" | "open" => { qd = qd.bind("placed"); }, "history" | "closed" => { qd = qd.bind("placed"); }, _ => {} } }
        if let Some(fid) = &fixture_id { if fid.chars().all(|c| c.is_ascii_digit()) { qd = qd.bind(fid.parse::<i64>().unwrap_or(0)); } else { qd = qd.bind(fid.to_string()); } }
        qd = qd.bind(limit).bind(offset);
        let rows = qd.fetch_all(&self.db_pool).await.map_err(translate_sqlx_error)?;

        let positions: Vec<FrontendPosition> = rows.into_iter().map(|row| FrontendPosition {
            id: row.try_get("id").unwrap_or(0),
            user_id: row.try_get("user_id").unwrap_or(0),
            market_id: row.try_get("market_id").unwrap_or(0),
            wallet_address: row.try_get("wallet_address").unwrap_or_else(|_| "".into()),
            market_address: row.try_get::<Option<String>, _>("market_address").ok().flatten(),
            bet_address: None,
            nonce: row.try_get("nonce").unwrap_or(0),
            position_type: row.try_get("position_type").unwrap_or_else(|_| "OPEN".into()),
            selected_team: row.try_get("selected_team").unwrap_or(1),
            amount: row.try_get("amount").unwrap_or(0.0),
            multiplier_bps: row.try_get("multiplier_bps").unwrap_or(0),
            odds_home_bps: row.try_get::<Option<i32>, _>("odds_home_bps").ok().flatten(),
            odds_away_bps: row.try_get::<Option<i32>, _>("odds_away_bps").ok().flatten(),
            home_name: row.try_get::<Option<String>, _>("home_name").ok().flatten(),
            away_name: row.try_get::<Option<String>, _>("away_name").ok().flatten(),
            state: row.try_get::<Option<i32>, _>("state").ok().flatten(),
            result: row.try_get::<Option<i32>, _>("result").ok().flatten(),
            start_time: row.try_get::<Option<chrono::DateTime<chrono::Utc>>, _>("start_time").ok().flatten(),
            close_time: row.try_get::<Option<chrono::DateTime<chrono::Utc>>, _>("close_time").ok().flatten(),
            payout_expected: row.try_get::<Option<String>, _>("payout_expected").ok().flatten(),
            status: row.try_get("status").unwrap_or(1),
            is_claimed: false,
            pnl: row.try_get("pnl").unwrap_or(0.0),
            fee_paid: row.try_get("fee_paid").unwrap_or(0.0),
            close_price: row.try_get::<Option<f64>, _>("close_price").ok().flatten(),
            close_pnl: row.try_get::<Option<f64>, _>("close_pnl").ok().flatten(),
            timestamp: row.try_get("timestamp").unwrap(),
            created_at: row.try_get("created_at").unwrap(),
            updated_at: row.try_get("updated_at").unwrap(),
            closed_at: row.try_get::<Option<chrono::DateTime<chrono::Utc>>, _>("closed_at").ok().flatten(),
            transaction_signature: row.try_get::<Option<String>, _>("signature").ok().flatten(),
            block_slot: None,
            confirmation_status: "pending".into(),
        }).collect();

        Ok((positions, total))
    }

    pub async fn delete_by_id(&self, id: i64) -> Result<(), DataAccessError> {
        if id <= 0 { return Err(DataAccessError::InvalidArgument("id".into())); }
        let mut tx = self.db_pool.begin().await.map_err(translate_sqlx_error)?;
        // Delete audits then order atomically
        sqlx::query("DELETE FROM order_audits WHERE order_id = (SELECT order_id FROM orders WHERE id = $1)")
            .bind(id)
            .execute(&mut *tx)
            .await
            .map_err(translate_sqlx_error)?;
        let rows_affected = sqlx::query("DELETE FROM orders WHERE id = $1")
            .bind(id)
            .execute(&mut *tx)
            .await
            .map_err(translate_sqlx_error)?
            .rows_affected();
        if rows_affected == 0 { return Err(DataAccessError::Database("order not found".into())); }
        tx.commit().await.map_err(translate_sqlx_error)?;
        Ok(())
    }
}

#[derive(Debug, Clone)]
pub struct CreateOrderRequest {
    pub order_id: i64,
    pub user_id: i64,
    pub market_id: i64,
    pub fixture_id: Option<i64>,  // 业务市场ID，用于链上合约
    pub amount: f64,
    pub odds: f64,
    pub option: i16,
    pub signature: String,
    pub leverage: Option<i16>,    // 杠杆倍数 (1-10)
    pub margin: Option<f64>,      // 保证金（用户实际投入）
    pub take_profit_odds: Option<f64>,  // 止盈目标赔率
    pub stop_loss_odds: Option<f64>,    // 止损目标赔率
}

#[derive(Debug, serde::Serialize, serde::Deserialize)]
pub struct UserStats {
    pub placed: i64,
    pub cancelled: i64,
    pub settled: i64,
    pub amount_placed: String,
    pub amount_settled: String,
}

/// 结算结果
#[derive(Debug, serde::Serialize, serde::Deserialize)]
pub struct SettlementResult {
    pub order_id: i64,
    pub is_win: bool,
    pub close_price: f64,
    pub close_pnl: f64,
}

impl OrderRepository {
    /// 结算单个订单（赔率差模型）
    pub async fn settle_order(
        &self,
        id: i64,
        winning_option: i16,
        close_odds: f64,
        audit_detail: serde_json::Value
    ) -> Result<(Order, SettlementResult), DataAccessError> {
        if id <= 0 { return Err(DataAccessError::InvalidArgument("id".into())); }
        
        let mut tx = self.db_pool.begin().await.map_err(translate_sqlx_error)?;
        
        // 1. 获取订单信息
        let order_row = sqlx::query(r#"
            SELECT id, order_id, amount::DOUBLE PRECISION as amount, 
                   odds::DOUBLE PRECISION as odds, option, user_id
            FROM orders WHERE id = $1 AND status = 'placed'
        "#)
        .bind(id)
        .fetch_optional(&mut *tx)
        .await
        .map_err(translate_sqlx_error)?
        .ok_or(DataAccessError::ConcurrencyConflict("order not found or not in placed status".into()))?;
        
        let amount: f64 = order_row.try_get("amount").unwrap_or(0.0);
        let odds: f64 = order_row.try_get("odds").unwrap_or(1.0);
        let option: i16 = order_row.try_get("option").unwrap_or(0);
        let user_id: i64 = order_row.try_get("user_id").unwrap_or(0);
        let order_id: i64 = order_row.try_get("order_id").unwrap_or(0);
        
        // 2. 计算盈亏（赔率差模型）
        let is_draw = winning_option == 2;
        let is_win = option == winning_option;
        
        let (close_price, close_pnl) = if is_draw {
            (amount, 0.0)  // 平局: 退还本金
        } else if is_win {
            // 赔率差模型: 收益 = 本金 × (结算赔率 - 买入赔率)
            let odds_diff = close_odds - odds;
            let pnl = amount * odds_diff;
            (amount + pnl, pnl)  // 返还本金 + 盈亏
        } else {
            (0.0, -amount)  // 失败: 损失全部本金
        };
        
        // 3. 更新订单状态
        let order = sqlx::query_as::<_, Order>(r#"
            UPDATE orders
            SET status = 'settled',
                version = version + 1,
                close_price = $2,
                close_pnl = $3,
                closed_at = NOW()
            WHERE id = $1
            RETURNING id, order_id, user_id, market_id, fixture_id,
                      amount::TEXT as amount, odds::TEXT as odds,
                      option, status, version, created_at, updated_at,
                      signature, onchain_status, order_type, limit_odds::TEXT as limit_odds,
                      close_price::TEXT as close_price, close_pnl::TEXT as close_pnl, closed_at,
                      leverage, margin::TEXT as margin, liquidation_price::TEXT as liquidation_price,
                      liquidated_at, liquidation_reason
        "#)
        .bind(id)
        .bind(close_price)
        .bind(close_pnl)
        .fetch_one(&mut *tx)
        .await
        .map_err(translate_sqlx_error)?;
        
        // 4. 如果胜利或平局，更新用户余额
        if close_price > 0.0 {
            let balance_add = (close_price * 1e18) as u128;
            sqlx::query(r#"
                UPDATE users 
                SET kmark_balance = COALESCE(kmark_balance, 0) + $2::NUMERIC,
                    updated_at = NOW()
                WHERE id = $1
            "#)
            .bind(user_id)
            .bind(balance_add.to_string())
            .execute(&mut *tx)
            .await
            .map_err(translate_sqlx_error)?;
        }
        
        // 5. 更新累计盈亏
        let _ = sqlx::query(r#"
            UPDATE users SET total_pnl = COALESCE(total_pnl, 0) + $2
            WHERE id = $1
        "#)
        .bind(user_id)
        .bind(close_pnl)
        .execute(&mut *tx)
        .await;
        
        // 6. 写入审计日志
        sqlx::query(r#"
            INSERT INTO order_audits (order_id, action, detail) 
            VALUES ($1, 'settled', $2::jsonb)
        "#)
        .bind(order_id)
        .bind(audit_detail)
        .execute(&mut *tx)
        .await
        .map_err(translate_sqlx_error)?;
        
        tx.commit().await.map_err(translate_sqlx_error)?;
        
        Ok((order, SettlementResult {
            order_id,
            is_win,
            close_price,
            close_pnl,
        }))
    }
    
    /// 批量结算市场下所有订单（赔率差模型）
    pub async fn settle_orders_by_market(
        &self,
        market_id: i64,
        winning_option: i16
    ) -> Result<Vec<SettlementResult>, DataAccessError> {
        // 获取市场赔率（用于赔率差计算）
        let market_row = sqlx::query(
            r#"SELECT live_odds_home_bps, live_odds_away_bps, odds_home_bps, odds_away_bps FROM markets WHERE id = $1"#
        )
        .bind(market_id)
        .fetch_optional(&self.db_pool)
        .await
        .map_err(translate_sqlx_error)?;
        
        let (home_odds, away_odds) = if let Some(row) = market_row {
            let live_home: i32 = row.try_get("live_odds_home_bps").unwrap_or(0);
            let live_away: i32 = row.try_get("live_odds_away_bps").unwrap_or(0);
            let init_home: i32 = row.try_get("odds_home_bps").unwrap_or(20000);
            let init_away: i32 = row.try_get("odds_away_bps").unwrap_or(20000);
            (
                if live_home > 0 { live_home as f64 / 10000.0 } else { init_home as f64 / 10000.0 },
                if live_away > 0 { live_away as f64 / 10000.0 } else { init_away as f64 / 10000.0 },
            )
        } else {
            (2.0, 2.0) // 默认赔率
        };
        
        // 获取所有待结算订单
        let order_rows = sqlx::query(r#"
            SELECT id, option FROM orders WHERE market_id = $1 AND status = 'placed'
        "#)
        .bind(market_id)
        .fetch_all(&self.db_pool)
        .await
        .map_err(translate_sqlx_error)?;
        
        let mut results = Vec::new();
        
        for row in order_rows {
            let order_id: i64 = row.try_get("id").unwrap_or(0);
            let option: i16 = row.try_get("option").unwrap_or(0);
            // 根据option选择对应赔率
            let close_odds = if option == 1 { home_odds } else { away_odds };
            
            match self.settle_order(
                order_id,
                winning_option,
                close_odds,
                serde_json::json!({"market_id": market_id, "winning_option": winning_option})
            ).await {
                Ok((_, result)) => results.push(result),
                Err(e) => {
                    tracing::error!("Failed to settle order {}: {}", order_id, e);
                }
            }
        }
        
        Ok(results)
    }
}
