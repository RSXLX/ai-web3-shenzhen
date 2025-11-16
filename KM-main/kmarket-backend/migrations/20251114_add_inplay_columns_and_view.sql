BEGIN;

-- Columns for live odds and in-play simulation data
ALTER TABLE markets ADD COLUMN IF NOT EXISTS live_odds_home_bps INT;
ALTER TABLE markets ADD COLUMN IF NOT EXISTS live_odds_away_bps INT;
ALTER TABLE markets ADD COLUMN IF NOT EXISTS live_odds_updated_at TIMESTAMPTZ;
ALTER TABLE markets ADD COLUMN IF NOT EXISTS home_score INT DEFAULT 0;
ALTER TABLE markets ADD COLUMN IF NOT EXISTS away_score INT DEFAULT 0;
ALTER TABLE markets ADD COLUMN IF NOT EXISTS sim_started_at TIMESTAMPTZ;
ALTER TABLE markets ADD COLUMN IF NOT EXISTS sim_ends_at TIMESTAMPTZ;

-- Fixtures view consumed by frontend cards and lists
DROP VIEW IF EXISTS sports_fixtures_v;
CREATE VIEW sports_fixtures_v AS
SELECT
    m.market_id,
    COALESCE(m.title, 'Fixture') AS title,
    CASE
        WHEN m.title ILIKE '%NBA%' THEN 'NBA'
        WHEN m.title ILIKE '%NFL%' THEN 'NFL'
        WHEN m.title ILIKE '%Premier%' OR m.title ILIKE '%EPL%' THEN 'Premier League'
        WHEN m.title ILIKE '%MLB%' THEN 'MLB'
        WHEN m.title ILIKE '%UCL%' OR m.title ILIKE '%UEFA%' THEN 'UCL'
        WHEN m.title ILIKE '%Tennis%' THEN 'Tennis'
        ELSE 'Sports'
    END AS sport,
    CASE
        WHEN m.title ILIKE '%EPL%' OR m.title ILIKE '%Premier%' THEN 'EPL'
        WHEN m.title ILIKE '%UEFA%' OR m.title ILIKE '%UCL%' THEN 'UEFA Champions League'
        ELSE NULL
    END AS league,
    COALESCE(m.home_name, 'Home') AS home_team,
    COALESCE(m.away_name, 'Away') AS away_team,
    COALESCE(m.start_time, NOW()) AS kickoff_time,
    CASE
        WHEN m.status = 'active' AND NOW() BETWEEN COALESCE(m.start_time, NOW() - INTERVAL '1 hour') AND COALESCE(m.end_time, NOW() + INTERVAL '1 hour') THEN 'live'
        WHEN m.status = 'active' AND (m.start_time IS NULL OR NOW() < m.start_time) THEN 'pre'
        WHEN m.status = 'pending' THEN 'pre'
        WHEN m.status IN ('settled','cancelled','closed') OR m.resolved_at IS NOT NULL THEN 'final'
        ELSE 'pre'
    END AS status,
    jsonb_build_object(
        'home', COALESCE(m.odds_home_bps, 0) / 10000.0,
        'away', COALESCE(m.odds_away_bps, 0) / 10000.0
    ) AS pre_odds,
    jsonb_build_object(
        'home', COALESCE(m.live_odds_home_bps, m.odds_home_bps, 0) / 10000.0,
        'away', COALESCE(m.live_odds_away_bps, m.odds_away_bps, 0) / 10000.0
    ) AS live_odds,
    COALESCE(m.home_score, 0) AS home_score,
    COALESCE(m.away_score, 0) AS away_score,
    m.sim_started_at AS sim_started_at,
    m.sim_ends_at AS sim_ends_at
FROM markets m
WHERE m.status IN ('active','pending','settled','cancelled','closed');

COMMIT;
