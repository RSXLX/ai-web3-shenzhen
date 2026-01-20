-- Add async order columns to orders table
ALTER TABLE orders 
ADD COLUMN IF NOT EXISTS tx_hash VARCHAR(66),
ADD COLUMN IF NOT EXISTS relayer_address VARCHAR(42),
ADD COLUMN IF NOT EXISTS onchain_status VARCHAR(20) DEFAULT 'PENDING',
ADD COLUMN IF NOT EXISTS error_msg TEXT,
ADD COLUMN IF NOT EXISTS gas_used DECIMAL;

-- Add index for onchain_status to help with recovery scans
CREATE INDEX IF NOT EXISTS idx_orders_onchain_status ON orders(onchain_status);
