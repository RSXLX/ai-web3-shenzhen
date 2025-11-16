DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'order_status') THEN
        IF NOT EXISTS (
            SELECT 1 FROM pg_enum e JOIN pg_type t ON e.enumtypid = t.oid
            WHERE t.typname = 'order_status' AND e.enumlabel = 'liquidated'
        ) THEN
            ALTER TYPE order_status ADD VALUE 'liquidated';
        END IF;
    END IF;
END$$;

ALTER TABLE orders ADD COLUMN IF NOT EXISTS liquidated_at TIMESTAMPTZ;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS liquidation_price NUMERIC(18,8);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS liquidation_reason TEXT;

CREATE INDEX IF NOT EXISTS idx_orders_liquidated_at ON orders(liquidated_at);