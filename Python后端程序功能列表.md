# Python后端程序功能列表

## 概述

KMarket项目的Python后端由多个程序组成，主要负责NBA数据的获取、处理、存储和实时同步，以及提供RESTful API服务。所有程序都支持通过环境变量进行配置。

---

## 1. NBA服务主程序 (app.py)

### 基本信息
- **文件路径**: `KM-main/adapters/nba_service/app.py`
- **功能**: NBA数据API服务和实时同步服务
- **默认端口**: 5005
- **协议**: HTTP/REST
- **数据格式**: JSON

### 主要功能

#### 1.1 健康检查
- **接口**: `GET /health`
- **功能**: 检查服务运行状态
- **返回**: `{"status": "ok"}`

#### 1.2 NBA数据接口

| 接口 | 方法 | 功能 | 返回数据 |
|------|------|------|----------|
| `/nba/scoreboard` | GET | 获取NBA比赛记分板数据 | 比赛列表、日期 |
| `/nba/teams` | GET | 获取NBA球队基础信息 | 球队列表 |
| `/nba/teams/full` | GET | 获取NBA球队完整信息 | 球队详细信息 |
| `/nba/standings` | GET | 获取NBA联盟排名 | 东西部排名 |
| `/nba/teams/{team_id}/games` | GET | 获取指定球队比赛记录 | 球队赛季比赛 |
| `/nba/teams/{team_id}` | GET | 获取球队详情和球员名单 | 球队信息、球员列表 |
| `/nba/game/{game_id}/summary` | GET | 获取比赛详细摘要 | BoxScore数据 |

#### 1.3 数据摄取接口

| 接口 | 方法 | 功能 | 权限 |
|------|------|------|------|
| `/admin/ingest/teams` | POST | 摄取球队数据到数据库 | 管理员 |
| `/admin/ingest/players` | POST | 摄取球员数据到数据库 | 管理员 |
| `/admin/ingest/schedule` | POST | 摄取赛程数据到数据库 | 管理员 |

#### 1.4 实时同步服务

| 接口 | 方法 | 功能 | 权限 |
|------|------|------|------|
| `/admin/sync/start` | POST | 启动NBA实时比赛数据同步 | 管理员 |
| `/admin/sync/stop` | POST | 停止同步服务 | 管理员 |
| `/admin/sync/status` | GET | 查询同步服务状态 | 管理员 |

### 调用示例
```bash
# 启动服务
python app.py

# 获取记分板
curl "http://localhost:5005/nba/scoreboard?date=20241215"

# 启动同步服务
curl -X POST "http://localhost:5005/admin/sync/start"
```

---

## 2. NBA实时服务 (nba_live_service.py)

### 基本信息
- **文件路径**: `KM-main/adapters/nba_service/nba_live_service.py`
- **功能**: 独立的NBA实时数据同步服务
- **依赖**: scheduler模块(自适应调度)

### 主要功能
- 从NBA S3存储桶获取实时比赛数据
- 从NBA API获取赔率数据
- 创建和更新市场记录
- 推送实时比分和赔率到Rust后端
- 支持链上市场创建和绑定
- 自适应调度(有比赛时高频轮询，无比赛时低频)

### 调用方式
```python
# 作为模块导入
from nba_live_service import run_once, run_stream

# 执行一次同步
run_once(source=None, date=None)

# 启动自适应流
run_stream(adaptive=True)

# 直接运行脚本
python nba_live_service.py
```

---

## 3. NBA同步服务 (sync_nba_live.py)

### 基本信息
- **文件路径**: `KM-main/adapters/nba_service/sync_nba_live.py`
- **功能**: 增强版NBA实时同步服务

### 主要功能
- 支持多种数据源(NBA S3、NBA API、CDN)
- 实时赔率计算和推送
- 支持干运行模式(--dry参数)
- 支持自适应调度和固定间隔调度
- 详细的日志记录
- 支持命令行参数配置

### 命令行参数
| 参数 | 说明 |
|------|------|
| `--source` | 指定记分板数据源URL |
| `--date` | 指定日期(YYYY-MM-DD) |
| `--dry` | 干运行模式，不实际修改数据 |
| `--loop` | 循环运行模式 |
| `--interval` | 轮询间隔(秒)，默认10 |
| `--adaptive/--no-adaptive` | 启用/禁用自适应调度 |

### 调用示例
```bash
# 自适应调度循环运行
python sync_nba_live.py --loop --adaptive

# 干运行模式
python sync_nba_live.py --dry

# 指定日期运行一次
python sync_nba_live.py --date 2024-12-15

# 固定间隔循环
python sync_nba_live.py --loop --interval 30 --no-adaptive
```

---

## 4. 数据摄取主程序 (main.py)

### 基本信息
- **文件路径**: `KM-main/adapters/nba_ingest/main.py`
- **功能**: NBA数据摄取服务入口点

### 主要功能
- 支持全部或部分数据摄取
- 摄取球队、球员、赛程数据
- 日志记录和错误处理

### 命令行参数
| 参数 | 选项 | 说明 |
|------|------|------|
| `--mode` | all, teams, players, schedule | 摄取模式，默认all |

### 调用示例
```bash
# 摄取所有数据
python main.py --mode all

# 只摄取球队数据
python main.py --mode teams

# 只摄取球员数据
python main.py --mode players
```

---

## 5. 球队数据摄取 (ingest_teams.py)

### 基本信息
- **文件路径**: `KM-main/adapters/nba_ingest/src/ingest_teams.py`
- **功能**: 从NBA API获取球队数据并存储到数据库

### 主要功能
- 获取所有NBA球队基础信息
- 获取球队详细信息(联盟、分区)
- 构建球队Logo URL
- 批量插入/更新数据库

### 数据库表
- **表名**: `nba_teams`
- **字段**: team_id, full_name, abbreviation, city, founded_year, logo_url, conference, division

### 调用方式
```python
from src.ingest_teams import TeamIngester
from src.db import DBManager

db = DBManager()
ingester = TeamIngester(db)
ingester.ingest_teams()
```

---

## 6. 球员数据摄取 (ingest_players.py)

### 基本信息
- **文件路径**: `KM-main/adapters/nba_ingest/src/ingest_players.py`
- **功能**: 从NBA API获取球员数据并存储到数据库

### 主要功能
- 遍历所有NBA球队
- 获取每队球员名单
- 构建球员头像URL
- 批量插入/更新数据库

### 数据库表
- **表名**: `nba_players`
- **字段**: player_id, team_id, full_name, position, jersey_number, age, height, weight, photo_url, active

### 调用方式
```python
from src.ingest_players import PlayerIngester
from src.db import DBManager

db = DBManager()
ingester = PlayerIngester(db)
ingester.ingest_players()
```

---

## 7. 赛程数据摄取 (ingest_schedule.py)

### 基本信息
- **文件路径**: `KM-main/adapters/nba_ingest/src/ingest_schedule.py`
- **功能**: 从NBA官方JSON获取赛程数据并存储到数据库

### 主要功能
- 获取完整赛季赛程
- 解析比赛信息(球队、时间、场馆)
- 过滤非NBA球队比赛
- 状态判断和比分处理

### 数据库表
- **表名**: `fixtures`
- **字段**: external_id, sport, league_name, season, home_team_id, away_team_id, start_time, status, home_score, away_score, venue

### 调用方式
```python
from src.ingest_schedule import ScheduleIngester
from src.db import DBManager

db = DBManager()
ingester = ScheduleIngester(db)
ingester.ingest_schedule()
```

---

## 8. 数据库管理器 (db.py)

### 基本信息
- **文件路径**: `KM-main/adapters/nba_ingest/src/db.py`
- **功能**: 数据库连接和操作管理
[text](<../../../../Downloads/Telegram Desktop/_template.md>)
### 主要功能
- PostgreSQL连接管理
- 批量数据操作
- 事务处理
- 错误处理和重试

### 调用方式
```python
from src.db import DBManager

db = DBManager()
db.connect()
# 执行数据库操作
db.close()
```

---

## 9. 模拟数据生成器 (mock_data.py)

### 基本信息
- **文件路径**: `KM-main/adapters/nba_service/mock_data.py`
- **功能**: 生成测试用的模拟NBA数据

### 主要功能
- 创建模拟比赛数据
- 当NBA API不可用时提供回退数据

### 调用方式
```python
from mock_data import create_mock_scoreboard_data

mock_data = create_mock_scoreboard_data()
```

---

## 10. 数据库调试工具 (debug_db.py)

### 基本信息
- **文件路径**: `KM-main/adapters/nba_service/debug_db.py`
- **功能**: 数据库调试和数据检查

### 主要功能
- 检查数据库连接
- 查看数据表状态
- 数据验证

### 调用方式
```bash
python debug_db.py
```

---

## 环境变量配置

所有Python程序需要以下环境变量:

```env
# 服务配置
PORT=5005

# Rust后端地址
NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:8080/api/v1
BACKEND_BASE=http://127.0.0.1:8080/api/v1

# 数据库
DATABASE_URL=postgresql://user:pass@localhost:5432/kmarket

# 认证
ADMIN_BEARER_TOKEN=your_admin_jwt_token

# 链上配置
CONTRACT_ADDRESS=0x...
ONCHAIN_ETH_ENABLED=false

# NBA数据源
NBA_SCOREBOARD_REMOTE=https://your-remote-source.com/scoreboard
```

---

## 数据库表结构

### nba_teams
存储NBA球队信息
| 字段 | 类型 | 说明 |
|------|------|------|
| team_id | INTEGER | 球队ID(主键) |
| full_name | VARCHAR | 完整名称 |
| abbreviation | VARCHAR(3) | 缩写 |
| city | VARCHAR | 城市 |
| founded_year | INTEGER | 成立年份 |
| logo_url | TEXT | Logo URL |
| conference | VARCHAR | 联盟(East/West) |
| division | VARCHAR | 分区 |

### nba_players
存储NBA球员信息
| 字段 | 类型 | 说明 |
|------|------|------|
| player_id | INTEGER | 球员ID(主键) |
| team_id | INTEGER | 所属球队ID |
| full_name | VARCHAR | 姓名 |
| position | VARCHAR(2) | 位置 |
| jersey_number | VARCHAR(3) | 球衣号码 |
| age | INTEGER | 年龄 |
| height | VARCHAR | 身高 |
| weight | VARCHAR | 体重 |
| photo_url | TEXT | 照片URL |
| active | BOOLEAN | 是否活跃 |

### fixtures
存储比赛赛程信息
| 字段 | 类型 | 说明 |
|------|------|------|
| external_id | VARCHAR | 外部ID(比赛ID) |
| sport | VARCHAR | 运动类型(nba) |
| league_name | VARCHAR | 联赛名称(NBA) |
| season | VARCHAR | 赛季(如2024-25) |
| home_team_id | INTEGER | 主队ID |
| away_team_id | INTEGER | 客队ID |
| start_time | TIMESTAMP | 开始时间 |
| status | VARCHAR | 状态 |
| home_score | INTEGER | 主队得分 |
| away_score | INTEGER | 客队得分 |
| venue | TEXT | 场馆 |

---

## 调用示例

### 前端调用示例
```typescript
// 获取记分板
fetch('http://localhost:5005/nba/scoreboard?date=20241215')
  .then(res => res.json())

// 获取球队详情
fetch('http://localhost:5005/nba/teams/1610612747')
  .then(res => res.json())

// 启动同步服务
fetch('http://localhost:5005/admin/sync/start', {
  method: 'POST'
}).then(res => res.json())

// 摄取球队数据
fetch('http://localhost:5005/admin/ingest/teams', {
  method: 'POST'
}).then(res => res.json())
```

### Python内部调用示例
```python
import requests

# 创建市场
payload = {
    'market_id': 123,
    'title': 'Lakers vs Celtics',
    'option_a': 'Lakers',
    'option_b': 'Celtics',
    'start_time': '2024-12-15T19:00:00Z',
    'end_time': '2024-12-15T22:00:00Z',
    'status': 'pending'
}

response = requests.post(
    'http://localhost:8080/api/v1/markets',
    json=payload,
    timeout=5
)

# 推送实时比分
scores_payload = {
    'market_id': '123',
    'home': 98,
    'away': 102,
    'ts': int(time.time() * 1000)
}

requests.post(
    'http://localhost:8080/api/v1/sports/live/scores',
    json=scores_payload,
    timeout=5
)
```

---

## 注意事项

### NBA API限制
- 每分钟最多60个请求
- 建议在请求间添加0.5-1秒延迟
- 使用缓存和批量操作减少请求次数

### 数据延迟
- 官方数据有1-3秒延迟
- 关键操作需要轮询确认
- 不适合超高频交易场景

### 时区处理
- NBA API返回的时间为UTC
- 前端需要转换为本地时区
- 使用ISO 8601格式传输

### 链上操作注意事项
- 需要设置`ONCHAIN_ETH_ENABLED=true`
- 需要配置`CONTRACT_ADDRESS`
- 需要配置`ADMIN_BEARER_TOKEN`

### 服务依赖
- **必需服务**: Rust后端、PostgreSQL(可选)、NBA API(外部)
- **可选服务**: scheduler模块、远程记分板源

---

**文档版本**: 1.0  
**更新时间**: 2025-12-16  
**维护者**: KMarket开发团队