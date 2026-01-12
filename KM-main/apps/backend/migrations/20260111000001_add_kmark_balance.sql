-- 本地测试余额系统迁移脚本
-- 添加 kmark_balance 字段用于本地测试

-- 1. 添加余额字段（默认 100,000 KMARK，使用 Wei 单位 18位精度）
ALTER TABLE users ADD COLUMN IF NOT EXISTS kmark_balance NUMERIC(30, 0) DEFAULT 100000000000000000000000;

-- 2. 为现有用户设置默认余额
UPDATE users SET kmark_balance = 100000000000000000000000 WHERE kmark_balance IS NULL;

-- 3. 添加注释
COMMENT ON COLUMN users.kmark_balance IS '用户本地KMARK测试余额（Wei单位，18位精度）。100000000000000000000000 = 100,000 KMARK';

-- 4. 创建索引（可选，用于按余额查询）
-- CREATE INDEX IF NOT EXISTS idx_users_kmark_balance ON users (kmark_balance);

SELECT 'kmark_balance migration completed!' as status;
