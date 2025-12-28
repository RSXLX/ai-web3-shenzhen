-- ========================================
-- odds_ticks 表约束修复脚本
-- 目的: 移除所有约束并调整数据类型
-- ========================================

-- 1. 移除所有CHECK约束
DO $$
DECLARE
    constraint_name text;
BEGIN
    FOR constraint_name IN 
        SELECT conname 
        FROM pg_constraint 
        WHERE conrelid = 'public.odds_ticks'::regclass 
          AND contype = 'c'
    LOOP
        EXECUTE format('ALTER TABLE public.odds_ticks DROP CONSTRAINT IF EXISTS %I', constraint_name);
        RAISE NOTICE 'Dropped constraint: %', constraint_name;
    END LOOP;
END $$;

-- 2. 移除NOT NULL约束
ALTER TABLE public.odds_ticks 
ALTER COLUMN home_odds DROP NOT NULL,
ALTER COLUMN away_odds DROP NOT NULL;

-- 3. 修改数据类型以容纳更大范围的值
-- 将 NUMERIC(6,2) 改为 NUMERIC(10,2) 以支持更大的赔率值
ALTER TABLE public.odds_ticks 
ALTER COLUMN home_odds TYPE NUMERIC(10,2),
ALTER COLUMN away_odds TYPE NUMERIC(10,2),
ALTER COLUMN draw_odds TYPE NUMERIC(10,2),
ALTER COLUMN liquidation TYPE NUMERIC(10,2);

-- 扩展字段也同样处理
ALTER TABLE public.odds_ticks 
ALTER COLUMN spread_home_odds TYPE NUMERIC(10,2),
ALTER COLUMN away_odds TYPE NUMERIC(10,2),
ALTER COLUMN total_over_odds TYPE NUMERIC(10,2),
ALTER COLUMN total_under_odds TYPE NUMERIC(10,2);

-- 4. 移除旧的唯一约束 (如果存在)
ALTER TABLE public.odds_ticks 
DROP CONSTRAINT IF EXISTS odds_ticks_match_id_ts_key;

-- 5. 验证当前表结构
SELECT 
    column_name,
    data_type,
    character_maximum_length,
    is_nullable,
    column_default
FROM information_schema.columns
WHERE table_schema = 'public' 
  AND table_name = 'odds_ticks'
ORDER BY ordinal_position;

-- 完成
SELECT '✅ 约束移除和数据类型修改完成' as status;
