-- Add odds validation and order type support to orders table
-- Created: 2025-12-25

-- 1. Add order type and odds validation columns
ALTER TABLE orders 
ADD COLUMN IF NOT EXISTS order_type VARCHAR(20) DEFAULT 'market',      -- 'market' | 'limit'
ADD COLUMN IF NOT EXISTS submitted_odds NUMERIC(10,4),                  -- 用户提交的赔率
ADD COLUMN IF NOT EXISTS validated_odds NUMERIC(10,4),                  -- 服务端验证后的赔率
ADD COLUMN IF NOT EXISTS odds_tick_id BIGINT,                           -- 关联的 odds_ticks 记录 ID
ADD COLUMN IF NOT EXISTS odds_tick_ts TIMESTAMPTZ,                      -- 关联的赔率时间戳
ADD COLUMN IF NOT EXISTS limit_odds NUMERIC(10,4),                      -- 限价单的目标赔率
ADD COLUMN IF NOT EXISTS limit_expires_at TIMESTAMPTZ,                  -- 限价单过期时间
ADD COLUMN IF NOT EXISTS filled_at TIMESTAMPTZ;                         -- 成交时间

-- 2. Add indexes for performance
CREATE INDEX IF NOT EXISTS idx_orders_order_type ON orders(order_type);
CREATE INDEX IF NOT EXISTS idx_orders_limit_pending ON orders(order_type, status) 
    WHERE order_type = 'limit' AND status = 'pending';
CREATE INDEX IF NOT EXISTS idx_orders_odds_tick_id ON orders(odds_tick_id);

-- 3. Add comment for documentation
COMMENT ON COLUMN orders.order_type IS '订单类型: market=市价单(立即成交), limit=限价单(等待目标赔率)';
COMMENT ON COLUMN orders.submitted_odds IS '用户提交的原始赔率';
COMMENT ON COLUMN orders.validated_odds IS '服务端校验后使用的赔率';
COMMENT ON COLUMN orders.odds_tick_id IS '关联的赔率数据记录ID(来自odds_ticks表)';
COMMENT ON COLUMN orders.limit_odds IS '限价单的目标成交赔率';
