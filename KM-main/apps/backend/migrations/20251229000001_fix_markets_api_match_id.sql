-- Fix table name typo from previous migration (market -> markets)
ALTER TABLE markets ADD COLUMN IF NOT EXISTS api_match_id VARCHAR(50);
CREATE INDEX IF NOT EXISTS idx_markets_api_match_id ON markets(api_match_id);
