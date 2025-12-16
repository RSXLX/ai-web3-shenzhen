# 体育博彩页面球队详情数据接入需求分析

本需求分析旨在详细阐述如何将Sportbetting页面的球队详情数据从前端Mock数据迁移至后端管理，并接入外部API进行数据同步。

## 1. 现状分析

### 前端现状
*   **数据源**：目前使用静态Mock数据文件 (`mockTeamData.ts`, `mockTeamsAPI.ts`)。
*   **数据结构**：结构较为复杂，包含：
    *   球队基本信息（Logo、成立年份、球场等）。
    *   球员列表（含详细统计数据）。
    *   球队统计（赛季数据、主客场战绩）。
    *   近期比赛结果。
    *   未来赛程安排。
    *   联赛排名积分榜。
*   **多体育类型**：支持足球、篮球、美式足球等多种运动，数据结构略有差异（如篮球关注得分/篮板，足球关注进球/助攻）。

### 后端现状
*   **技术栈**：Rust (Actix-web + SQLx) + PostgreSQL。
*   **现有数据**：目前仅有简单的 `nba_teams` 和 `nba_players` 表，且字段较少，主要用于演示，无法支撑前端完整详情页的展示需求。
*   **接口缺失**：缺乏通用的球队详情聚合接口。

## 2. 总体架构设计

采用 **"外部API -> 后端采集与存储 -> 后端API -> 前端展示"** 的标准数据流架构。

### 2.1 数据源选型 (External API)
建议接入 **API-Football (Sports)** 或 **TheSportsDB**。
*   **理由**：覆盖足球、篮球、美式足球等多项运动，提供一站式的数据服务。
*   **核心数据点**：
    *   `Team Info`: Logo, Founded Year, Stadium, Capacity, Website.
    *   `Squad`: Player names, positions, stats.
    *   `Fixtures`: Last 5 matches, Next 3 matches.
    *   `Standings`: League position, points, form.

#### 2.1.1 NBA 数据源特化 (nba_api)
针对 NBA 数据，可以直接利用 Python 的 `nba_api` 库（基于 stats.nba.com）获取详尽数据，无需额外付费。推荐采用 Python 编写独立的 Data Ingestion Service 或 Script 来处理这部分数据。

*   **Teams (球队列表)**:
    *   来源: `nba_api.stats.static.teams`
    *   方法: `get_teams()`
    *   数据: Team ID, Full Name, Abbreviation, City, Founded Year 等。

*   **Team Info & Standings (球队详情与排名)**:
    *   来源: `nba_api.stats.endpoints.teaminfocommon`
    *   Endpoint: `TeamInfoCommon`
    *   数据: Conference, Division, W-L Record, PCT, Conf Rank, Div Rank 等。

*   **Squad (阵容)**:
    *   来源: `nba_api.stats.endpoints.commonteamroster`
    *   Endpoint: `CommonTeamRoster`
    *   数据: Player Name, Number, Position, Height, Weight, Age, School 等。

*   **Team Stats (球队统计)**:
    *   来源: `nba_api.stats.endpoints.teamdashboardbygeneralsplits`
    *   Endpoint: `TeamDashboardByGeneralSplits`
    *   数据: GP, W, L, Win%, FG%, 3P%, PTS, REB, AST, TOV, STL, BLK 等详细赛季数据。

*   **Fixtures (赛程赛果)**:
    *   **历史赛果**: `nba_api.stats.endpoints.teamgamelog.TeamGameLog`
    *   **实时/当日比赛**: `nba_api.live.nba.endpoints.scoreboard.ScoreBoard`

### 2.2 数据库设计 (Database Schema)
需要创建或扩展以下表以支持通用体育数据存储（利用 JSONB 存储差异化数据）：

#### 1. `teams` (球队表)
| 字段名 | 类型 | 说明 |
| :--- | :--- | :--- |
| `id` | SERIAL (PK) | 内部ID |
| `sport` | VARCHAR | 运动类型 (soccer, basketball) |
| `external_id` | VARCHAR | 外部API ID |
| `name` | VARCHAR | 球队名称 |
| `logo_url` | VARCHAR | Logo链接 |
| `founded_year` | INTEGER | 成立年份 |
| `venue_name` | VARCHAR | 场馆名称 |
| `venue_capacity` | INTEGER | 场馆容量 |
| `city` | VARCHAR | 城市 |
| `country` | VARCHAR | 国家 |
| `meta_data` | JSONB | 存储额外信息 (colors, website等) |

#### 2. `players` (球员表)
| 字段名 | 类型 | 说明 |
| :--- | :--- | :--- |
| `id` | SERIAL (PK) | 内部ID |
| `team_id` | INTEGER (FK) | 关联球队 |
| `external_id` | VARCHAR | 外部API ID |
| `name` | VARCHAR | 球员姓名 |
| `position` | VARCHAR | 位置 |
| `jersey_number` | INTEGER | 球衣号码 |
| `age` | INTEGER | 年龄 |
| `nationality` | VARCHAR | 国籍 |
| `photo_url` | VARCHAR | 头像链接 |
| `stats` | JSONB | 赛季统计数据 (动态字段) |

#### 3. `team_stats` (球队统计表)
| 字段名 | 类型 | 说明 |
| :--- | :--- | :--- |
| `id` | SERIAL (PK) | 内部ID |
| `team_id` | INTEGER (FK) | 关联球队 |
| `season` | VARCHAR | 赛季 (e.g., '2023-2024') |
| `league_name` | VARCHAR | 联赛名称 |
| `rank` | INTEGER | 排名 |
| `points` | INTEGER | 积分 |
| `matches_played` | INTEGER | 场次 |
| `form` | VARCHAR | 近况 (e.g., "WWDLW") |
| `details` | JSONB | 详细统计 (主客场胜负、进失球等) |

#### 4. `fixtures` (赛程/赛果表)
| 字段名 | 类型 | 说明 |
| :--- | :--- | :--- |
| `id` | SERIAL (PK) | 内部ID |
| `external_id` | VARCHAR | 外部API ID |
| `sport` | VARCHAR | 运动类型 |
| `league_name` | VARCHAR | 联赛名称 |
| `season` | VARCHAR | 赛季 |
| `home_team_id` | INTEGER (FK) | 主队ID |
| `away_team_id` | INTEGER (FK) | 客队ID |
| `start_time` | TIMESTAMP | 比赛时间 |
| `status` | VARCHAR | 状态 (Scheduled, Finished) |
| `home_score` | INTEGER | 主队得分 |
| `away_score` | INTEGER | 客队得分 |

### 2.3 后端接口设计 (Backend API)
在 `src/routes/sports.rs` 中新增以下接口：

*   **GET /api/sports/teams/{id}**
    *   **功能**：获取球队详情概览。
    *   **返回**：球队基本信息 + 赛季统计数据 (对应前端 `TeamDetails.info` 和 `TeamDetails.stats`)。

*   **GET /api/sports/teams/{id}/players**
    *   **功能**：获取球队阵容。
    *   **返回**：球员列表 (对应前端 `TeamDetails.players`)。

*   **GET /api/sports/teams/{id}/matches**
    *   **功能**：获取赛程赛果。
    *   **参数**：`type=recent` (近期) 或 `type=upcoming` (未来)。
    *   **返回**：比赛列表 (对应前端 `TeamDetails.recentMatches` 和 `TeamDetails.upcomingMatches`)。

### 2.4 数据同步机制 (Ingestion Service)
由于外部API调用通常有速率限制且数据更新频率不同，建议采用 **定时任务 (Cron/Scheduler)** 模式：

1.  **基础数据 (Teams/Players)**：
    *   **频率**：低频 (每周/每月)。
    *   **策略**：全量更新或手动触发。
2.  **动态数据 (Fixtures/Stats)**：
    *   **频率**：高频 (每日/每小时)。
    *   **策略**：增量更新，比赛进行期间可提高频率。

## 3. 实施步骤规划

### 第一阶段：数据库迁移
1.  编写 SQL Migration 脚本，创建上述数据库表。
2.  确保索引优化，特别是在 `team_id` 和 `start_time` 字段上。

### 第二阶段：后端逻辑实现
1.  定义 Rust Structs (`models/sports.rs`)。
2.  实现 `repository` 层的数据增删改查。
3.  实现 API Handler 并注册路由。

### 第三阶段：数据采集脚本
1.  编写 Rust Binary (`src/bin/ingest_sports_data.rs`)。
2.  集成外部API Client。
3.  实现数据清洗与入库逻辑。

### 第四阶段：前端对接
1.  新建 `fronted/lib/api/sports.ts` 封装API调用。
2.  重构 `TeamDetailsSection.tsx`，移除 Mock 数据，接入真实 API。
3.  处理 Loading 和 Error UI 状态。

## 4. 关键点与风险

*   **API 成本与限流**：需确认外部API的免费额度，必要时增加后端 Redis 缓存，减少对外部API的直接透传调用。
*   **数据一致性**：比赛结束后，需及时更新比分和统计数据，确保用户看到的结果是准确的。
*   **多体育类型兼容**：前端组件需根据 `sport` 类型动态展示不同字段（如篮球显示得分，足球显示进球），后端存储使用 JSONB 提供了灵活性，但也要求前端做好类型守卫 (Type Guard)。
