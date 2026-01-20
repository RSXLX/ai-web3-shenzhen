-- Fix nba_teams schema (Add missing columns if table exists)

DO $$
BEGIN
    -- Add founded_year if not exists
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'nba_teams' AND column_name = 'founded_year') THEN
        ALTER TABLE nba_teams ADD COLUMN founded_year INTEGER;
    END IF;

    -- Add logo_url if not exists
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'nba_teams' AND column_name = 'logo_url') THEN
        ALTER TABLE nba_teams ADD COLUMN logo_url VARCHAR(255);
    END IF;

    -- Add conference if not exists
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'nba_teams' AND column_name = 'conference') THEN
        ALTER TABLE nba_teams ADD COLUMN conference VARCHAR(50);
    END IF;

    -- Add division if not exists
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'nba_teams' AND column_name = 'division') THEN
        ALTER TABLE nba_teams ADD COLUMN division VARCHAR(50);
    END IF;
    
    -- Add updated_at if not exists
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'nba_teams' AND column_name = 'updated_at') THEN
        ALTER TABLE nba_teams ADD COLUMN updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;
    END IF;
END $$;
