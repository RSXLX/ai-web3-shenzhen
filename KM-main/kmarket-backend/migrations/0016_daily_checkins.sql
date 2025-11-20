-- Daily checkins and rewards tables

-- Create daily_checkins table
CREATE TABLE IF NOT EXISTS daily_checkins (
    id              BIGSERIAL PRIMARY KEY,
    address         VARCHAR(64) NOT NULL, -- User wallet address
    date_utc        DATE NOT NULL,        -- Date of checkin (UTC)
    status          VARCHAR(20) NOT NULL DEFAULT 'checked', -- Checkin status
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    
    -- Ensure one checkin per user per day
    CONSTRAINT daily_checkins_address_date_unique UNIQUE (address, date_utc)
);

-- Create claims table for reward claims
CREATE TABLE IF NOT EXISTS claims (
    id              BIGSERIAL PRIMARY KEY,
    checkin_id      BIGINT REFERENCES daily_checkins(id) ON DELETE SET NULL, -- May be NULL for non-checkin rewards
    address         VARCHAR(64) NOT NULL, -- User wallet address
    amount_wei      VARCHAR(32) NOT NULL, -- Amount in wei (to handle large numbers)
    network         VARCHAR(20) NOT NULL, -- Network identifier (e.g. 'bsc', 'eth')
    status          VARCHAR(20) NOT NULL DEFAULT 'pending', -- Status: pending, succeeded, failed
    tx_hash         VARCHAR(128),         -- Transaction hash when status is succeeded
    error           TEXT,                 -- Error message when status is failed
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Create index for faster queries by address
CREATE INDEX IF NOT EXISTS idx_daily_checkins_address ON daily_checkins(address);
CREATE INDEX IF NOT EXISTS idx_daily_checkins_date ON daily_checkins(date_utc);
CREATE INDEX IF NOT EXISTS idx_claims_address ON claims(address);
CREATE INDEX IF NOT EXISTS idx_claims_status ON claims(status);

-- Trigger to update updated_at timestamps
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'daily_checkins_set_updated_at') THEN
        CREATE TRIGGER daily_checkins_set_updated_at
        BEFORE UPDATE ON daily_checkins
        FOR EACH ROW EXECUTE PROCEDURE set_updated_at();
    END IF;
END$$;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'claims_set_updated_at') THEN
        CREATE TRIGGER claims_set_updated_at
        BEFORE UPDATE ON claims
        FOR EACH ROW EXECUTE PROCEDURE set_updated_at();
    END IF;
END$$;