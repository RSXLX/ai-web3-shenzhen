# Python NBA Data Ingestion Script Requirements & Gap Analysis

## 1. 目标 (Objective)
编写一个独立运行的 Python 脚本，旨在利用 `nba_api` 库自动采集 NBA 相关的 **球队 (Teams)**、**球员 (Players)**、**统计 (Stats)** 和 **赛程 (Schedule)** 数据，并将其清洗、格式化后存入本地 PostgreSQL 数据库。

该脚本将作为 "Ingestion Service" 的核心组件，支持定时任务（Cron Job）运行，确保后端数据库中的体育数据保持最新。

## 2. 脚本功能需求 (Functional Requirements)

### 2.1 模块化设计
脚本应划分为以下独立模块，以便于维护和单独调度：
*   **`ingest_teams.py`**: 负责采集和更新球队基础信息。
*   **`ingest_players.py`**: 负责采集和更新球员阵容及个人基础信息。
*   **`ingest_stats.py`**: 负责采集球队赛季统计数据（如胜率、排名、技术统计）。
*   **`ingest_schedule.py`**: 负责采集历史赛果和未来赛程。
*   **`main.py`**: 统一入口，通过命令行参数（如 `--mode all`, `--mode stats`, `--mode schedule`）控制执行逻辑。

### 2.2 数据库交互
*   使用 `psycopg2` 或 `SQLAlchemy` 连接 PostgreSQL 数据库。
*   实现 **Upsert (Insert on Conflict Update)** 逻辑，避免重复插入，确保数据幂等性。
*   数据写入前需进行清洗，处理 `NULL` 值和类型转换（如百分比转小数）。

### 2.3 错误处理与日志
*   集成 `logging` 模块，记录采集进度、API 响应状态和错误信息。
*   针对 `nba_api` 可能的超时或限流（Rate Limit），实现简单的 **重试机制 (Exponential Backoff)**。

## 3. 数据映射与缺口分析 (Data Mapping & Gap Analysis)

下表对比了前端页面需求（基于 `mockTeamData.ts`）与 `nba_api` 提供的数据能力的匹配情况。

### 3.1 球队信息 (Team Info)

| 前端字段 (Frontend Field) | `nba_api` 来源 (Source Endpoint) | 字段映射/备注 | 缺口状态 (Gap Status) |
| :--- | :--- | :--- | :--- |
| `id` | `static.teams.get_teams()` | `id` | ✅ Covered |
| `name` | `static.teams.get_teams()` | `full_name` | ✅ Covered |
| `shortName` | `static.teams.get_teams()` | `abbreviation` | ✅ Covered |
| `city` | `static.teams.get_teams()` | `city` | ✅ Covered |
| `founded` | `static.teams.get_teams()` | `year_founded` | ✅ Covered |
| `logo` | **无直接 API** | 需使用 CDN 规则拼接: `https://cdn.nba.com/logos/nba/{id}/global/L/logo.svg` | ⚠️ **需拼接 URL** |
| `stadium` | **无直接 API** | 静态数据，API 中较少包含 | ❌ **Missing** (建议建表维护或忽略) |
| `capacity` | **无直接 API** | 静态数据 | ❌ **Missing** |
| `website` | **无直接 API** | 可拼接 `https://www.nba.com/{slug}` | ⚠️ **需拼接** |
| `colors` | **无直接 API** | 静态视觉数据 | ❌ **Missing** (建议前端维护映射表) |
| `achievements` | **无直接 API** | 历史荣誉数据较难获取 | ❌ **Missing** |

**评估**: 核心身份数据完整。缺失的视觉和静态数据（Logo, Colors, Stadium）建议通过 **前端静态配置** 或 **独立补充表** 解决，不影响核心业务逻辑。

### 3.2 球员阵容 (Squad)

| 前端字段 (Frontend Field) | `nba_api` 来源 (Source Endpoint) | 字段映射/备注 | 缺口状态 (Gap Status) |
| :--- | :--- | :--- | :--- |
| `id` | `CommonTeamRoster` | `PLAYER_ID` | ✅ Covered |
| `name` | `CommonTeamRoster` | `PLAYER` | ✅ Covered |
| `position` | `CommonTeamRoster` | `POSITION` | ✅ Covered |
| `jerseyNumber` | `CommonTeamRoster` | `NUM` | ✅ Covered |
| `age` | `CommonTeamRoster` | `AGE` | ✅ Covered |
| `height` | `CommonTeamRoster` | `HEIGHT` | ✅ Covered |
| `weight` | `CommonTeamRoster` | `WEIGHT` | ✅ Covered |
| `nationality` | **无直接 API** | Roster 中通常不含国籍 | ❌ **Missing** (需 `CommonPlayerInfo` 逐个查询，成本高) |
| `marketValue` | **无** | 商业敏感数据 | ❌ **Missing** (无法获取) |
| `contractUntil` | **无** | 合同隐私数据 | ❌ **Missing** (无法获取) |
| `stats` (Goals/Assists) | `PlayerProfile` / `LeagueDashPlayerStats` | 需额外调用统计接口关联 | ⚠️ **需额外调用** |

**评估**: 基础名单完整。**商业数据（身价、合同）无法获取**，建议前端隐藏该字段或显示 "N/A"。国籍和详细统计数据需要额外的 API 调用，建议在 `ingest_players.py` 中分两步走：先拉名单，再批量拉统计。

### 3.3 球队统计与排名 (Team Stats & Standings)

| 前端字段 (Frontend Field) | `nba_api` 来源 (Source Endpoint) | 字段映射/备注 | 缺口状态 (Gap Status) |
| :--- | :--- | :--- | :--- |
| `season` | `TeamInfoCommon` | `SEASON_YEAR` | ✅ Covered |
| `league` | N/A | 固定为 "NBA" | ✅ Covered |
| `position` (Rank) | `TeamInfoCommon` | `CONF_RANK` / `DIV_RANK` | ✅ Covered |
| `wins` / `losses` | `TeamInfoCommon` | `W` / `L` | ✅ Covered |
| `points` | N/A | NBA 不计积分，按胜率 | ⚠️ **概念差异** (用胜场差或胜率代替) |
| `goalsFor` (PTS) | `TeamDashboardByGeneralSplits` | `PTS` | ✅ Covered |
| `goalsAgainst` | `TeamDashboardByGeneralSplits` | `OPP_PTS` (Opponent Dashboard) | ✅ Covered |
| `homeRecord` | `TeamDashboardByGeneralSplits` | `Location="Home"` | ✅ Covered |
| `awayRecord` | `TeamDashboardByGeneralSplits` | `Location="Road"` | ✅ Covered |

**评估**: 数据非常详尽，足以支持甚至超越当前前端的展示需求。

### 3.4 赛程 (Fixtures)

| 前端字段 (Frontend Field) | `nba_api` 来源 (Source Endpoint) | 字段映射/备注 | 缺口状态 (Gap Status) |
| :--- | :--- | :--- | :--- |
| `recentMatches` | `TeamGameLog` | 历史比赛日志 | ✅ Covered |
| `upcomingMatches` | `scoreboard` (仅当日) / 静态 JSON | `data.nba.com` 静态 JSON 或 `Scoreboard` 轮询 | ⚠️ **获取困难** |

**赛程特别说明**: `nba_api` 对**未来赛程**的支持较弱（主要侧重统计）。
*   **解决方案 A**: 使用 `Scoreboard` 接口，按日期循环查询未来 7-30 天的数据（请求量较大）。
*   **解决方案 B**: 使用 `data.nba.com` 的静态 Schedule JSON（如 `http://data.nba.com/data/10s/v2015/json/mobile_teams/nba/2024/league/00_full_schedule.json`），解析一次即可获取全赛季赛程。**推荐方案 B**。

## 4. 资源评估与建议 (Evaluation & Recommendations)

### 4.1 数据充足性评估
*   **核心竞技数据**: **充足 (Sufficient)**。球队、球员、技术统计、排名等核心数据完全满足需求。
*   **商业/静态数据**: **不足 (Insufficient)**。缺少场馆图、球员身价、合同期限等。
*   **赛程数据**: **一般 (Average)**。需要结合非官方标准 Endpoint (静态 JSON) 才能高效获取未来赛程。

### 4.2 建议方案 (Recommendations)

1.  **接受缺失，调整前端**:
    *   在前端隐藏 "Market Value" 和 "Contract Until" 字段，或仅对 Mock 数据展示。
    *   对于 "Stadium" 和 "Colors"，建议在前端维护一个静态配置文件 (`frontend/lib/constants/nba_teams_meta.ts`)，因为这 30 支球队的信息几年才变一次，无需动态采集。

2.  **图片资源处理**:
    *   不要存储图片本身。直接在数据库存储构建好的 CDN URL。
    *   Team Logo: `https://cdn.nba.com/logos/nba/{id}/global/L/logo.svg`
    *   Player Headshot: `https://ak-static.cms.nba.com/wp-content/uploads/headshots/nba/latest/260x190/{id}.png`

3.  **开发优先级**:
    *   **P0**: 编写 `ingest_teams.py` 和 `ingest_players.py` (基础数据)。
    *   **P1**: 编写 `ingest_schedule.py` (使用静态 JSON 方案)。
    *   **P2**: 编写 `ingest_stats.py` (丰富详情页)。

通过实施该脚本，我们可以将现有的 Mock 数据替换为 90% 以上的真实 NBA 数据，剩余的 10%（主要是静态装饰性数据）可以通过低成本的静态配置解决。
