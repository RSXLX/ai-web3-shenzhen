# 前端调用 Python 后端接口文档（完整版）

## 接口基础信息

- **服务名称**: NBA Service (nba_service)
- **默认端口**: 5005
- **基础URL**: `http://localhost:5005`
- **协议**: HTTP/REST
- **数据格式**: JSON
- **CORS**: 已启用
- **主要功能**: NBA数据获取、实时比赛同步、数据摄取

---

## 一、健康检查

### 1.1 健康检查

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 检查服务运行状态 |
| **路径** | `GET /health` |

**查询参数**

无

**返回数据**

```json
{
  "status": "ok"
}
```

---

## 二、NBA数据接口

### 2.1 获取记分板数据

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 获取NBA当日或指定日期的比赛记分板 |
| **路径** | `GET /nba/scoreboard` |
| **调用位置** | `lib/api/sports.ts` (fetchScoreboard) |

**查询参数**

| 参数名 | 类型 | 必填 | 默认值 | 说明 |
|--------|------|------|--------|------|
| date | string | 否 | 今日 | 日期，格式：YYYYMMDD 或 YYYY-MM-DD |

**数据来源优先级**

1. NBA_SCOREBOARD_REMOTE（远程源）
2. nba_api scoreboardv2
3. nba_api live scoreboard
4. mock数据（回退）

**返回数据**

```typescript
{
  games: Array<{
    gameId: string;                    // 比赛ID
    gameDate: string;                  // 比赛日期
    gameStatus: string;                // 状态文本（如 "Final"）
    gameStatusId: number;              // 状态ID：1=未开始, 2=进行中, 3=已结束
    gameTimeUTC: string;               // 开始时间（UTC）
    gameCode: string;                  // 比赛代码
    season: string;                    // 赛季（如 "2024-25"）
    livePeriod: number;                // 当前节次（0-4，加时为5+）
    livePCTime: string;                // 比赛时钟（如 "05:23"）
    arena: string;                     // 场馆名称
    broadcast: {
      national?: string;               // 全国转播
      home?: string;                   // 主队转播
      away?: string;                   // 客队转播
    };
    homeTeam: {
      teamId: number;                  // 球队ID
      teamName: string;                // 球队名称
      teamCity: string;                // 城市
      teamAbbreviation: string;        // 缩写（如 "LAL"）
      score: number;                   // 得分
      wins: number;                    // 胜场
      losses: number;                  // 负场
      quarters: {
        Q1: number;                    // 第1节得分
        Q2: number;                    // 第2节得分
        Q3: number;                    // 第3节得分
        Q4: number;                    // 第4节得分
        OT1: number;                   // 加时1得分
        OT2: number;                   // 加时2得分
      };
      stats: {
        fieldGoalPct: number;          // 投篮命中率
        freeThrowPct: number;          // 罚球命中率
        threePointPct: number;         // 三分命中率
        assists: number;               // 助攻
        rebounds: number;              // 篮板
        turnovers: number;             // 失误
      };
      leader: {
        points: {
          playerId: number;
          playerName: string;
          points: number;
        };
        rebounds: {
          playerId: number;
          playerName: string;
          rebounds: number;
        };
        assists: {
          playerId: number;
          playerName: string;
          assists: number;
        };
      };
    };
    awayTeam: {
      // 结构同 homeTeam
    };
  }>;
  date: string;                        // 请求的日期
}
```

---

### 2.2 获取球队列表

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 获取所有NBA球队基础信息 |
| **路径** | `GET /nba/teams` |
| **数据来源** | nba_api.stats.static.teams |

**查询参数**

无

**返回数据**

```typescript
{
  teams: Array<{
    id: number;              // 球队ID
    full_name: string;       // 完整名称（如 "Los Angeles Lakers"）
    abbreviation: string;    // 缩写（如 "LAL"）
    nickname: string;        // 昵称（如 "Lakers"）
    city: string;            // 城市（如 "Los Angeles"）
    state: string;           // 州（如 "California"）
    year_founded: number;    // 成立年份
  }>
}
```

---

### 2.3 获取球队完整信息

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 获取所有NBA球队完整信息（含会议、分区） |
| **路径** | `GET /nba/teams/full` |
| **数据来源** | nba_api.stats.static.teams + teaminfocommon |

**查询参数**

无

**返回数据**

```typescript
{
  items: Array<{
    team_id: number;         // 球队ID
    full_name: string;       // 完整名称
    abbreviation: string;    // 缩写
    city: string;            // 城市
    conference: string;      // 联盟：East/West
    division: string;        // 分区
  }>;
  count: number;             // 球队总数
}
```

---

### 2.4 获取联盟排名

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 获取NBA联盟排名（东西部） |
| **路径** | `GET /nba/standings` |
| **数据来源** | nba_api.stats.endpoints.leaguestandings |
| **调用位置** | `lib/api/sports.ts` (fetchStandings) |

**查询参数**

无

**返回数据**

```typescript
{
  success: boolean;
  data: Array<{
    TeamID: number;
    TeamCity: string;
    TeamName: string;
    Conference: string;          // East/West
    ConferenceRecord: string;    // 如 "15-12"
    PlayoffRank: number;         // 季后赛排名
    ClinchIndicator: string;     // 晋级标识
    DivisionRank: number;        // 分区排名
    WINS: number;                // 胜场
    LOSSES: number;              // 负场
    WinPCT: number;              // 胜率
    LeagueRank: number;          // 联盟排名
    Record: string;              // 战绩
    HOME: string;                // 主场战绩
    ROAD: string;                // 客场战绩
    L10: string;                 // 近10场
    Last10Home: string;          // 近10场主场
    Last10Road: string;          // 近10场客场
    strCurrentStreak: string;    // 连胜/连败
    PointsPG: number;            // 场均得分
    OppPointsPG: number;         // 对手场均得分
    DiffPointsPG: number;        // 得分差
  }>
}
```

---

### 2.5 获取球队比赛记录

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 获取指定球队的赛季比赛记录 |
| **路径** | `GET /nba/teams/{team_id}/games` |
| **数据来源** | nba_api.stats.endpoints.teamgamelog |
| **调用位置** | `lib/api/sports.ts` (fetchTeamGameLog) |

**路径参数**

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| team_id | string | 是 | 球队ID |

**返回数据**

```typescript
{
  success: boolean;
  data: Array<{
    SEASON_ID: string;           // 赛季ID
    Team_ID: number;             // 球队ID
    Game_ID: string;             // 比赛ID
    GAME_DATE: string;           // 比赛日期
    MATCHUP: string;             // 对阵（如 "LAL vs. NYK"）
    WL: string;                  // 胜负：W/L
    MIN: number;                 // 上场时间
    PTS: number;                 // 得分
    REB: number;                 // 篮板
    AST: number;                 // 助攻
    STL: number;                 // 抢断
    BLK: number;                 // 盖帽
    TOV: number;                 // 失误
    PF: number;                  // 犯规
    PLUS_MINUS: number;          // 正负值
  }>
}
```

---

### 2.6 获取球队详情

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 获取球队详细信息和球员名单 |
| **路径** | `GET /nba/teams/{team_id}` |
| **数据来源** | nba_api.stats.endpoints (teaminfocommon, commonteamroster) |

**路径参数**

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| team_id | string | 是 | 球队ID |

**返回数据**

```typescript
{
  success: boolean;
  data: {
    info: {
      id: string;              // 球队ID
      name: string;            // 球队名称
      city: string;            // 城市
      conference: string;      // 联盟
      division: string;        // 分区
    };
    players: Array<{
      id: string;              // 球员ID
      name: string;            // 姓名
      number: string;          // 球衣号码
      position: string;        // 位置
      height: string;          // 身高
      weight: string;          // 体重
      age: number;             // 年龄
      school: string;          // 学校
    }>;
  }
}
```

---

### 2.7 获取比赛摘要

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 获取比赛详细摘要（BoxScore） |
| **路径** | `GET /nba/game/{game_id}/summary` |
| **数据来源** | nba_api.stats.endpoints.boxscoresummaryv2 |

**路径参数**

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| game_id | string | 是 | 比赛ID |

**返回数据**

```typescript
{
  success: boolean;
  data: {
    GameSummary: Array<{
      GAME_DATE_EST: string;
      GAME_SEQUENCE: number;
      GAME_ID: string;
      GAME_STATUS_ID: number;
      GAME_STATUS_TEXT: string;
      HOME_TEAM_ID: number;
      VISITOR_TEAM_ID: number;
      LIVE_PERIOD: number;
      LIVE_PC_TIME: string;
      NATL_TV_BROADCASTER_ABBREVIATION: string;
    }>;
    LineScore: Array<{
      GAME_DATE_EST: string;
      GAME_ID: string;
      TEAM_ID: number;
      TEAM_ABBREVIATION: string;
      TEAM_CITY_NAME: string;
      TEAM_NAME: string;
      PTS_QTR1: number;
      PTS_QTR2: number;
      PTS_QTR3: number;
      PTS_QTR4: number;
      PTS: number;
    }>;
    SeasonSeries: any[];
    LastMeeting: any[];
    GameInfo: any[];
    OtherStats: any[];
  }
}
```

---

## 三、管理端接口

### 3.1 数据摄取

#### 3.1.1 摄取球队数据

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 从NBA API摄取球队数据到数据库 |
| **路径** | `POST /admin/ingest/teams` |
| **权限** | 管理员 |

**操作说明**

1. 从 nba_api.stats.static.teams 获取所有球队
2. 对每个球队调用 teaminfocommon 获取详细信息
3. 批量插入/更新 nba_teams 表
4. 使用 ON CONFLICT 避免重复

**返回数据**

```typescript
{
  success: boolean;
  message: string;   // 如 "teams ingestion triggered"
}
```

---

#### 3.1.2 摄取球员数据

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 从NBA API摄取球员数据到数据库 |
| **路径** | `POST /admin/ingest/players` |
| **权限** | 管理员 |

**操作说明**

1. 遍历所有球队
2. 对每个球队调用 commonteamroster 获取球员名单
3. 批量插入/更新 nba_players 表
4. 生成球员照片URL

**返回数据**

```typescript
{
  success: boolean;
  message: string;
}
```

---

#### 3.1.3 摄取赛程数据

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 从NBA API摄取赛程数据到数据库 |
| **路径** | `POST /admin/ingest/schedule` |
| **权限** | 管理员 |

**操作说明**

1. 从NBA官方JSON获取完整赛季赛程
2. 解析比赛信息（球队、时间、场馆等）
3. 批量插入/更新 fixtures 表

**返回数据**

```typescript
{
  success: boolean;
  message: string;
}
```

---

### 3.2 实时同步服务

#### 3.2.1 启动实时同步

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 启动NBA实时比赛数据同步服务 |
| **路径** | `POST /admin/sync/start` |
| **权限** | 管理员 |

**操作说明**

启动后台线程，执行以下循环：
1. 获取今日比赛列表
2. 获取赔率数据
3. 对每场比赛：
   - 检查市场是否存在，不存在则创建
   - 更新市场状态
   - 推送实时比分和赔率到Rust后端
   - 如果启用链上且未绑定，创建并绑定链上市场
4. 使用自适应调度（比赛进行时高频，无比赛时低频）

**返回数据**

```typescript
{
  success: boolean;
  message: string;   // "Live sync service started"
}
```

---

#### 3.2.2 停止实时同步

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 停止NBA实时比赛数据同步服务 |
| **路径** | `POST /admin/sync/stop` |
| **权限** | 管理员 |

**返回数据**

```typescript
{
  success: boolean;
  message: string;   // "Live sync service stopped"
}
```

---

#### 3.2.3 查询同步状态

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 查询实时同步服务状态 |
| **路径** | `GET /admin/sync/status` |
| **权限** | 管理员 |

**返回数据**

```typescript
{
  success: boolean;
  data: {
    running: boolean;              // 是否运行中
    adaptive: boolean;             // 是否使用自适应调度
    scheduler_available: boolean;  // scheduler模块是否可用
  }
}
```

---

## 四、实时同步服务详解

### 4.1 LiveSyncService 功能

实时同步服务是Python后端的核心功能，负责：

#### 4.1.1 自动获取比赛数据

**数据源**

1. **比赛列表**: NBA S3存储桶
   - URL: `https://nba-prod-us-east-1-mediaops-stats.s3.amazonaws.com/NBA/liveData/scoreboard/todaysScoreboard_00.json`
   
2. **赔率数据**: nba_api.live.nba.endpoints.Odds

**获取内容**

- 比赛ID (gameId)
- 比赛状态 (gameStatusText)
- 主客队信息
- 实时比分
- 当前节次 (livePeriod)
- 比赛时钟 (livePCTime)

#### 4.1.2 同步到Rust后端

**调用的Rust接口**

| 接口 | 时机 | 说明 |
|------|------|------|
| `POST /markets` | 市场不存在时 | 创建市场记录 |
| `PUT /markets/{id}` | 状态变化时 | 更新市场状态 |
| `GET /markets/raw/by-market-id` | 检查时 | 获取市场信息 |
| `POST /sports/live/scores` | 比赛进行中 | 推送实时比分 |
| `POST /sports/live/odds` | 比赛进行中 | 推送实时赔率 |
| `POST /sports/live/finish` | 比赛结束时 | 推送结束信号 |

**推送数据格式**

```python
# 推送比分
{
    'market_id': str,
    'home': int,
    'away': int,
    'ts': int,
    'period': int,
    'clock_seconds': int
}

# 推送赔率
{
    'market_id': str,
    'ts': int,
    'home': float,
    'away': float,
    'draw': float,
    'period': int,
    'clock_seconds': int
}

# 推送结束
{
    'market_id': str,
    'ts': int,
    'home': int,
    'away': int
}
```

#### 4.1.3 链上操作（可选）

**启用条件**

- `ONCHAIN_ETH_ENABLED=true`
- `CONTRACT_ADDRESS` 已配置
- 市场尚未绑定链上ID

**操作流程**

1. 调用 `POST /onchain/public/markets/create` 创建链上市场
2. 如果返回409（已存在），回退到管理员接口
3. 获取链上市场ID
4. 调用 `POST /admin/markets/{id}/bind_onchain` 绑定

**请求头**

```
X-Service-Token: {CONTRACT_ADDRESS}
```

#### 4.1.4 自适应调度

**调度策略**

使用 `scheduler.adaptive_stream` 实现智能轮询：

- **有比赛进行中**: 15秒轮询一次
- **无比赛**: 降低频率，减少资源消耗
- **比赛即将开始**: 提前增加频率

**回退机制**

如果 scheduler 模块不可用，使用固定15秒轮询
