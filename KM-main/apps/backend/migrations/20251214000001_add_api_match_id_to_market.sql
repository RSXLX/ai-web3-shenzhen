-- Add api_match_id to market table
ALTER TABLE market
ADD COLUMN IF NOT EXISTS api_match_id VARCHAR(50);

-- Create index for faster lookups by upstream ID
CREATE INDEX IF NOT EXISTS idx_market_api_match_id ON market(api_match_id);
