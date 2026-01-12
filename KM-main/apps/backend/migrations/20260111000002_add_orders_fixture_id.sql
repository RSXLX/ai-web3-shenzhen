-- 添加 fixture_id 列到 orders 表
-- 用于存储业务ID（链上结算使用）
-- market_id 继续作为外键引用 markets.id

ALTER TABLE orders ADD COLUMN IF NOT EXISTS fixture_id BIGINT;

COMMENT ON COLUMN orders.fixture_id IS '业务市场ID，用于链上合约识别和结算';
