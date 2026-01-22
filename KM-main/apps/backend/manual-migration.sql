-- 手动执行此脚本以添加赔率校验字段
-- 在 psql 或数据库管理工具中执行

-- 检查字段是否已存在，如果不存在则添加
DO $$ 
BEGIN
    -- Add order_type column
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name='orders' AND column_name='order_type') THEN
        ALTER TABLE orders ADD COLUMN order_type VARCHAR(20) DEFAULT 'market';
    END IF;

    -- Add submitted_odds column
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name='orders' AND column_name='submitted_odds') THEN
        ALTER TABLE orders ADD COLUMN submitted_odds NUMERIC(10,4);
    END IF;

    -- Add validated_odds column
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name='orders' AND column_name='validated_odds') THEN
        ALTER TABLE orders ADD COLUMN validated_odds NUMERIC(10,4);
    END IF;

    -- Add odds_tick_id column
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name='orders' AND column_name='odds_tick_id') THEN
        ALTER TABLE orders ADD COLUMN odds_tick_id BIGINT;
    END IF;

    -- Add odds_tick_ts column
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name='orders' AND column_name='odds_tick_ts') THEN
        ALTER TABLE orders ADD COLUMN odds_tick_ts TIMESTAMPTZ;
    END IF;

    -- Add limit_odds column
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name='orders' AND column_name='limit_odds') THEN
        ALTER TABLE orders ADD COLUMN limit_odds NUMERIC(10,4);
    END IF;

    -- Add limit_expires_at column
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name='orders' AND column_name='limit_expires_at') THEN
        ALTER TABLE orders ADD COLUMN limit_expires_at TIMESTAMPTZ;
    END IF;

    -- Add filled_at column
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name='orders' AND column_name='filled_at') THEN
        ALTER TABLE orders ADD COLUMN filled_at TIMESTAMPTZ;
    END IF;

    -- Add take_profit_odds column (TP/SL feature)
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name='orders' AND column_name='take_profit_odds') THEN
        ALTER TABLE orders ADD COLUMN take_profit_odds DECIMAL(10, 2) DEFAULT NULL;
    END IF;

    -- Add stop_loss_odds column (TP/SL feature)
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name='orders' AND column_name='stop_loss_odds') THEN
        ALTER TABLE orders ADD COLUMN stop_loss_odds DECIMAL(10, 2) DEFAULT NULL;
    END IF;

    -- Add tp_sl_status column (TP/SL feature)
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name='orders' AND column_name='tp_sl_status') THEN
        ALTER TABLE orders ADD COLUMN tp_sl_status VARCHAR(20) DEFAULT 'none';
    END IF;

    -- Add close_price column (auto-close feature)
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name='orders' AND column_name='close_price') THEN
        ALTER TABLE orders ADD COLUMN close_price DECIMAL(20, 8) DEFAULT NULL;
    END IF;

    -- Add close_pnl column (auto-close feature)
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name='orders' AND column_name='close_pnl') THEN
        ALTER TABLE orders ADD COLUMN close_pnl DECIMAL(20, 8) DEFAULT NULL;
    END IF;

    -- Add closed_at column (auto-close feature)
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name='orders' AND column_name='closed_at') THEN
        ALTER TABLE orders ADD COLUMN closed_at TIMESTAMPTZ DEFAULT NULL;
    END IF;
END $$;

-- Create indexes if they don't exist




-- Add comments
COMMENT ON COLUMN orders.order_type IS '订单类型: market=市价单(立即成交), limit=限价单(等待目标赔率)';
COMMENT ON COLUMN orders.submitted_odds IS '用户提交的原始赔率';
COMMENT ON COLUMN orders.validated_odds IS '服务端校验后使用的赔率';
COMMENT ON COLUMN orders.odds_tick_id IS '关联的赔率数据记录ID(来自odds_ticks表)';
COMMENT ON COLUMN orders.limit_odds IS '限价单的目标成交赔率';
COMMENT ON COLUMN orders.take_profit_odds IS '止盈目标赔率';
COMMENT ON COLUMN orders.stop_loss_odds IS '止损目标赔率';
COMMENT ON COLUMN orders.tp_sl_status IS '止盈止损状态: none, triggered';
COMMENT ON COLUMN orders.close_price IS '平仓价格';
COMMENT ON COLUMN orders.close_pnl IS '平仓盈亏';
COMMENT ON COLUMN orders.closed_at IS '平仓时间';

SELECT 'Migration completed successfully!' as status;
