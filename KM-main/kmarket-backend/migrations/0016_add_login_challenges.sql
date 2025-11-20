-- SIWE login challenges (one-time, short-lived)
CREATE TABLE IF NOT EXISTS login_challenges (
    id           BIGSERIAL PRIMARY KEY,
    address      VARCHAR(64) NOT NULL,
    chain_id     BIGINT NOT NULL,
    nonce        VARCHAR(64) NOT NULL,
    message      TEXT NOT NULL,
    issued_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at   TIMESTAMPTZ NOT NULL,
    consumed_at  TIMESTAMPTZ,
    CONSTRAINT uq_login_challenges_nonce UNIQUE (nonce)
);

CREATE INDEX IF NOT EXISTS idx_login_challenges_address ON login_challenges(address);
CREATE INDEX IF NOT EXISTS idx_login_challenges_expires ON login_challenges(expires_at);