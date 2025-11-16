-- Wallet balances snapshot table and upsert index

CREATE TABLE IF NOT EXISTS wallet_balances (
    id              BIGSERIAL PRIMARY KEY,
    wallet_address  VARCHAR(64) NOT NULL,
    mint            VARCHAR(64) NOT NULL,
    amount_base     TEXT NOT NULL,
    decimals        INT NOT NULL,
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_wallet_balance_addr_mint
    ON wallet_balances (wallet_address, mint);

-- Helpful lookup indexes
CREATE INDEX IF NOT EXISTS idx_wallet_balances_wallet ON wallet_balances (wallet_address);
CREATE INDEX IF NOT EXISTS idx_wallet_balances_updated ON wallet_balances (updated_at);