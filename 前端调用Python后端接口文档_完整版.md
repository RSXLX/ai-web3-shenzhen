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
    OT: string;                  // 加时战绩
    ThreePTOrLess: string;       // 3分以内比分战绩
    TenPTOrMore: string;         // 10分以上比分战绩
    LongHomeStreak: number;      // 最长主场连胜/连败
    strLongHomeStreak: string;   // 最长主场连胜/连败描述
    LongRoadStreak: number;      // 最长客场连胜/连败
    strLongRoadStreak: string;
    LongWinStreak: number;       // 最长连胜
    LongLossStreak: number;      // 最长连败
    CurrentHomeStreak: number;   // 当前主场连胜/连败
    strCurrentHomeStreak: string;
    CurrentRoadStreak: number;   // 当前客场连胜/连败
    strCurrentRoadStreak: string;
    CurrentStreak: number;       // 当前连胜/连败
    strCurrentStreak: string;
    ConferenceGamesBack: number; // 距联盟第一差距
    DivisionGamesBack: number;   // 距分区第一差距
    ClinchedConference: number;  // 是否锁定联盟席位
    ClinchedDivision: number;    // 是否锁定分区冠军
    ClinchedPlayoffs: number;    // 是否锁定季后赛
    EliminatedConference: number;// 是否被淘汰
    EliminatedDivision: number;
    AheadAtHalf: string;         // 半场领先战绩
    BehindAtHalf: string;        // 半场落后战绩
    TiedAtHalf: string;          // 半场平局战绩
    AheadAtThird: string;        // 三节领先战绩
    BehindAtThird: string;       // 三节落后战绩
    TiedAtThird: string;         // 三节平局战绩
    Score100PTS: string;         // 得分100+战绩
    OppScore100PTS: string;      // 对手得分100+战绩
    OppOver500: string;          // 对阵胜率50%+球队战绩
    LeadInFGPCT: string;         // 投篮命中率领先战绩
    LeadInReb: string;           // 篮板领先战绩
    FewerTurnovers: string;      // 失误更少战绩
    PointsPG: number;            // 场均得分
    OppPointsPG: number;         // 对手场均得分
    DiffPointsPG: number;        // 得分差
    vsEast: string;              // 对东部战绩
    vsAtlantic: string;          // 对大西洋赛区战绩
    vsCentral: string;           // 对中部赛区战绩
    vsSoutheast: string;         // 对东南赛区战绩
    vsWest: string;              // 对西部战绩
    vsNorthwest: string;         // 对西北赛区战绩
    vsPacific: string;           // 对太平洋赛区战绩
    vsSouthwest: string;         // 对西南赛区战绩
    Jan: string;                 // 1月战绩
    Feb: string;                 // 2月战绩
    Mar: string;                 // 3月战绩
    Apr: string;                 // 4月战绩
    May: string;                 // 5月战绩
    Jun: string;                 // 6月战绩
    Jul: string;                 // 7月战绩
    Aug: string;                 // 8月战绩
    Sep: string;                 // 9月战绩
    Oct: string;                 // 10月战绩
    Nov: string;                 // 11月战绩
    Dec: string;                 // 12月战绩
    PreAS: string;               // 全明星前战绩
    PostAS: string;              // 全明星后战绩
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
    FGM: number;                 // 投篮命中
    FGA: number;                 // 投篮出手
    FG_PCT: number;              // 投篮命中率
    FG3M: number;                // 三分命中
    FG3A: number;                // 三分出手
    FG3_PCT: number;             // 三分命中率
    FTM: number;                 // 罚球命中
    FTA: number;                 // 罚球出手
    FT_PCT: number;              // 罚球命中率
    OREB: number;                // 进攻篮板
    DREB: number;                // 防守篮板
    REB: number;                 // 总篮板
    AST: number;                 // 助攻
    STL: number;                 // 抢断
    BLK: number;                 // 盖帽
    TOV: number;                 // 失误
    PF: number;                  // 犯规
    PTS: number;                 // 得分
    PLUS_MINUS: number;          // 正负值
    VIDEO_AVAILABLE: number;     // 是否有视频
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
      GAMECODE: string;
      HOME_TEAM_ID: number;
      VISITOR_TEAM_ID: number;
      SEASON: string;
      LIVE_PERIOD: number;
      LIVE_PC_TIME: string;
      NATL_TV_BROADCASTER_ABBREVIATION: string;
      HOME_TV_BROADCASTER_ABBREVIATION: string;
      AWAY_TV_BROADCASTER_ABBREVIATION: string;
      LIVE_PERIOD_TIME_BCAST: string;
      ARENA_NAME: string;
      WH_STATUS: number;
    }>;
    LineScore: Array<{
      GAME_DATE_EST: string;
      GAME_SEQUENCE: number;
      GAME_ID: string;
      TEAM_ID: number;
      TEAM_ABBREVIATION: string;
      TEAM_CITY_NAME: string;
      TEAM_NAME: string;
      TEAM_WINS_LOSSES: string;
      PTS_QTR1: number;
      PTS_QTR2: number;
      PTS_QTR3: number;
      PTS_QTR4: number;
      PTS_OT1: number;
      PTS_OT2: number;
      PTS_OT3: number;
      PTS_OT4: number;
      PTS_OT5: number;
      PTS_OT6: number;
      PTS_OT7: number;
      PTS_OT8: number;
      PTS_OT9: number;
      PTS_OT10: number;
      PTS: number;
      FG_PCT: number;
      FT_PCT: number;
      FG3_PCT: number;
      AST: number;
      REB: number;
      TOV: number;
    }>;
    SeasonSeries: any[];
    LastMeeting: any[];
    GameInfo: any[];
    OtherStats: any[];
    Officials: any[];
    InactivePlayers: any[];
    GameDate: any[];
    AvailableVideo: any[];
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

**请求体**

无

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

**请求体**

无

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

**请求体**

无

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

**请求体**

无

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

**请求体**

无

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

**查询参数**

无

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

---

### 4.2 同步流程图

```
┌─────────────────────────────────────────────────────────────┐
│                    LiveSyncService                          │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
              ┌─────────────────────────┐
              │  获取今日比赛列表        │
              │  (NBA S3 Bucket)        │
              └─────────────────────────┘
                            │
                            ▼
              ┌─────────────────────────┐
              │  获取赔率数据            │
              │  (nba_api.Odds)         │
              └─────────────────────────┘
                            │
                            ▼
              ┌─────────────────────────┐
              │  遍历每场比赛            │
              └─────────────────────────┘
                            │
        ┌───────────────────┼───────────────────┐
        ▼                   ▼                   ▼
  ┌─────────┐       ┌─────────────┐     ┌─────────────┐
  │ 检查市场 │       │  解析比分   │     │  解析赔率   │
  │ 是否存在 │       │  和状态     │     │  数据       │
  └─────────┘       └─────────────┘     └─────────────┘
        │                   │                   │
        ▼                   ▼                   ▼
  ┌─────────┐       ┌─────────────┐     ┌─────────────┐
  │ 不存在  │       │ 推送到Rust  │     │ 推送到Rust  │
  │ 则创建  │       │ /sports/    │     │ /sports/    │
  │         │       │ live/scores │     │ live/odds   │
  └─────────┘       └─────────────┘     └─────────────┘
        │
        ▼
  ┌─────────┐
  │ 更新状态│
  └─────────┘
        │
        ▼
  ┌─────────────┐
  │ 链上操作?   │
  │ (可选)      │
  └─────────────┘
        │
        ├─ 是 ─▶ ┌─────────────┐
        │        │ 创建链上市场 │
        │        └─────────────┘
        │                │
        │                ▼
        │        ┌─────────────┐
        │        │ 绑定市场ID  │
        │        └─────────────┘
        │
        └─ 否 ─▶ 跳过
```

---

## 五、环境变量配置

### 5.1 必需配置

| 变量名 | 说明 | 示例值 |
|--------|------|--------|
| PORT | 服务端口 | 5005 |
| NEXT_PUBLIC_API_BASE_URL | Rust后端地址 | http://127.0.0.1:8080/api/v1 |
| BACKEND_BASE | Rust后端地址（别名） | http://127.0.0.1:8080/api/v1 |

### 5.2 可选配置

| 变量名 | 说明 | 默认值 |
|--------|------|--------|
| DATABASE_URL | PostgreSQL连接字符串 | - |
| NBA_SCOREBOARD_REMOTE | 远程记分板数据源 | - |
| ADMIN_BEARER_TOKEN | 管理员JWT Token | - |
| CONTRACT_ADDRESS | 合约地址 | - |
| ONCHAIN_ETH_ENABLED | 是否启用链上操作 | false |

### 5.3 完整配置示例

```env
# 服务配置
PORT=5005

# Rust后端
NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:8080/api/v1
BACKEND_BASE=http://127.0.0.1:8080/api/v1

# 数据库
DATABASE_URL=postgresql://user:pass@localhost:5432/kmarket

# NBA数据源
NBA_SCOREBOARD_REMOTE=https://your-remote-source.com/scoreboard

# 认证
ADMIN_BEARER_TOKEN=your_admin_jwt_token

# 链上配置
CONTRACT_ADDRESS=0x1234567890abcdef1234567890abcdef12345678
ONCHAIN_ETH_ENABLED=true
```

---

## 六、数据库表结构

### 6.1 nba_teams

**表说明**: 存储NBA球队信息

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| team_id | INTEGER | PRIMARY KEY | 球队ID |
| full_name | VARCHAR | NOT NULL | 完整名称 |
| abbreviation | VARCHAR(3) | NOT NULL | 缩写 |
| city | VARCHAR | - | 城市 |
| founded_year | INTEGER | - | 成立年份 |
| logo_url | TEXT | - | Logo URL |
| conference | VARCHAR | - | 联盟（East/West） |
| division | VARCHAR | - | 分区 |
| created_at | TIMESTAMP | DEFAULT NOW() | 创建时间 |
| updated_at | TIMESTAMP | DEFAULT NOW() | 更新时间 |

**索引**

- PRIMARY KEY: team_id
- INDEX: abbreviation

---

### 6.2 nba_players

**表说明**: 存储NBA球员信息

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| player_id | INTEGER | PRIMARY KEY | 球员ID |
| team_id | INTEGER | FOREIGN KEY | 所属球队ID |
| full_name | VARCHAR | NOT NULL | 姓名 |
| position | VARCHAR(2) | - | 位置 |
| jersey_number | VARCHAR(3) | - | 球衣号码 |
| age | INTEGER | - | 年龄 |
| height | VARCHAR | - | 身高 |
| weight | VARCHAR | - | 体重 |
| photo_url | TEXT | - | 照片URL |
| active | BOOLEAN | DEFAULT TRUE | 是否活跃 |
| created_at | TIMESTAMP | DEFAULT NOW() | 创建时间 |
| updated_at | TIMESTAMP | DEFAULT NOW() | 更新时间 |

**索引**

- PRIMARY KEY: player_id
- FOREIGN KEY: team_id → nba_teams(team_id)
- INDEX: team_id, active

---

### 6.3 fixtures

**表说明**: 存储比赛赛程信息

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| external_id | VARCHAR | PRIMARY KEY | 外部ID（比赛ID） |
| sport | VARCHAR | NOT NULL | 运动类型（nba） |
| league_name | VARCHAR | NOT NULL | 联赛名称（NBA） |
| season | VARCHAR | NOT NULL | 赛季（如 2024-25） |
| home_team_id | INTEGER | NOT NULL | 主队ID |
| away_team_id | INTEGER | NOT NULL | 客队ID |
| start_time | TIMESTAMP | NOT NULL | 开始时间 |
| status | VARCHAR | NOT NULL | 状态 |
| home_score | INTEGER | - | 主队得分 |
| away_score | INTEGER | - | 客队得分 |
| venue | TEXT | - | 场馆 |
| created_at | TIMESTAMP | DEFAULT NOW() | 创建时间 |
| updated_at | TIMESTAMP | DEFAULT NOW() | 更新时间 |

**索引**

- PRIMARY KEY: external_id
- INDEX: start_time, status
- INDEX: home_team_id, away_team_id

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

#### 7.2.1 记分板数据回退

```
1. NBA_SCOREBOARD_REMOTE（远程源）
   ↓ 失败
2. nba_api scoreboardv2
   ↓ 失败
3. nba_api live scoreboard
   ↓ 失败
4. mock_data.create_mock_scoreboard_data()
```

#### 7.2.2 球队数据回退

```
1. nba_api.stats.static.teams
   ↓ 失败
2. 返回空数组 []
```

#### 7.2.3 比赛详情回退

```
1. nba_api.stats.endpoints.boxscoresummaryv2
   ↓ 失败
2. 返回错误响应 {success: false, message: error}
```

---

## 八、性能优化

### 8.1 请求限流

**NBA API限制**

- 每分钟最多60个请求
- 建议在请求间添加0.5-1秒延迟
- 使用批量操作减少请求次数

**实现方式**

```python
import time

# 在循环中添加延迟
for team in teams:
    process_team(team)
    time.sleep(0.5)  # 延迟0.5秒
```

### 8.2 数据库优化

**批量插入**

使用 `psycopg2.extras.execute_values` 批量插入：

```python
from psycopg2.extras import execute_values

execute_values(cursor, """
    INSERT INTO nba_teams (team_id, full_name, abbreviation)
    VALUES %s
    ON CONFLICT (team_id) DO UPDATE
    SET full_name = EXCLUDED.full_name
""", teams_data)
```

**使用 ON CONFLICT**

避免重复插入，自动更新：

```sql
INSERT INTO nba_teams (...)
VALUES (...)
ON CONFLICT (team_id) DO UPDATE
SET updated_at = CURRENT_TIMESTAMP
```

**定期清理**

```sql
-- 清理6个月前的历史数据
DELETE FROM fixtures
WHERE start_time < NOW() - INTERVAL '6 months'
  AND status = 'Finished';
```

### 8.3 同步服务优化

**自适应调度**

```python
def adaptive_stream(callback):
    while running:
        games = get_live_games()
        if games:
            interval = 15  # 有比赛：15秒
        else:
            interval = 60  # 无比赛：60秒
        
        callback()
        time.sleep(interval)
```

**仅同步进行中的比赛**

```python
def should_sync(game):
    status = game['gameStatusText']
    return 'Q' in status or 'Game' in status
```

**使用连接池**

```python
import requests
from requests.adapters import HTTPAdapter

session = requests.Session()
adapter = HTTPAdapter(pool_connections=10, pool_maxsize=20)
session.mount('http://', adapter)
session.mount('https://', adapter)
```

---

## 九、调用示例

### 9.1 前端调用示例

```typescript
// 获取记分板
const scoreboard = await fetch('http://localhost:5005/nba/scoreboard?date=20241215')
  .then(res => res.json());

console.log(scoreboard.games);

// 获取球队详情
const teamDetails = await fetch('http://localhost:5005/nba/teams/1610612747')
  .then(res => res.json());

console.log(teamDetails.data.info);

// 获取排名
const standings = await fetch('http://localhost:5005/nba/standings')
  .then(res => res.json());

console.log(standings.data);
```

### 9.2 管理端调用示例

```typescript
// 启动同步服务
const startResult = await fetch('http://localhost:5005/admin/sync/start', {
  method: 'POST'
}).then(res => res.json());

console.log(startResult.message);

// 摄取球队数据
const ingestResult = await fetch('http://localhost:5005/admin/ingest/teams', {
  method: 'POST'
}).then(res => res.json());

console.log(ingestResult.message);

// 查询同步状态
const statusResult = await fetch('http://localhost:5005/admin/sync/status')
  .then(res => res.json());

console.log(statusResult.data.running);
```

### 9.3 Python内部调用示例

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
    'status': 'pending',
    'home_name': 'Lakers',
    'away_name': 'Celtics'
}

response = requests.post(
    'http://localhost:8080/api/v1/markets',
    json=payload,
    timeout=5
)

print(response.json())

# 推送实时比分
scores_payload = {
    'market_id': '123',
    'home': 98,
    'away': 102,
    'ts': int(time.time() * 1000),
    'period': 4,
    'clock_seconds': 0
}

requests.post(
    'http://localhost:8080/api/v1/sports/live/scores',
    json=scores_payload,
    timeout=5
)
```

---

## 十、注意事项

### 10.1 NBA API限制

**频率限制**

- 每分钟最多60个请求
- 过快请求会被封禁IP
- 建议使用缓存和批量操作

**数据延迟**

- 官方数据有1-3秒延迟
- 关键操作需要轮询确认
- 不适合超高频交易场景

**数据可用性**

- 赛季期间数据最完整
- 休赛期部分接口可能返回空数据
- 需要准备mock数据作为回退

### 10.2 时区处理

**NBA API时区**

- 返回的时间为UTC
- 前端需要转换为本地时区
- 使用 ISO 8601 格式传输

**示例**

```python
# Python: UTC转本地
from datetime import datetime
import pytz

utc_time = datetime.fromisoformat('2024-12-15T19:00:00Z')
local_tz = pytz.timezone('America/Los_Angeles')
local_time = utc_time.astimezone(local_tz)
```

```typescript
// TypeScript: UTC转本地
const utcTime = new Date('2024-12-15T19:00:00Z');
const localTime = utcTime.toLocaleString('zh-CN', {
  timeZone: 'Asia/Shanghai'
});
```

### 10.3 链上操作注意事项

**启用条件**

1. 设置 `ONCHAIN_ETH_ENABLED=true`
2. 配置 `CONTRACT_ADDRESS`
3. 配置 `ADMIN_BEARER_TOKEN`（如果使用管理员接口）

**Gas费用**

- 创建市场需要消耗Gas
- 建议设置合理的 gas_limit 和 max_gas_price
- 监控Gas价格，避免高峰期操作

**重复创建**

- 服务会检查是否已存在相同市场
- 使用队伍名称+开赛时间（±2小时）判断
- 返回409状态码表示已存在

### 10.4 服务依赖

**必需服务**

1. **Rust后端**: 必须正常运行
   - 用于存储市场数据
   - 接收实时比分和赔率推送

2. **PostgreSQL**: 推荐使用
   - 存储球队、球员、赛程数据
   - 不配置则无法使用数据摄取功能

3. **NBA API**: 外部依赖
   - 数据来源
   - 不可用时使用mock数据

**可选服务**

1. **scheduler模块**: 自适应调度
   - 不可用时使用固定间隔

2. **远程记分板源**: 数据加速
   - 配置 NBA_SCOREBOARD_REMOTE

---

## 十一、故障排查

### 11.1 服务无法启动

**检查项**

1. 端口是否被占用
   ```bash
   lsof -i :5005
   ```

2. Python依赖是否安装
   ```bash
   pip install -r requirements.txt
   ```

3. 环境变量是否配置
   ```bash
   echo $NEXT_PUBLIC_API_BASE_URL
   ```

### 11.2 数据摄取失败

**可能原因**

1. DATABASE_URL未配置或错误
2. psycopg2未安装
3. NBA API限流

**解决方案**

```bash
# 检查数据库连接
psql $DATABASE_URL -c "SELECT 1"

# 安装psycopg2
pip install psycopg2-binary

# 添加延迟避免限流
# 修改代码中的 time.sleep(0.5)
```

### 11.3 同步服务异常

**检查项**

1. Rust后端是否运行
   ```bash
   curl http://localhost:8080/api/v1/health
   ```

2. 查看日志
   ```bash
   # 日志会输出到stdout
   python app.py
   ```

3. 检查同步状态
   ```bash
   curl http://localhost:5005/admin/sync/status
   ```

---

**文档版本**: 2.0  
**更新时间**: 2025-12-15  
**维护者**: KMarket开发团队
