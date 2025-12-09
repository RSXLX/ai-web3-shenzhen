# 后端 ID 字段与接口映射

## 核心术语

- market_id：业务唯一ID，链上交互用；与合约返回的 `marketId` 对齐
- api_match_id：体育赛事API比赛ID（如 NBA `gameId` 的数值），用于业务检索与UI索引
- internal_id：数据库内部主键，`markets.id`；公共上链接口用路径 `{id}` 传此值
- market_address：链上合约地址（由服务令牌提供）
- fixture_id：前端/脚本参数名（字符串），统一作为“比赛ID”传入；后端兼容按 `market_id::TEXT` 或 `api_match_id::TEXT` 查询

## Python 导入脚本字段

- 来源ID提取
  - `gid = gameId`（字符串），`mid_num = 数值化(gid)`，`mid_str = str(mid_num)`
- 写入后端时携带
  - `market_id = mid_num`
  - `api_match_id = mid_num`
  - `home_code = homeId`，`away_code = awayId`
- 日志快照
  - `[id.source] gid=<gid> api_match_id=<mid_num> ...`
  - `[id.snapshot.local] market_id=<mid_str> internal_id=<id> api_match_id=<...> addr=<...>`
  - `[id.snapshot.onchain] internal_id=<id> market_id=<mid_str> onchain_market_id=<链上marketId> api_match_id=<...> addr=<...> contract=<...>`

## 接口与ID对应

- 市场管理
  - `POST /api/v1/markets`
    - 体内：`market_id`（业务ID）、`api_match_id`（赛事ID）
  - `GET /api/v1/markets/{id}`
    - 路径：`{id}` 为业务 `market_id`（数值）
  - `GET /api/v1/markets/raw/by-market-id?market_id=...`
    - 查询：返回原始行（含 `market_id`、`api_match_id`、`market_address` 等）

- 体育实时与折线图
  - `POST /api/v1/sports/live/scores`
    - 体内：`market_id` 或 `fixture_id`（字符串）；后端按 `market_id::TEXT` 或 `api_match_id::TEXT` 匹配写库与SSE广播
  - `POST /api/v1/sports/live/odds`
    - 同上；并写入 `public.odds_ticks(match_id=传入ID字符串)`
  - `GET /api/v1/sports/live/view?market_id=...`
    - 查询：兼容 `market_id` 或 `api_match_id` 字符串
  - `GET /api/v1/odds_ticks/history?market_id=...` / `?match_id=...`
    - 查询：返回 `series[{ts, home, away}]`（数值为 `DOUBLE PRECISION`）
  - `GET /api/v1/odds_ticks/latest?market_id=...`
    - 查询：返回最新一个 `ts/home/away`

- 兼容下单与结算
  - `POST /api/v1/compat/positions`
    - 体内：优先 `fixture_id`（业务 `market_id` 数值），备选 `market_address`
  - `POST /api/v1/compat/markets/resolve`
    - 体内：`fixture_id` 或 `market_address`，解析内部市场并结算
  - `GET /api/v1/compat/positions/by-wallet`
    - 参数：`wallet_address`（必填）、`market_id`（内部 `markets.id`）、`fixture_id`（体育比赛ID → 按 `market_id` 或 `api_match_id` 匹配）

- 公共上链（服务令牌保护）
  - `POST /api/v1/onchain/public/markets/create`
    - 返回：`data.marketId`（链上ID）
  - `POST /api/v1/onchain/public/markets/{internal_id}/bind`
    - 体内：`contract_address`
  - `POST /api/v1/onchain/public/markets/{internal_id}/bind-id`
    - 体内：`onchain_market_id`（链上ID）、`contract_address`
    - 行为：将本地 `markets.market_id` 对齐为链上ID，并写入地址
  - `PUT /api/v1/onchain/public/markets/{internal_id}/status`
    - 路径：内部ID；服务器读取对齐后的 `markets.market_id` 执行链上更新
  - `POST /api/v1/onchain/public/markets/{internal_id}/settle`
    - 路径：内部ID；服务器读取 `markets.market_id` 执行链上结算

## 推荐用法

- 前端/UI：用 `api_match_id` 作为页面主键（fixtureId），避免 `market_id` 在绑定后变更导致查找失败
- 导入脚本：所有实时写入与查询统一使用 `mid_str`（传到后端即为 `match_id`/`fixture_id`），后端已兼容双字段
- 链上交互：仅使用 `markets.market_id`（与合约 `marketId` 对齐）；路径参数用 `internal_id`

## 常见混淆与处理

- 绑定后 `market_id` 被链上ID覆盖 → 体育实时接口已兼容 `api_match_id` 查询；前端建议以 `api_match_id` 作为索引
- 折线图数值为 `0.0` → 历史/最新接口已将 `NUMERIC` 转换为 `DOUBLE PRECISION`
- 钱包持仓过滤不生效 → `by-wallet` 已支持 `fixture_id` 过滤（按 `market_id` 或 `api_match_id`）

## 快速校验示例

- 原始行：`GET /api/v1/markets/raw/by-market-id?market_id=<业务ID>&latest=true&limit=1`
- 折线图历史：`GET /api/v1/odds_ticks/history?market_id=<fixtureId>&limit=200`
- 最新点：`GET /api/v1/odds_ticks/latest?market_id=<fixtureId>`
- 视图：`GET /api/v1/sports/live/view?market_id=<fixtureId>`
- 钱包持仓：`GET /api/v1/compat/positions/by-wallet?wallet_address=<addr>&fixture_id=<api_match_id>`
