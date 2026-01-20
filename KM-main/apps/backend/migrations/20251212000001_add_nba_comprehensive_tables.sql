-- Migration to add comprehensive NBA data tables

-- 1. nba_teams table (Enhanced)
CREATE TABLE IF NOT EXISTS nba_teams (
    team_id BIGINT PRIMARY KEY,
    full_name VARCHAR(100) NOT NULL,
    abbreviation VARCHAR(10) NOT NULL,
    city VARCHAR(100),
    founded_year INTEGER,
    logo_url VARCHAR(255),
    conference VARCHAR(50),
    division VARCHAR(50),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. nba_players table (Enhanced)
CREATE TABLE IF NOT EXISTS nba_players (
    player_id BIGINT PRIMARY KEY,
    team_id BIGINT REFERENCES nba_teams(team_id),
    full_name VARCHAR(100) NOT NULL,
    position VARCHAR(50),
    jersey_number VARCHAR(10),
    age INTEGER,
    height VARCHAR(20),
    weight VARCHAR(20),
    photo_url VARCHAR(255),
    active BOOLEAN DEFAULT TRUE,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 3. fixtures table (For Schedule and Results)
CREATE TABLE IF NOT EXISTS fixtures (
    external_id VARCHAR(50) PRIMARY KEY, -- e.g. "0022400001"
    sport VARCHAR(20) NOT NULL, -- "nba"
    league_name VARCHAR(50) NOT NULL, -- "NBA"
    season VARCHAR(20), -- "2024-25"
    home_team_id BIGINT REFERENCES nba_teams(team_id),
    away_team_id BIGINT REFERENCES nba_teams(team_id),
    start_time TIMESTAMP WITH TIME ZONE NOT NULL,
    status VARCHAR(20) DEFAULT 'Scheduled', -- Scheduled, Live, Finished
    home_score INTEGER,
    away_score INTEGER,
    venue VARCHAR(100),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_nba_players_team_id ON nba_players(team_id);
CREATE INDEX IF NOT EXISTS idx_fixtures_start_time ON fixtures(start_time);
CREATE INDEX IF NOT EXISTS idx_fixtures_status ON fixtures(status);
CREATE INDEX IF NOT EXISTS idx_fixtures_teams ON fixtures(home_team_id, away_team_id);
