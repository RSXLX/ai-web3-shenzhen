-- Add signature column for order recovery
ALTER TABLE orders ADD COLUMN IF NOT EXISTS signature TEXT;
