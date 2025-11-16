-- Add ledger-related fields and table

ALTER TABLE orders ADD COLUMN IF NOT EXISTS transaction_signature TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS payout_signature TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS block_slot BIGINT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS confirmation_status TEXT DEFAULT 'pending';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS is_claimed BOOLEAN DEFAULT FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS ux_orders_tx_sig ON orders (transaction_signature) WHERE transaction_signature IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ux_orders_payout_sig ON orders (payout_signature) WHERE payout_signature IS NOT NULL;

-- Wallet ledger table to persist chain receipts
CREATE TABLE IF NOT EXISTS wallet_ledger (
    id               BIGSERIAL PRIMARY KEY,
    wallet_address   VARCHAR(64) NOT NULL,
    signature        TEXT UNIQUE NOT NULL,
    direction        VARCHAR(16) NOT NULL,
    delta_lamports   BIGINT NOT NULL,
    delta_sol        NUMERIC(18,8) NOT NULL,
    reason           VARCHAR(64),
    fixture_id       VARCHAR(64),
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    extra            JSONB
);

CREATE INDEX IF NOT EXISTS idx_wallet_ledger_wallet ON wallet_ledger (wallet_address);
CREATE INDEX IF NOT EXISTS idx_wallet_ledger_created ON wallet_ledger (created_at);

-- Recreate positions view to map signature/slot/confirmation from orders
CREATE OR REPLACE VIEW positions_v AS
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
    FALSE AS is_claimed,
    COALESCE(o.close_pnl, 0)::NUMERIC AS pnl,
    0::NUMERIC AS fee_paid,
    o.close_price,
    o.close_pnl AS close_pnl,
    o.created_at AS timestamp,
    o.created_at AS created_at,
    o.updated_at AS updated_at,
    o.closed_at AS closed_at,
    o.transaction_signature AS transaction_signature,
    o.block_slot AS block_slot,
    COALESCE(o.confirmation_status, 'pending') AS confirmation_status
FROM orders o
JOIN users u ON u.id = o.user_id
JOIN markets m ON m.id = o.market_id;
