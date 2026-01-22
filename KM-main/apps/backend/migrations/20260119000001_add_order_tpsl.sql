-- Add Take Profit and Stop Loss columns to orders table
ALTER TABLE orders ADD COLUMN take_profit_odds DECIMAL(10, 2) DEFAULT NULL;
ALTER TABLE orders ADD COLUMN stop_loss_odds DECIMAL(10, 2) DEFAULT NULL;
ALTER TABLE orders ADD COLUMN tp_sl_status VARCHAR(20) DEFAULT 'none'; -- 'none', 'tp_triggered', 'sl_triggered'
