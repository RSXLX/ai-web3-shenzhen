# KMarket 数据库结构文档

## 概述

### 技术栈

| 组件 | 技术选型 |
|------|----------|
| 数据库 | PostgreSQL |
| 后端 | Rust (Actix-web) |
| ORM/驱动 | sqlx (类型安全的原生 SQL) |
| 迁移管理 | 手动 SQL 迁移脚本 |

> [!IMPORTANT]
> **KMarket 未使用 Prisma**。项目采用 Rust + sqlx + 原生 SQL 迁移的方式管理数据库。如需使用 Prisma，需要重构数据访问层并创建对应的 `schema.prisma` 文件。

---

## 核心业务表

### 1. users - 用户表

存储平台用户信息，支持钱包地址登录和社交账号关联。

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| id | BIGSERIAL | PK | 自增主键 |
| address | VARCHAR | UNIQUE, NOT NULL | 钱包地址（规范化为小写） |
| username | VARCHAR | NULL | 用户名 |
| email | VARCHAR | NULL | 邮箱 |
| password_hash | VARCHAR | NULL | 密码哈希 |
| salt | VARCHAR | NULL | 密码盐值 |
| status | VARCHAR | DEFAULT 'active' | 账户状态 |
| version | INT | DEFAULT 1 | 乐观锁版本号 |
| twitter_username | VARCHAR | NULL | Twitter 用户名 |
| social_connections | JSONB | NULL | 社交账号关联信息 |
| total_pnl | NUMERIC | NULL | 累计盈亏 |
| created_at | TIMESTAMPTZ | DEFAULT NOW() | 创建时间 |
| updated_at | TIMESTAMPTZ | DEFAULT NOW() | 更新时间 |

---

### 2. markets - 市场/赛事表

存储体育赛事信息，是平台核心业务实体。

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| id | BIGSERIAL | PK | 自增主键 |
| market_id | BIGINT | UNIQUE, NOT NULL | 业务市场ID |
| title | VARCHAR | NOT NULL | 市场标题 |
| description | TEXT | NULL | 市场描述 |
| option_a | VARCHAR | NOT NULL | 选项A（主队） |
| option_b | VARCHAR | NOT NULL | 选项B（客队） |
| home_name | VARCHAR | NULL | 主队名称 |
| away_name | VARCHAR | NULL | 客队名称 |
| home_code | INT | NULL | 主队代码 |
| away_code | INT | NULL | 客队代码 |
| home_tricode | VARCHAR | NULL | 主队三字码 |
| away_tricode | VARCHAR | NULL | 客队三字码 |
| league | VARCHAR | NULL | 联赛名称 |
| api_match_id | BIGINT | NULL | 外部API比赛ID |
| market_address | VARCHAR | NULL | 链上市场地址 |
| start_time | TIMESTAMPTZ | NOT NULL | 开始时间 |
| end_time | TIMESTAMPTZ | NOT NULL | 结束时间 |
| close_time | TIMESTAMPTZ | NULL | 关闭时间 |
| status | market_status | ENUM | 状态枚举 |
| state | INT | NULL | 状态码 (1=Open, 2=Closed, 3=Resolved, 4=Canceled) |
| result | INT | DEFAULT 0 | 结果 (0=None, 1=Home, 2=Away) |
| winning_option | SMALLINT | NULL | 获胜选项 |
| odds_home_bps | INT | NULL | 主队赔率（基点） |
| odds_away_bps | INT | NULL | 客队赔率（基点） |
| max_exposure | NUMERIC | NULL | 最大风险敞口 |
| current_exposure | NUMERIC | DEFAULT 0 | 当前风险敞口 |
| total_volume | NUMERIC | DEFAULT 0 | 总交易量 |
| total_bets | BIGINT | DEFAULT 0 | 总下注数 |
| game_status_text | VARCHAR | NULL | 比赛状态文本 |
| period | INT | NULL | 当前节次 |
| clock_seconds | INT | NULL | 比赛时钟秒数 |
| is_neutral | BOOLEAN | NULL | 是否中立场 |
| leaders | JSONB | NULL | 球员数据统计 |
| periods | JSONB | NULL | 各节比分详情 |
| version | INT | DEFAULT 1 | 乐观锁版本号 |
| created_at | TIMESTAMPTZ | DEFAULT NOW() | 创建时间 |
| updated_at | TIMESTAMPTZ | DEFAULT NOW() | 更新时间 |
| resolved_at | TIMESTAMPTZ | NULL | 结算时间 |

**状态枚举 (market_status)**:
- `pending` - 待激活
- `active` - 进行中
- `closed` - 已关闭
- `settled` - 已结算
- `cancelled` - 已取消

---

### 3. orders - 订单表

存储用户下注订单，支持市价单和限价单。

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| id | BIGSERIAL | PK | 自增主键 |
| order_id | BIGINT | UNIQUE, NOT NULL | 业务订单ID |
| user_id | BIGINT | FK → users.id | 用户ID |
| market_id | BIGINT | FK → markets.id | 市场ID |
| amount | NUMERIC | NOT NULL | 下注金额 |
| odds | NUMERIC | NOT NULL | 成交赔率 |
| option | SMALLINT | NOT NULL | 选项 (0=A, 1=B) |
| status | order_status | ENUM | 订单状态 |
| signature | VARCHAR | NULL | 交易签名 |
| onchain_status | VARCHAR | NULL | 链上状态 |
| order_type | VARCHAR(20) | DEFAULT 'market' | 订单类型 (market/limit) |
| submitted_odds | NUMERIC(10,4) | NULL | 用户提交的赔率 |
| validated_odds | NUMERIC(10,4) | NULL | 服务端验证赔率 |
| odds_tick_id | BIGINT | NULL | 关联赔率记录ID |
| odds_tick_ts | TIMESTAMPTZ | NULL | 赔率时间戳 |
| limit_odds | NUMERIC(10,4) | NULL | 限价单目标赔率 |
| limit_expires_at | TIMESTAMPTZ | NULL | 限价单过期时间 |
| filled_at | TIMESTAMPTZ | NULL | 成交时间 |
| close_price | NUMERIC | NULL | 平仓价格 |
| close_pnl | NUMERIC | NULL | 平仓盈亏 |
| closed_at | TIMESTAMPTZ | NULL | 平仓时间 |
| liquidated_at | TIMESTAMPTZ | NULL | 强平时间 |
| liquidation_price | NUMERIC | NULL | 强平价格 |
| liquidation_reason | VARCHAR | NULL | 强平原因 |
| version | INT | DEFAULT 1 | 乐观锁版本号 |
| created_at | TIMESTAMPTZ | DEFAULT NOW() | 创建时间 |
| updated_at | TIMESTAMPTZ | DEFAULT NOW() | 更新时间 |

**状态枚举 (order_status)**:
- `placed` - 已下单
- `cancelled` - 已取消
- `settled` - 已结算
- `liquidated` - 已强平

---

### 4. odds_ticks - 赔率时序数据表

存储来自 TheRundown 等数据源的实时赔率变动。

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| id | BIGSERIAL | PK | 自增主键 |
| match_id | TEXT | NOT NULL | 比赛ID |
| ts | TIMESTAMPTZ | NOT NULL | 时间戳 |
| source | VARCHAR | NULL | 数据源 |
| home_odds | NUMERIC(10,2) | NULL | 主队赔率 |
| away_odds | NUMERIC(10,2) | NULL | 客队赔率 |
| draw_odds | NUMERIC(10,2) | NULL | 平局赔率 |
| liquidation | NUMERIC(10,2) | NULL | 强平价 |
| affiliate_id | INT | NULL | 博彩公司ID |
| affiliate_name | TEXT | NULL | 博彩公司名称 |
| american_home | INT | NULL | 主队美式赔率 |
| american_away | INT | NULL | 客队美式赔率 |
| line_status | TEXT | DEFAULT 'active' | 盘口状态 |
| spread_home | NUMERIC(4,1) | NULL | 主队让分 |
| spread_away | NUMERIC(4,1) | NULL | 客队让分 |
| spread_home_odds | NUMERIC(10,2) | NULL | 主队让分赔率 |
| spread_away_odds | NUMERIC(10,2) | NULL | 客队让分赔率 |
| total_over | NUMERIC(5,1) | NULL | 大分线 |
| total_under | NUMERIC(5,1) | NULL | 小分线 |
| total_over_odds | NUMERIC(10,2) | NULL | 大分赔率 |
| total_under_odds | NUMERIC(10,2) | NULL | 小分赔率 |
| is_opening | BOOLEAN | DEFAULT false | 是否开盘赔率 |
| meta | JSONB | NULL | 元数据 |
| created_at | TIMESTAMPTZ | DEFAULT NOW() | 创建时间 |

---

## 审计与日志表

### 5. order_audits - 订单审计日志

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| id | BIGSERIAL | PK | 自增主键 |
| order_id | BIGINT | NOT NULL | 订单业务ID |
| action | VARCHAR | NOT NULL | 操作类型 (created/cancelled/settled) |
| detail | JSONB | NOT NULL | 详情数据 |
| created_at | TIMESTAMPTZ | DEFAULT NOW() | 创建时间 |

### 6. audit_logs - 系统审计日志

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| id | BIGSERIAL | PK | 自增主键 |
| action | VARCHAR | NOT NULL | 操作类型 |
| resource | VARCHAR | NOT NULL | 资源类型 |
| resource_id | BIGINT | NOT NULL | 资源ID |
| payload_json | JSONB | NULL | 负载数据 |
| created_at | TIMESTAMPTZ | DEFAULT NOW() | 创建时间 |

---

## 支付与奖励表

### 7. payout_claims - 订单奖励领取队列

用于异步处理链上 mint 操作，解决同步等待超时问题。

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| id | BIGSERIAL | PK | 自增主键 |
| order_id | BIGINT | FK → orders.id, UNIQUE | 订单ID |
| user_address | TEXT | NOT NULL | 用户钱包地址 |
| amount_wei | TEXT | NOT NULL | 金额（wei，字符串避免精度丢失） |
| status | TEXT | DEFAULT 'pending' | 状态 (pending/processing/succeeded/failed) |
| tx_hash | TEXT | NULL | 交易哈希 |
| error | TEXT | NULL | 错误信息 |
| created_at | TIMESTAMPTZ | DEFAULT NOW() | 创建时间 |
| updated_at | TIMESTAMPTZ | DEFAULT NOW() | 更新时间 |

### 8. daily_checkins - 每日签到

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| id | BIGSERIAL | PK | 自增主键 |
| address | VARCHAR | NOT NULL | 钱包地址 |
| date_utc | DATE | NOT NULL | 签到日期 |
| status | VARCHAR | DEFAULT 'checked' | 签到状态 |
| created_at | TIMESTAMPTZ | DEFAULT NOW() | 创建时间 |
| updated_at | TIMESTAMPTZ | NULL | 更新时间 |

**约束**: UNIQUE(address, date_utc)

### 9. claims - 奖励领取记录

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| id | BIGSERIAL | PK | 自增主键 |
| checkin_id | BIGINT | FK → daily_checkins.id | 签到ID |
| address | VARCHAR | NOT NULL | 钱包地址 |
| amount_wei | NUMERIC | NOT NULL | 金额（wei） |
| network | VARCHAR | NOT NULL | 网络类型 |
| status | VARCHAR | DEFAULT 'pending' | 状态 |
| tx_hash | VARCHAR | NULL | 交易哈希 |
| error | TEXT | NULL | 错误信息 |
| claim_date_utc | DATE | NULL | 领取日期 |
| created_at | TIMESTAMPTZ | DEFAULT NOW() | 创建时间 |
| updated_at | TIMESTAMPTZ | NULL | 更新时间 |

**约束**: UNIQUE(address, claim_date_utc)

---

## NBA 数据表

### 10. nba_teams - NBA 球队

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| team_id | BIGINT | PK | 球队ID |
| full_name | VARCHAR(100) | NOT NULL | 全名 |
| abbreviation | VARCHAR(10) | NOT NULL | 缩写 |
| city | VARCHAR(100) | NULL | 城市 |
| founded_year | INT | NULL | 成立年份 |
| logo_url | VARCHAR(255) | NULL | Logo URL |
| conference | VARCHAR(50) | NULL | 分区 |
| division | VARCHAR(50) | NULL | 赛区 |
| updated_at | TIMESTAMPTZ | DEFAULT NOW() | 更新时间 |

### 11. nba_players - NBA 球员

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| player_id | BIGINT | PK | 球员ID |
| team_id | BIGINT | FK → nba_teams.team_id | 球队ID |
| full_name | VARCHAR(100) | NOT NULL | 全名 |
| position | VARCHAR(50) | NULL | 位置 |
| jersey_number | VARCHAR(10) | NULL | 球衣号码 |
| age | INT | NULL | 年龄 |
| height | VARCHAR(20) | NULL | 身高 |
| weight | VARCHAR(20) | NULL | 体重 |
| photo_url | VARCHAR(255) | NULL | 头像 URL |
| active | BOOLEAN | DEFAULT true | 是否活跃 |
| updated_at | TIMESTAMPTZ | DEFAULT NOW() | 更新时间 |

### 12. fixtures - 赛程表

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| external_id | VARCHAR(50) | PK | 外部赛事ID |
| sport | VARCHAR(20) | NOT NULL | 体育类型 |
| league_name | VARCHAR(50) | NOT NULL | 联赛名称 |
| season | VARCHAR(20) | NULL | 赛季 |
| home_team_id | BIGINT | FK → nba_teams.team_id | 主队ID |
| away_team_id | BIGINT | FK → nba_teams.team_id | 客队ID |
| start_time | TIMESTAMPTZ | NOT NULL | 开始时间 |
| status | VARCHAR(20) | DEFAULT 'Scheduled' | 状态 |
| home_score | INT | NULL | 主队得分 |
| away_score | INT | NULL | 客队得分 |
| venue | VARCHAR(100) | NULL | 场馆 |
| updated_at | TIMESTAMPTZ | DEFAULT NOW() | 更新时间 |

### 13. match_events - 比赛事件

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| id | BIGSERIAL | PK | 自增主键 |
| match_id | TEXT | NOT NULL | 比赛ID |
| ts | TIMESTAMPTZ | DEFAULT NOW() | 时间戳 |
| period | INT | NULL | 节次 |
| clock_seconds | INT | NULL | 时钟秒数 |
| event_type | VARCHAR(50) | NOT NULL | 事件类型 (GOAL/PERIOD_START/CARD等) |
| home_score | INT | NULL | 主队得分 |
| away_score | INT | NULL | 客队得分 |
| details | JSONB | NULL | 详情（球员、牌类型等） |
| created_at | TIMESTAMPTZ | DEFAULT NOW() | 创建时间 |

---

## 表关系图

```mermaid
erDiagram
    users ||--o{ orders : places
    markets ||--o{ orders : contains
    orders ||--o| payout_claims : has
    orders ||--o{ order_audits : logs
    daily_checkins ||--o{ claims : triggers
    nba_teams ||--o{ nba_players : has
    nba_teams ||--o{ fixtures : home_team
    nba_teams ||--o{ fixtures : away_team
    markets }o--|| odds_ticks : references
    
    users {
        bigint id PK
        varchar address UK
        varchar username
        varchar status
    }
    
    markets {
        bigint id PK
        bigint market_id UK
        varchar title
        market_status status
        bigint api_match_id
    }
    
    orders {
        bigint id PK
        bigint order_id UK
        bigint user_id FK
        bigint market_id FK
        order_status status
    }
    
    payout_claims {
        bigint id PK
        bigint order_id FK_UK
        text status
        text tx_hash
    }
```

---

## 是否可以使用 Prisma？

### 当前状态

KMarket 后端使用 **Rust + sqlx** 实现，这是一种类型安全的原生 SQL 方案。迁移通过手动 SQL 脚本管理，存放在 `apps/backend/migrations/` 目录。

### 迁移到 Prisma 的可行性

| 方面 | 评估 |
|------|------|
| **技术兼容性** | ⚠️ Prisma 原生支持 Node.js/TypeScript，Rust 需要使用非官方的 `prisma-client-rust` |
| **数据库兼容** | ✅ Prisma 完全支持 PostgreSQL |
| **迁移复杂度** | ⚠️ 需要从现有表结构反向生成 schema.prisma |
| **团队熟悉度** | 取决于团队技术栈 |

### 建议方案

1. **如需在 Rust 中继续使用**：推荐保持 sqlx，或考虑 [prisma-client-rust](https://github.com/Brendonovich/prisma-client-rust)
2. **如计划迁移到 Node.js**：可以使用 `prisma db pull` 从现有数据库反向生成 schema
3. **混合架构**：前端/管理后台使用 Prisma，核心交易引擎保持 Rust + sqlx

### Prisma 迁移示例

如需要为现有数据库生成 Prisma schema：

```bash
# 初始化 Prisma
npx prisma init

# 从现有数据库反向生成 schema
npx prisma db pull

# 生成 Prisma Client
npx prisma generate
```

---

## 文件位置索引

| 类型 | 路径 |
|------|------|
| SQL 迁移脚本 | `apps/backend/migrations/` |
| Rust 模型定义 | `apps/backend/src/models/` |
| Repository 层 | `apps/backend/src/repository/` |
| 旧版 Schema（参考） | `abandon/fronted/lib/database/schema.sql` |
