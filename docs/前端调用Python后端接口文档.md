# 前端调用 Python 后端接口文档

## 接口基础信息

- **服务名称**: NBA Service (nba_service)
- **默认端口**: 5005
- **基础URL**: `http://localhost:5005`
- **协议**: HTTP/REST
- **数据格式**: JSON
- **CORS**: 已启用

---

## 一、健康检查

### 1.1 健康检查

| 项目 | 内容 |
|------|------|
| **功能** | 检查服务运行状态 |
| **路径** | `GET /health` |
| **返回数据** | `{ status: 'ok' }` |

---

## 二、NBA数据接口

### 2.1 获取记分板数据

| 项目 | 内容 |
|------|------|
| **功能** | 获取NBA当日或指定日期的比赛记分板 |
| **路径** | `GET /nba/scoreboard` |
| **查询参数** | `date`: 日期（可选，格式：YYYYMMDD 或 YYYY-MM-DD） |
| **调用位置** | `lib/api/sports.ts` (fetchScoreboard) |
| **返回数据** | `{ games: Game[], date: string }` |
| **数据来源** | 1. NBA_SCOREBOARD_REMOTE（远程源）<br>2. nba_api scoreboardv2<br>3. nba_api live scoreboard<br>4. mock数据（回退） |

#### 返回数据结构
```json
{
  "games": [
    {
      "gameId": "0022400123",
      "gameDate": "2024-12-15",
      "gameStatus": "Final",
      "gameStatusId": 3,
      "gameTimeUTC": "2024-12-15T01:00:00Z",
      "gameCode": "20241214/NYKLAL",
      "season": "2024-25",
      "livePeriod": 4,
      "livePCTime": "00:00",
      "arena": "Crypto.com Arena",
      "broadcast": {
        "national": "ESPN",
        "home": "SportsNet LA",
        "away": "MSG"
      },
      "homeTeam": {
        "teamId": 1610612747,
        "teamName": "Lakers",
        "teamCity": "Los Angeles",
        "teamAbbreviation": "LAL",
        "score": 102,
        "wins": 15,
        "losses": 12,
        "quarters": {
          "Q1": 28,
          "Q2": 25,
          "Q3": 24,
          "Q4": 25,
          "OT1": 0,
          "OT2": 0
        },
        "stats": {
          "fieldGoalPct": 0.456,
          "freeThrowPct": 0.789,
          "threePointPct": 0.367,
          "assists": 24,
          "rebounds": 45,
          "turnovers": 12
        },
        "leader": {
          "points": {
            "playerId": 2544,
            "playerName": "LeBron James",
            "points": 28
          },
          "rebounds": {
            "playerId": 1628369,
            "playerName": "Anthony Davis",
            "rebounds": 12
          },
          "assists": {
            "playerId": 2544,
            "playerName": "LeBron James",
            "assists": 8
          }
        }
      },
      "awayTeam": {
        "teamId": 1610612752,
        "teamName": "Knicks",
        "teamCity": "New York",
        "teamAbbreviation": "NYK",
        "score": 98,
        "wins": 14,
        "losses": 13,
        "quarters": { "Q1": 22, "Q2": 26, "Q3": 28, "Q4": 22, "OT1": 0, "OT2": 0 },
        "stats": { "fieldGoalPct": 0.442, "freeThrowPct": 0.812, "threePointPct": 0.333, "assists": 22, "rebounds": 42, "turnovers": 14 },
        "leader": {
          "points": { "playerId": 203999, "playerName": "Jalen Brunson", "points": 26 },
          "rebounds": { "playerId": 1629627, "playerName": "Julius Randle", "rebounds": 10 },
          "assists": { "playerId": 203999, "playerName": "Jalen Brunson", "assists": 7 }
        }
      }
    }
  ],
  "date": "20241215"
}
```

### 2.2 获取球队列表

| 项目 | 内容 |
|------|------|
| **功能** | 获取所有NBA球队基础信息 |
| **路径** | `GET /nba/teams` |
| **返回数据** | `{ teams: Team[] }` |
| **数据来源** | nba_api.stats.static.teams |

#### 返回数据结构
```json
{
  "teams": [
    {
      "id": 1610612747,
      "full_name": "Los Angeles Lakers",
      "abbreviation": "LAL",
      "nickname": "Lakers",
      "city": "Los Angeles",
      "state": "California",
      "year_founded": 1948
    }
  ]
}
```

### 2.3 获取球队完整信息

| 项目 | 内容 |
|------|------|
| **功能** | 获取所有NBA球队完整信息（含会议、分区） |
| **路径** | `GET /nba/teams/full` |
| **返回数据** | `{ items: Team[], count: number }` |
| **数据来源** | nba_api.stats.static.teams |

#### 返回数据结构
```json
{
  "items": [
    {
      "team_id": 1610612747,
      "full_name": "Los Angeles Lakers",
      "abbreviation": "LAL",
      "city": "Los Angeles",
      "conference": "West",
      "division": "Pacific"
    }
  ],
  "count": 30
}
```

### 2.4 获取联盟排名

| 项目 | 内容 |
|------|------|
| **功能** | 获取NBA联盟排名（东西部） |
| **路径** | `GET /nba/standings` |
| **返回数据** | `{ success: boolean, data: Standing[] }` |
| **数据来源** | nba_api.stats.endpoints.leaguestandings |
| **调用位置** | `lib/api/sports.ts` (fetchStandings) |

#### 返回数据结构
```json
{
  "success": true,
  "data": [
    {
      "TeamID": 1610612747,
      "TeamCity": "Los Angeles",
      "TeamName": "Lakers",
      "Conference": "West",
      "ConferenceRecord": "15-12",
      "PlayoffRank": 6,
      "ClinchIndicator": "",
      "DivisionRank": 2,
      "WINS": 15,
      "LOSSES": 12,
      "WinPCT": 0.556,
      "LeagueRank": 12,
      "Record": "15-12",
      "HOME": "9-5",
      "ROAD": "6-7",
      "L10": "6-4",
      "Last10Home": "5-2",
      "Last10Road": "1-2",
      "OT": "1-0",
      "ThreePTOrLess": "3-2",
      "TenPTOrMore": "12-10",
      "LongHomeStreak": 4,
      "strLongHomeStreak": "4 W",
      "LongRoadStreak": 3,
      "strLongRoadStreak": "3 L",
      "LongWinStreak": 4,
      "LongLossStreak": 3,
      "CurrentHomeStreak": 2,
      "strCurrentHomeStreak": "2 W",
      "CurrentRoadStreak": 1,
      "strCurrentRoadStreak": "1 L",
      "CurrentStreak": 1,
      "strCurrentStreak": "1 W",
      "ConferenceGamesBack": 5.0,
      "DivisionGamesBack": 2.5,
      "ClinchedConference": 0,
      "ClinchedDivision": 0,
      "ClinchedPlayoffs": 0,
      "EliminatedConference": 0,
      "EliminatedDivision": 0,
      "AheadAtHalf": "10-5",
      "BehindAtHalf": "5-7",
      "TiedAtHalf": "0-0",
      "AheadAtThird": "11-4",
      "BehindAtThird": "4-8",
      "TiedAtThird": "0-0",
      "Score100PTS": "13-9",
      "OppScore100PTS": "8-11",
      "OppOver500": "5-8",
      "LeadInFGPCT": "11-3",
      "LeadInReb": "10-5",
      "FewerTurnovers": "9-6",
      "PointsPG": 112.5,
      "OppPointsPG": 110.3,
      "DiffPointsPG": 2.2,
      "vsEast": "6-5",
      "vsAtlantic": "2-2",
      "vsCentral": "2-1",
      "vsSoutheast": "2-2",
      "vsWest": "9-7",
      "vsNorthwest": "3-3",
      "vsPacific": "4-2",
      "vsSouthwest": "2-2",
      "Jan": "0-0",
      "Feb": "0-0",
      "Mar": "0-0",
      "Apr": "0-0",
      "May": "0-0",
      "Jun": "0-0",
      "Jul": "0-0",
      "Aug": "0-0",
      "Sep": "0-0",
      "Oct": "3-2",
      "Nov": "7-5",
      "Dec": "5-5",
      "PreAS": "15-12",
      "PostAS": "0-0"
    }
  ]
}
```

### 2.5 获取球队比赛记录

| 项目 | 内容 |
|------|------|
| **功能** | 获取指定球队的赛季比赛记录 |
| **路径** | `GET /nba/teams/{team_id}/games` |
| **路径参数** | `team_id`: 球队ID |
| **返回数据** | `{ success: boolean, data: Game[] }` |
| **数据来源** | nba_api.stats.endpoints.teamgamelog |
| **调用位置** | `lib/api/sports.ts` (fetchTeamGameLog) |

#### 返回数据结构
```json
{
  "success": true,
  "data": [
    {
      "SEASON_ID": "22024",
      "Team_ID": 1610612747,
      "Game_ID": "0022400123",
      "GAME_DATE": "DEC 14, 2024",
      "MATCHUP": "LAL vs. NYK",
      "WL": "W",
      "MIN": 240,
      "FGM": 40,
      "FGA": 88,
      "FG_PCT": 0.455,
      "FG3M": 14,
      "FG3A": 38,
      "FG3_PCT": 0.368,
      "FTM": 8,
      "FTA": 10,
      "FT_PCT": 0.800,
      "OREB": 10,
      "DREB": 35,
      "REB": 45,
      "AST": 24,
      "STL": 8,
      "BLK": 5,
      "TOV": 12,
      "PF": 18,
      "PTS": 102,
      "PLUS_MINUS": 4,
      "VIDEO_AVAILABLE": 1
    }
  ]
}
```

### 2.6 获取球队详情

| 项目 | 内容 |
|------|------|
| **功能** | 获取球队详细信息和球员名单 |
| **路径** | `GET /nba/teams/{team_id}` |
| **路径参数** | `team_id`: 球队ID |
| **返回数据** | `{ success: boolean, data: { info: TeamInfo, players: Player[] } }` |
| **数据来源** | nba_api.stats.endpoints (teaminfocommon, commonteamroster) |

#### 返回数据结构
```json
{
  "success": true,
  "data": {
    "info": {
      "id": "1610612747",
      "name": "Lakers",
      "city": "Los Angeles",
      "conference": "West",
      "division": "Pacific"
    },
    "players": [
      {
        "id": "2544",
        "name": "LeBron James",
        "number": "23",
        "position": "F",
        "height": "6-9",
        "weight": "250",
        "age": 39,
        "school": "St. Vincent-St. Mary HS (OH)"
      }
    ]
  }
}
```

### 2.7 获取比赛摘要

| 项目 | 内容 |
|------|------|
| **功能** | 获取比赛详细摘要（BoxScore） |
| **路径** | `GET /nba/game/{game_id}/summary` |
| **路径参数** | `game_id`: 比赛ID |
| **返回数据** | `{ success: boolean, data: BoxScoreSummary }` |
| **数据来源** | nba_api.stats.endpoints.boxscoresummaryv2 |

#### 返回数据结构
```json
{
  "success": true,
  "data": {
    "GameSummary": [
      {
        "GAME_DATE_EST": "2024-12-14",
        "GAME_SEQUENCE": 1,
        "GAME_ID": "0022400123",
        "GAME_STATUS_ID": 3,
        "GAME_STATUS_TEXT": "Final",
        "GAMECODE": "20241214/NYKLAL",
        "HOME_TEAM_ID": 1610612747,
        "VISITOR_TEAM_ID": 1610612752,
        "SEASON": "2024-25",
        "LIVE_PERIOD": 4,
        "LIVE_PC_TIME": "      ",
        "NATL_TV_BROADCASTER_ABBREVIATION": "ESPN",
        "HOME_TV_BROADCASTER_ABBREVIATION": "SportsNet LA",
        "AWAY_TV_BROADCASTER_ABBREVIATION": "MSG",
        "LIVE_PERIOD_TIME_BCAST": "Q4       - ",
        "ARENA_NAME": "Crypto.com Arena",
        "WH_STATUS": 1
      }
    ],
    "LineScore": [
      {
        "GAME_DATE_EST": "2024-12-14",
        "GAME_SEQUENCE": 1,
        "GAME_ID": "0022400123",
        "TEAM_ID": 1610612747,
        "TEAM_ABBREVIATION": "LAL",
        "TEAM_CITY_NAME": "Los Angeles",
        "TEAM_NAME": "Lakers",
        "TEAM_WINS_LOSSES": "15-12",
        "PTS_QTR1": 28,
        "PTS_QTR2": 25,
        "PTS_QTR3": 24,
        "PTS_QTR4": 25,
        "PTS_OT1": 0,
        "PTS_OT2": 0,
        "PTS_OT3": 0,
        "PTS_OT4": 0,
        "PTS_OT5": 0,
        "PTS_OT6": 0,
        "PTS_OT7": 0,
        "PTS_OT8": 0,
        "PTS_OT9": 0,
        "PTS_OT10": 0,
        "PTS": 102,
        "FG_PCT": 0.455,
        "FT_PCT": 0.800,
        "FG3_PCT": 0.368,
        "AST": 24,
        "REB": 45,
        "TOV": 12
      }
    ],
    "SeasonSeries": [],
    "LastMeeting": [],
    "GameInfo": [],
    "OtherStats": [],
    "Officials": [],
    "InactivePlayers": [],
    "GameDate": [],
    "AvailableVideo": []
  }
}
```

---

## 三、管理端接口

### 3.1 数据摄取

#### 3.1.1 摄取球队数据

| 项目 | 内容 |
|------|------|
| **功能** | 从NBA API摄取球队数据到数据库 |
| **路径** | `POST /admin/ingest/teams` |
| **权限** | 管理员 |
| **返回数据** | `{ success: boolean, message: string }` |
| **操作** | 获取所有NBA球队信息并写入 nba_teams 表 |

#### 3.1.2 摄取球员数据

| 项目 | 内容 |
|------|------|
| **功能** | 从NBA API摄取球员数据到数据库 |
| **路径** | `POST /admin/ingest/players` |
| **权限** | 管理员 |
| **返回数据** | `{ success: boolean, message: string }` |
| **操作** | 获取所有球队的球员名单并写入 nba_players 表 |

#### 3.1.3 摄取赛程数据

| 项目 | 内容 |
|------|------|
| **功能** | 从NBA API摄取赛程数据到数据库 |
| **路径** | `POST /admin/ingest/schedule` |
| **权限** | 管理员 |
| **返回数据** | `{ success: boolean, message: string }` |
| **操作** | 获取完整赛季赛程并写入 fixtures 表 |

### 3.2 实时同步服务

#### 3.2.1 启动实时同步

| 项目 | 内容 |
|------|------|
| **功能** | 启动NBA实时比赛数据同步服务 |
| **路径** | `POST /admin/sync/start` |
| **权限** | 管理员 |
| **返回数据** | `{ success: boolean, message: string }` |
| **操作** | 启动后台线程，自适应轮询NBA比赛数据 |

#### 3.2.2 停止实时同步

| 项目 | 内容 |
|------|------|
| **功能** | 停止NBA实时比赛数据同步服务 |
| **路径** | `POST /admin/sync/stop` |
| **权限** | 管理员 |
| **返回数据** | `{ success: boolean, message: string }` |
| **操作** | 停止后台同步线程 |

#### 3.2.3 查询同步状态

| 项目 | 内容 |
|------|------|
| **功能** | 查询实时同步服务状态 |
| **路径** | `GET /admin/sync/status` |
| **权限** | 管理员 |
| **返回数据** | `{ success: boolean, data: { running: boolean, adaptive: boolean, scheduler_available: boolean } }` |

---

## 四、实时同步服务详解

### 4.1 LiveSyncService 功能

实时同步服务是Python后端的核心功能，负责：

1. **自动获取比赛数据**
   - 从 NBA S3 存储桶获取今日比赛
   - 从 nba_api 获取赔率数据
   - 解析比赛状态、比分、时钟

2. **同步到Rust后端**
   - 创建/更新市场记录
   - 推送实时比分和赔率
   - 更新市场状态（pending/active/settled）

3. **链上操作（可选）**
   - 当 `ONCHAIN_ETH_ENABLED=true` 且 `CONTRACT_ADDRESS` 配置时
   - 自动创建链上市场
   - 自动绑定链上市场ID

4. **自适应调度**
   - 使用 `scheduler.adaptive_stream` 智能调整轮询频率
   - 比赛进行时：高频轮询（15秒）
   - 无比赛时：低频轮询（降低资源消耗）

### 4.2 同步流程

```
1. 获取今日比赛列表
   ↓
2. 获取赔率数据
   ↓
3. 对每场比赛：
   a. 检查市场是否存在
   b. 不存在则创建市场 (POST /markets)
   c. 更新市场状态 (PUT /markets/{id})
   d. 如果启用链上且未绑定：
      - 创建链上市场 (POST /onchain/public/markets/create)
      - 绑定链上ID (POST /admin/markets/{id}/bind_onchain)
   e. 如果比赛进行中：
      - 推送比分 (POST /sports/live/scores)
      - 推送赔率 (POST /sports/live/odds)
   f. 如果比赛结束：
      - 推送结束信号 (POST /sports/live/finish)
      - 更新市场状态为 settled
```

### 4.3 调用Rust后端的内部接口

LiveSyncService 内部调用以下 Rust 后端接口：

| Rust接口 | 功能 | 调用时机 |
|---------|------|---------|
| `POST /markets` | 创建市场 | 市场不存在时 |
| `PUT /markets/{id}` | 更新市场状态 | 状态变化时 |
| `GET /markets/raw/by-market-id` | 获取市场信息 | 检查市场存在性 |
| `POST /admin/markets/{id}/bind_onchain` | 绑定链上市场 | 链上创建成功后 |
| `POST /sports/live/scores` | 推送实时比分 | 比赛进行中 |
| `POST /sports/live/odds` | 推送实时赔率 | 比赛进行中 |
| `POST /sports/live/finish` | 推送比赛结束 | 比赛结束时 |
| `POST /onchain/public/markets/create` | 创建链上市场 | 启用链上且未绑定时 |
| `POST /admin/onchain/markets/create` | 管理员创建链上市场 | 公开接口409时回退 |

---

## 五、环境变量配置

```env
# Rust后端地址
NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:8080/api/v1
BACKEND_BASE=http://127.0.0.1:8080/api/v1

# 管理员认证
ADMIN_BEARER_TOKEN=your_admin_jwt_token

# 链上配置
CONTRACT_ADDRESS=0x...
ONCHAIN_ETH_ENABLED=false

# 数据库
DATABASE_URL=postgresql://user:pass@localhost:5432/kmarket

# NBA数据源
NBA_SCOREBOARD_REMOTE=https://your-remote-source.com/scoreboard

# 服务端口
PORT=5005
```

---

## 六、数据库表结构

### 6.1 nba_teams

| 字段 | 类型 | 说明 |
|------|------|------|
| team_id | INTEGER | 球队ID（主键） |
| full_name | VARCHAR | 完整名称 |
| abbreviation | VARCHAR(3) | 缩写 |
| city | VARCHAR | 城市 |
| founded_year | INTEGER | 成立年份 |
| logo_url | TEXT | Logo URL |
| conference | VARCHAR | 联盟（East/West） |
| division | VARCHAR | 分区 |
| created_at | TIMESTAMP | 创建时间 |
| updated_at | TIMESTAMP | 更新时间 |

### 6.2 nba_players

| 字段 | 类型 | 说明 |
|------|------|------|
| player_id | INTEGER | 球员ID（主键） |
| team_id | INTEGER | 所属球队ID |
| full_name | VARCHAR | 姓名 |
| position | VARCHAR(2) | 位置 |
| jersey_number | VARCHAR(3) | 球衣号码 |
| age | INTEGER | 年龄 |
| height | VARCHAR | 身高 |
| weight | VARCHAR | 体重 |
| photo_url | TEXT | 照片URL |
| active | BOOLEAN | 是否活跃 |
| created_at | TIMESTAMP | 创建时间 |
| updated_at | TIMESTAMP | 更新时间 |

### 6.3 fixtures

| 字段 | 类型 | 说明 |
|------|------|------|
| external_id | VARCHAR | 外部ID（主键） |
| sport | VARCHAR | 运动类型 |
| league_name | VARCHAR | 联赛名称 |
| season | VARCHAR | 赛季 |
| home_team_id | INTEGER | 主队ID |
| away_team_id | INTEGER | 客队ID |
| start_time | TIMESTAMP | 开始时间 |
| status | VARCHAR | 状态 |
| home_score | INTEGER | 主队得分 |
| away_score | INTEGER | 客队得分 |
| venue | TEXT | 场馆 |
| created_at | TIMESTAMP | 创建时间 |
| updated_at | TIMESTAMP | 更新时间 |

---

## 七、错误处理

### 7.1 常见错误码

| HTTP状态码 | 说明 | 处理方式 |
|-----------|------|---------|
| 200 | 成功 | 正常处理 |
| 400 | 请求参数错误 | 检查参数格式 |
| 404 | 资源不存在 | 检查ID是否正确 |
| 500 | 服务器内部错误 | 查看日志，回退到mock数据 |
| 503 | 服务不可用 | NBA API限流或超时 |

### 7.2 回退机制

Python服务实现了多层回退机制：

1. **记分板数据**
   - 远程源 → scoreboardv2 → live scoreboard → mock数据

2. **球队数据**
   - nba_api → 空数组

3. **比赛详情**
   - boxscoresummaryv2 → 错误响应

---

## 八、性能优化

### 8.1 请求限流

- nba_api 有请求频率限制
- 建议在请求间添加 0.5-1秒延迟
- 使用缓存减少重复请求

### 8.2 数据库优化

- 使用批量插入 `execute_batch`
- 使用 `ON CONFLICT` 避免重复插入
- 定期清理历史数据

### 8.3 同步服务优化

- 自适应调度减少无效轮询
- 仅同步进行中的比赛
- 使用连接池复用HTTP连接

---

## 九、调用示例

### 9.1 前端调用示例

```typescript
// 获取记分板
const scoreboard = await fetch('http://localhost:5005/nba/scoreboard?date=20241215')
  .then(res => res.json());

// 获取球队详情
const teamDetails = await fetch('http://localhost:5005/nba/teams/1610612747')
  .then(res => res.json());

// 获取排名
const standings = await fetch('http://localhost:5005/nba/standings')
  .then(res => res.json());
```

### 9.2 管理端调用示例

```typescript
// 启动同步服务
const result = await fetch('http://localhost:5005/admin/sync/start', {
  method: 'POST'
}).then(res => res.json());

// 摄取球队数据
const ingestResult = await fetch('http://localhost:5005/admin/ingest/teams', {
  method: 'POST'
}).then(res => res.json());
```

---

## 十、注意事项

1. **NBA API限制**
   - 请求频率有限制，过快会被封禁
   - 建议使用缓存和批量操作

2. **时区处理**
   - NBA API返回的时间为UTC
   - 前端需要转换为本地时区

3. **数据延迟**
   - 实时数据有1-3秒延迟
   - 关键操作需要轮询确认

4. **链上操作**
   - 需要配置 `ONCHAIN_ETH_ENABLED=true`
   - 需要配置 `CONTRACT_ADDRESS`
   - 需要配置 `ADMIN_BEARER_TOKEN`

5. **服务依赖**
   - 依赖Rust后端正常运行
   - 依赖PostgreSQL数据库
   - 依赖NBA API可用性

---

**文档版本**: 1.0  
**更新时间**: 2025-12-15  
**维护者**: KMarket开发团队
