-- Add social media fields to users table
ALTER TABLE users 
ADD COLUMN IF NOT EXISTS twitter_username VARCHAR(64),
ADD COLUMN IF NOT EXISTS social_connections JSONB DEFAULT '{}';