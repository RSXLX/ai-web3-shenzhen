# 方案B部署指南

## 📋 部署步骤

### 步骤 1: 运行数据库 Migration ✅

#### 方式A: 直接使用 psql

```powershell
# 连接数据库并执行 migration
cd kmarket-backend\migrations
psql -U postgres -d kmarket -f 001_therundown_extension.sql

# 验证字段已添加
psql -U postgres -d kmarket -c "\d public.odds_ticks"
```

#### 方式B: 使用 pgAdmin 或其他GUI工具

1. 打开 pgAdmin
2. 连接到 `kmarket` 数据库
3. 打开 Query Tool
4. 复制粘贴 `001_therundown_extension.sql` 内容
5. 执行 (F5)

---

### 步骤 2: 配置环境变量

在 `adapters/nba_service/.env` 中添加数据库配置:

```bash
# TheRundown API
THERUNDOWN_API_KEY=1afb3a1619mshf23f1c3d558cf18p17cd92jsnf18642c155ee
THERUNDOWN_ENABLED=true

# Database配置
DB_HOST=localhost
DB_PORT=5432
DB_NAME=kmarket
DB_USER=postgres
DB_PASSWORD=55258864  # ⚠️ 需要设置
```

---

### 步骤 3: 测试数据库连接

```powershell
cd adapters\nba_service

# 设置环境变量
$env:THERUNDOWN_API_KEY="1afb3a1619mshf23f1c3d558cf18p17cd92jsnf18642c155ee"
$env:DB_HOST="localhost"
$env:DB_NAME="kmarket"
$env:DB_USER="postgres"
$env:DB_PASSWORD="your_password"  # 替换为实际密码

# 运行测试
python db_sync.py
```

**预期输出**:
```
✅ Database connected: kmarket
✅ Database connection test passed
📥 获取到 X 场比赛
✅ 保存了 X 条赔率记录
📊 最新赔率 (前5条):
  Pinnacle: 主队 1.67 / 客队 2.10
  FanDuel: 主队 1.65 / 客队 2.15
```

---

### 步骤 4: 集成到生产同步

修改 `sync_nba_live.py` 添加数据库同步:

```python
# 在文件顶部添加 import
from db_sync import OddsDatabase

# 初始化数据库连接(全局)
try:
    odds_db = OddsDatabase()
    logger.info("✅ Odds database initialized")
except Exception as e:
    logger.error(f"❌ Failed to initialize odds database: {e}")
    odds_db = None

# 在 process_game 或相应函数中添加
def process_therundown_game(game: Dict, event: Dict):
    """处理 TheRundown 游戏数据"""
    event_id = game.get('gameId')
    
   # 1. 推送到后端API (现有逻辑)
    post_scores(...)
    post_odds(...)
    
    # 2. 保存到数据库 (新增)
    if odds_db:
        try:
            count = odds_db.save_therundown_odds(
                event_id=event_id,
                event=event,
                affiliate_odds_list=[],  # 由 normalize_odds_for_db 内部处理
                period=game.get('period'),
                clock_seconds=game.get('clock_seconds')
            )
            logger.info(f"💾 Saved {count} odds to database")
        except Exception as e:
            logger.error(f"Failed to save odds to DB: {e}")
```

---

## 🔍 验证清单

### ✅ Migration 验证

```sql
-- 检查新增字段
SELECT column_name, data_type 
FROM information_schema.columns
WHERE table_name = 'odds_ticks' 
  AND column_name IN ('affiliate_name', 'american_home', 'american_away', 
                       'line_status', 'spread_home', 'total_over');

-- 预期结果: 应返回所有字段
```

### ✅ 数据写入验证

```sql
-- 查看最新的 TheRundown 数据
SELECT 
    match_id,
    ts,
    affiliate_name,
    home_odds,
    american_home,
    line_status,
    source
FROM public.odds_ticks
WHERE source = 'therundown'
ORDER BY ts DESC
LIMIT 10;
```

### ✅ 索引验证

```sql
-- 检查索引是否创建
SELECT indexname, indexdef
FROM pg_indexes
WHERE tablename = 'odds_ticks'
  AND indexname LIKE '%affiliate%';
```

---

## 🎯 性能优化

### 查询示例

```sql
-- 按博彩公司查询赔率历史
SELECT ts, home_odds, away_odds
FROM public.odds_ticks
WHERE match_id = 'your_event_id'
  AND affiliate_name = 'Pinnacle'
  AND source = 'therundown'
ORDER BY ts ASC;

-- 查找最佳赔率
SELECT 
    affiliate_name,
    MAX(home_odds) as best_home_odds,
    MAX(away_odds) as best_away_odds
FROM public.odds_ticks
WHERE match_id = 'your_event_id'
  AND line_status = 'active'
GROUP BY affiliate_name;
```

---

## 🚨 常见问题

### Q1: migration执行失败

**症状**: `ERROR: column "affiliate_name" already exists`

**解决**: 使用 `ADD COLUMN IF NOT EXISTS`,或者:
```sql
-- 检查字段是否已存在
SELECT column_name 
FROM information_schema.columns
WHERE table_name = 'odds_ticks' AND column_name = 'affiliate_name';
```

### Q2: 数据库连接密码错误

**检查**:
```powershell
# 测试 psql 连接
psql -U postgres -d kmarket -c "SELECT 1"

# 如果提示密码,说明需要配置 DB_PASSWORD
```

### Q3: 没有数据写入

**检查步骤**:
1. 确认 `therundown_client.py` 能获取数据
2. 确认 `normalize_odds_for_db()` 返回非空列表
3. 检查日志中是否有错误
4. 验证数据库事务提交

---

## 📊 监控建议

### 数据量监控

```sql
-- 每日新增赔率记录数
SELECT 
    DATE(ts) as date,
    source,
    COUNT(*) as record_count
FROM public.odds_ticks
WHERE ts >= NOW() - INTERVAL '7 days'
GROUP BY DATE(ts), source
ORDER BY date DESC;
```

### 博彩公司覆盖

```sql
-- 各博彩公司数据量
SELECT 
    affiliate_name,
    COUNT(*) as count,
    MIN(ts) as first_record,
    MAX(ts) as last_record
FROM public.odds_ticks
WHERE source = 'therundown'
  AND ts >= NOW() - INTERVAL '1 day'
GROUP BY affiliate_name
ORDER BY count DESC;
```

---

## ✅ 部署完成确认

- [ ] migration脚本执行成功
- [ ] 新字段在数据库中可见
- [ ] 索引已创建
- [ ] 环境变量已配置
- [ ] 测试脚本运行通过
- [ ] 数据能正确写入数据库
- [ ] 生产服务已启动并运行

---

**下一步**: 运行 `start_production.bat` 启动持续同步服务
