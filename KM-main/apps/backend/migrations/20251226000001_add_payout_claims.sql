-- 创建 payout_claims 表用于异步处理订单奖励领取
-- 解决 claim_order 同步等待链上确认导致 HTTP 超时的问题

CREATE TABLE IF NOT EXISTS payout_claims (
    id BIGSERIAL PRIMARY KEY,
    order_id BIGINT NOT NULL REFERENCES orders(id),
    user_address TEXT NOT NULL,
    amount_wei TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    tx_hash TEXT,
    error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT unique_order_claim UNIQUE(order_id)
);

-- 为高效查询 pending 任务创建索引
CREATE INDEX IF NOT EXISTS idx_payout_claims_status 
ON payout_claims(status) 
WHERE status IN ('pending', 'processing');

-- 为查询特定订单的 claim 状态创建索引
CREATE INDEX IF NOT EXISTS idx_payout_claims_order_id 
ON payout_claims(order_id);

-- 添加列注释
COMMENT ON TABLE payout_claims IS '订单奖励领取请求表，用于异步处理链上 mint 操作';
COMMENT ON COLUMN payout_claims.status IS 'pending=等待处理, processing=处理中, succeeded=成功, failed=失败';
COMMENT ON COLUMN payout_claims.amount_wei IS '奖励金额（wei 单位，string 格式避免精度丢失）';
