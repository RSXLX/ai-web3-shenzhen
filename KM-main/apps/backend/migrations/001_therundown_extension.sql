-- TheRundown API 数据库扩展 Migration
-- 为 odds_ticks 表添加 TheRundown 专用字段

-- 1. 添加博彩公司字段
ALTER TABLE public.odds_ticks 
ADD COLUMN IF NOT EXISTS affiliate_id INT,
ADD COLUMN IF NOT EXISTS affiliate_name TEXT;

-- 2. 添加美式赔率字段 (原始数据)
ALTER TABLE public.odds_ticks 
ADD COLUMN IF NOT EXISTS american_home INT,
ADD COLUMN IF NOT EXISTS american_away INT;

-- 3. 添加盘口状态
ALTER TABLE public.odds_ticks 
ADD COLUMN IF NOT EXISTS line_status TEXT DEFAULT 'active';

-- 4. 添加让分盘和大小盘
ALTER TABLE public.odds_ticks 
ADD COLUMN IF NOT EXISTS spread_home NUMERIC(4,1),
ADD COLUMN IF NOT EXISTS spread_away NUMERIC(4,1),
ADD COLUMN IF NOT EXISTS spread_home_odds NUMERIC(6,2),
ADD COLUMN IF NOT EXISTS spread_away_odds NUMERIC(6,2);

ALTER TABLE public.odds_ticks 
ADD COLUMN IF NOT EXISTS total_over NUMERIC(5,1),
ADD COLUMN IF NOT EXISTS total_under NUMERIC(5,1),
ADD COLUMN IF NOT EXISTS total_over_odds NUMERIC(6,2),
ADD COLUMN IF NOT EXISTS total_under_odds NUMERIC(6,2);

-- 5. 添加开盘标记
ALTER TABLE public.odds_ticks 
ADD COLUMN IF NOT EXISTS is_opening BOOLEAN DEFAULT false;

-- 6. 创建索引优化查询性能
CREATE INDEX IF NOT EXISTS idx_odds_ticks_affiliate 
ON public.odds_ticks(match_id, affiliate_name, ts DESC);

CREATE INDEX IF NOT EXISTS idx_odds_ticks_source_ts 
ON public.odds_ticks(source, ts DESC);

CREATE INDEX IF NOT EXISTS idx_odds_ticks_status 
ON public.odds_ticks(line_status) 
WHERE line_status = 'active';

-- 7. 为 meta JSONB 创建 GIN 索引
CREATE INDEX IF NOT EXISTS idx_odds_ticks_meta_gin 
ON public.odds_ticks USING GIN (meta jsonb_path_ops);

-- 8. 添加注释
COMMENT ON COLUMN public.odds_ticks.affiliate_id IS 'TheRundown affiliate ID (1=Pinnacle, 3=FanDuel, etc)';
COMMENT ON COLUMN public.odds_ticks.affiliate_name IS 'Bookmaker name (Pinnacle, FanDuel, BetMGM, etc)';
COMMENT ON COLUMN public.odds_ticks.american_home IS 'American odds for home team (e.g. -150, +200)';
COMMENT ON COLUMN public.odds_ticks.american_away IS 'American odds for away team';
COMMENT ON COLUMN public.odds_ticks.line_status IS 'Line status: active, off, closed';
COMMENT ON COLUMN public.odds_ticks.spread_home IS 'Point spread for home team';
COMMENT ON COLUMN public.odds_ticks.total_over IS 'Total over/under line';

-- 验证
SELECT column_name, data_type, character_maximum_length, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public' 
  AND table_name = 'odds_ticks'
ORDER BY ordinal_position;
