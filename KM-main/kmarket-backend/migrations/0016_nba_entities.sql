CREATE TABLE IF NOT EXISTS nba_teams (
    team_id INT PRIMARY KEY,
    full_name VARCHAR(128) NOT NULL,
    abbreviation VARCHAR(8) NOT NULL UNIQUE,
    city VARCHAR(64),
    conference VARCHAR(32),
    division VARCHAR(32),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS nba_players (
    player_id INT PRIMARY KEY,
    full_name VARCHAR(128) NOT NULL,
    first_name VARCHAR(64),
    last_name VARCHAR(64),
    team_id INT REFERENCES nba_teams(team_id) ON DELETE SET NULL,
    position VARCHAR(32),
    birthdate DATE,
    height VARCHAR(16),
    weight VARCHAR(16),
    active BOOLEAN DEFAULT TRUE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);