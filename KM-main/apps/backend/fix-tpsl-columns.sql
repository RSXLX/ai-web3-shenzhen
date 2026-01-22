-- Fix TP/SL columns for orders table
-- Run this script to fix the "column o.take_profit_odds does not exist" error

DO $$ 
BEGIN
    -- Add take_profit_odds column
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name='orders' AND column_name='take_profit_odds') THEN
        ALTER TABLE orders ADD COLUMN take_profit_odds DECIMAL(10, 2) DEFAULT NULL;
        RAISE NOTICE 'Added column: take_profit_odds';
    END IF;

    -- Add stop_loss_odds column
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name='orders' AND column_name='stop_loss_odds') THEN
        ALTER TABLE orders ADD COLUMN stop_loss_odds DECIMAL(10, 2) DEFAULT NULL;
        RAISE NOTICE 'Added column: stop_loss_odds';
    END IF;

    -- Add tp_sl_status column
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name='orders' AND column_name='tp_sl_status') THEN
        ALTER TABLE orders ADD COLUMN tp_sl_status VARCHAR(20) DEFAULT 'none';
        RAISE NOTICE 'Added column: tp_sl_status';
    END IF;

    -- Add close_price column (used by auto-close feature)
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name='orders' AND column_name='close_price') THEN
        ALTER TABLE orders ADD COLUMN close_price DECIMAL(20, 8) DEFAULT NULL;
        RAISE NOTICE 'Added column: close_price';
    END IF;

    -- Add close_pnl column (used by auto-close feature)
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name='orders' AND column_name='close_pnl') THEN
        ALTER TABLE orders ADD COLUMN close_pnl DECIMAL(20, 8) DEFAULT NULL;
        RAISE NOTICE 'Added column: close_pnl';
    END IF;

    -- Add closed_at column (used by auto-close feature)
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name='orders' AND column_name='closed_at') THEN
        ALTER TABLE orders ADD COLUMN closed_at TIMESTAMPTZ DEFAULT NULL;
        RAISE NOTICE 'Added column: closed_at';
    END IF;
END $$;

-- Add comments for documentation
COMMENT ON COLUMN orders.take_profit_odds IS '止盈目标赔率';
COMMENT ON COLUMN orders.stop_loss_odds IS '止损目标赔率';
COMMENT ON COLUMN orders.tp_sl_status IS '止盈止损状态: none, triggered';
COMMENT ON COLUMN orders.close_price IS '平仓价格';
COMMENT ON COLUMN orders.close_pnl IS '平仓盈亏';
COMMENT ON COLUMN orders.closed_at IS '平仓时间';

SELECT 'TP/SL columns migration completed successfully!' as status;
