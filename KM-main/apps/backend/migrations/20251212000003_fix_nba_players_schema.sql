-- Fix nba_players schema (Add missing columns if table exists)

DO $$
BEGIN
    -- Add jersey_number if not exists
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'nba_players' AND column_name = 'jersey_number') THEN
        ALTER TABLE nba_players ADD COLUMN jersey_number VARCHAR(10);
    END IF;

    -- Add age if not exists
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'nba_players' AND column_name = 'age') THEN
        ALTER TABLE nba_players ADD COLUMN age INTEGER;
    END IF;

    -- Add height if not exists
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'nba_players' AND column_name = 'height') THEN
        ALTER TABLE nba_players ADD COLUMN height VARCHAR(20);
    END IF;

    -- Add weight if not exists
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'nba_players' AND column_name = 'weight') THEN
        ALTER TABLE nba_players ADD COLUMN weight VARCHAR(20);
    END IF;

    -- Add photo_url if not exists
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'nba_players' AND column_name = 'photo_url') THEN
        ALTER TABLE nba_players ADD COLUMN photo_url VARCHAR(255);
    END IF;

    -- Add active if not exists
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'nba_players' AND column_name = 'active') THEN
        ALTER TABLE nba_players ADD COLUMN active BOOLEAN DEFAULT TRUE;
    END IF;

    -- Add updated_at if not exists
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'nba_players' AND column_name = 'updated_at') THEN
        ALTER TABLE nba_players ADD COLUMN updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;
    END IF;
END $$;
