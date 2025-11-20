-- Add x402 gateway fields to orders and update positions view

ALTER TABLE orders ADD COLUMN IF NOT EXISTS gateway TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_intent_id TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS gateway_tx_id TEXT;

CREATE INDEX IF NOT EXISTS idx_orders_payment_intent ON orders (payment_intent_id);

-- Recreate positions_v to allow column changes
DROP VIEW IF EXISTS positions_v;
CREATE VIEW positions_v AS
SELECT
    o.id AS id,
    o.user_id AS user_id,
    o.market_id AS market_id,
    u.address AS wallet_address,
    m.market_address AS market_address,
    NULL::TEXT AS bet_address,
    o.id AS nonce,
    CASE WHEN o.status = 'placed' THEN 'OPEN' ELSE 'CLOSE' END AS position_type,
    CASE WHEN o.option = 0 THEN 1 ELSE 2 END AS selected_team,
    o.amount::NUMERIC AS amount,
    ROUND(o.odds * 10000)::INT AS multiplier_bps,
    m.odds_home_bps AS odds_home_bps,
    m.odds_away_bps AS odds_away_bps,
    (o.amount * o.odds)::NUMERIC AS payout_expected,
    CASE o.status WHEN 'placed' THEN 1 WHEN 'cancelled' THEN 4 WHEN 'settled' THEN 2 ELSE 1 END AS status,
    COALESCE(o.confirmation_status, 'pending') AS confirmation_status,
    o.transaction_signature AS transaction_signature,
    o.block_slot AS block_slot,
    o.gateway AS gateway,
    o.payment_intent_id AS payment_intent_id,
    o.gateway_tx_id AS gateway_tx_id,
    o.is_claimed AS is_claimed,
    COALESCE(o.close_pnl, 0)::NUMERIC AS pnl,
    0::NUMERIC AS fee_paid,
    o.close_price,
    o.close_pnl AS close_pnl,
    o.created_at AS timestamp,
    o.created_at AS created_at,
    o.updated_at AS updated_at,
    o.closed_at AS closed_at
FROM orders o
JOIN users u ON u.id = o.user_id
JOIN markets m ON m.id = o.market_id;
