-- Create match_events table to store sparse events like goals, cards, and period changes
CREATE TABLE IF NOT EXISTS public.match_events (
    id BIGSERIAL PRIMARY KEY,
    match_id TEXT NOT NULL,
    ts TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    period INT,
    clock_seconds INT,
    event_type VARCHAR(50) NOT NULL, -- 'GOAL', 'PERIOD_START', 'PERIOD_END', 'CARD', 'CORNER'
    home_score INT,
    away_score INT,
    details JSONB, -- Store extra info like player name, card type, etc.
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index for fast retrieval by match_id and time
CREATE INDEX IF NOT EXISTS idx_match_events_match_ts ON public.match_events (match_id, ts DESC);
