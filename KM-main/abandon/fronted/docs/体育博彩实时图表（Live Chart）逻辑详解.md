# 体育博彩实时图表（Live Chart）逻辑详解

## 总览
- 目的：在体育博彩页面中以分钟轴折线展示实时赔率变化，并配合当前赔率柱状图与清算参考线，帮助用户理解走势与决策下注。
- 范围：前端组件、核心业务 Hook、SSE 与轮询数据链路、后端 API 以及曲线生成与渲染逻辑。

## 组件结构
- 实时折线图：<mcfile name="LiveOddsChart.tsx" path="c:\Users\94447\Desktop\crypto\doc\KMarket\KM-main\fronted\components\sports\LiveOddsChart.tsx"></mcfile>
- 当前赔率柱状图：<mcfile name="OddsChart.tsx" path="c:\Users\94447\Desktop\crypto\doc\KMarket\KM-main\fronted\components\sports\OddsChart.tsx"></mcfile>
- 头部实时赛况条（期数/时钟/比分）：<mcfile name="LiveMatchTicker.tsx" path="c:\Users\94447\Desktop\crypto\doc\KMarket\KM-main\fronted\components\sports\LiveMatchTicker.tsx"></mcfile>
- 页面整合（含下注面板）：<mcfile name="SportsBettingPageClient.optimized.tsx" path="c:\Users\94447\Desktop\crypto\doc\KMarket\KM-main\fronted\components\sports\SportsBettingPageClient.optimized.tsx"></mcfile>

## 前端状态与业务逻辑
- 核心 Hook：<mcfile name="useSportsBetting.ts" path="c:\Users\94447\Desktop\crypto\doc\KMarket\KM-main\fronted\hooks\useSportsBetting.ts"></mcfile> <mcsymbol name="useSportsBetting" filename="useSportsBetting.ts" path="c:\Users\94447\Desktop\crypto\doc\KMarket\KM-main\fronted\hooks\useSportsBetting.ts" startline="57" type="function"></mcsymbol>
  - 初始化数据结构：`MatchData`、`SportsOdds`、`SportsWager`、`LivePoint`、`BetRecord`。
  - 初次加载赛程：<mcsymbol name="loadFixtureById" filename="useSportsBetting.ts" path="c:\Users\94447\Desktop\crypto\doc\KMarket\KM-main\fronted\hooks\useSportsBetting.ts" startline="225" type="function"></mcsymbol> 从 `/api/v1/markets/raw/by-market-id` 获取基础信息、初始/实时赔率、队伍与比分，并计算清算基准。
  - 历史曲线加载：在 `matchId` 就绪后请求 `/api/v1/sports/history/odds?fixture_id=...&bucket=1s` 映射为 `liveSeries`（时间戳与 home/away 赔率）。
  - SSE 实时消费：当 `isLive && useSse` 时订阅直播流，将 `scores/odds` 事件更新到 `matchData` 与 `liveSeries`。
  - 轮询视图：定时请求 `/api/v1/markets/raw/by-market-id` 与 `/api/v1/sports/history/odds` 同步 UI，含去抖与追加节制策略。
  - 下注计算：`updateMultiplier`、`updateWagerAmount`、`selectTeam` 驱动 `payout` 动态更新。

## 实时数据链路
- SSE 客户端封装：<mcfile name="liveClient.ts" path="c:\Users\94447\Desktop\crypto\doc\KMarket\KM-main\fronted\lib\sports\liveClient.ts"></mcfile> <mcsymbol name="subscribeFixtureStream" filename="liveClient.ts" path="c:\Users\94447\Desktop\crypto\doc\KMarket\KM-main\fronted\lib\sports\liveClient.ts" startline="7" type="function"></mcsymbol>
  - 连接目标：`GET /api/v1/sports/live/stream?market_id=...`，支持 token 拼接与断线指数退避重连。
  - 消息格式：`kind` 为 `scores`、`odds` 或 `event:period/clock`。
- 头部赛况 Hook：<mcfile name="useLiveSSE.ts" path="c:\Users\94447\Desktop\crypto\doc\KMarket\KM-main\fronted\hooks\useLiveSSE.ts"></mcfile>
  - 解析 `period`、`clockText/clockSecs`、`status`、`homeScore/awayScore` 并驱动 <mcfile name="LiveMatchTicker.tsx" path="c:\Users\94447\Desktop\crypto\doc\KMarket\KM-main\fronted\components\sports\LiveMatchTicker.tsx"></mcfile> 展示。

## 后端接口（Actix）
- SSE 流路由：<mcfile name="sports_live.rs" path="c:\Users\94447\Desktop\crypto\doc\KMarket\KM-main\kmarket-backend\src\routes\sports_live.rs"></mcfile> <mcsymbol name="stream" filename="sports_live.rs" path="c:\Users\94447\Desktop\crypto\doc\KMarket\KM-main\kmarket-backend\src\routes\sports_live.rs" startline="378" type="function"></mcsymbol>
- 实时事件写入：<mcsymbol name="post_scores" filename="sports_live.rs" path="c:\Users\94447\Desktop\crypto\doc\KMarket\KM-main\kmarket-backend\src\routes\sports_live.rs" startline="21" type="function"></mcsymbol>、<mcsymbol name="post_odds" filename="sports_live.rs" path="c:\Users\94447\Desktop\crypto\doc\KMarket\KM-main\kmarket-backend\src\routes\sports_live.rs" startline="46" type="function"></mcsymbol>、<mcsymbol name="post_events" filename="sports_live.rs" path="c:\Users\94447\Desktop\crypto\doc\KMarket\KM-main\kmarket-backend\src\routes\sports_live.rs" startline="363" type="function"></mcsymbol>
- 历史曲线视图：<mcsymbol name="get_history_odds" filename="sports_live.rs" path="c:\Users\94447\Desktop\crypto\doc\KMarket\KM-main\kmarket-backend\src\routes\sports_live.rs" startline="157" type="function"></mcsymbol>
- 市场聚合视图：<mcsymbol name="view" filename="sports_live.rs" path="c:\Users\94447\Desktop\crypto\doc\KMarket\KM-main\kmarket-backend\src\routes\sports_live.rs" startline="405" type="function"></mcsymbol>

## 曲线生成与追加策略
- 生成规则（前端）：
  - `liveSeries` 点结构为 `{ t, ts, home, away }`，渲染前在 <mcfile name="LiveOddsChart.tsx" path="c:\Users\94447\Desktop\crypto\doc\KMarket\KM-main\fronted\components\sports\LiveOddsChart.tsx"></mcfile> 映射为分钟轴 `x = (ts - startTs)/60000`。
  - Y 轴域值包含 `home/away` 最新值与清算线，自动计算 `min/max` 并做上下边界与留白处理。
- 追加节制（防抖与一致性）：
  - 时间门限：`NEXT_PUBLIC_CHART_APPEND_MS`（默认 300ms）控制点追加的最小时间间隔。
  - 变动阈值：`NEXT_PUBLIC_ODDS_DELTA`（默认 0.01）控制单边变动时另一边按总和一致性回算，避免不合理跳变。
  - 轮询与 SSE：两者均遵循相同的节制逻辑，SSE 更及时，轮询用于回填与兜底。

## 图表渲染与交互
- 折线图：<mcfile name="LiveOddsChart.tsx" path="c:\Users\94447\Desktop\crypto\doc\KMarket\KM-main\fronted\components\sports\LiveOddsChart.tsx"></mcfile>
  - 双线：`home/away` 使用不同颜色、线宽与透明度；`selectedTeam` 高亮当前选择队伍。
  - 清算线：`ReferenceLine` 在选中队伍时显示动态清算参考线（基于末尾点计算）。
  - 视窗：`Brush` 提供局部时间窗口选择；默认自动跟随末尾（auto-follow），用户拖动后关闭自动跟随。
- 柱状图：<mcfile name="OddsChart.tsx" path="c:\Users\94447\Desktop\crypto\doc\KMarket\KM-main\fronted\components\sports\OddsChart.tsx"></mcfile>
  - 当前 `home/away` 赔率对比，顶部圆点标记，右侧清算线标签与数值展示。

## 容错与性能策略
- 概率一致性回算：当仅一侧赔率变化超过阈值时，通过 `K = 1/h + 1/a` 保持两侧概率总和稳定并回算另一侧（限幅 1.2–6.0）。
- 追加裁剪：历史曲线保留固定上限（如 120/500 点）以避免内存膨胀与重绘开销。
- SSE 断线重连：指数退避，服务端错误或网络抖动时自动重连，不阻塞轮询回填。

## 开发与调试
- 本地模拟（开发态）：当 `NEXT_PUBLIC_USE_ODDS_MOCK` 为 `true` 或启用 `NEXT_PUBLIC_SIMULATE_LIVE_ODDS` 时，`startLive` 可开启本地模拟，仅用于开发；正式环境由后端驱动。
- 测试数据同步：<mcfile name="route.ts" path="c:\Users\94447\Desktop\crypto\doc\KMarket\KM-main\fronted\app\api\sports\live\sync\route.ts"></mcfile> 以及 <mcfile name="sports_live.json" path="c:\Users\94447\Desktop\crypto\doc\KMarket\KM-main\fronted\lib\database\sports_live.json"></mcfile>。

## 常见问题与排查
- 图表不更新：检查 `matchId` 是否正确、SSE 是否连接（`sseConnected`）、后端 `status` 是否为 `live`，以及历史视图接口是否返回 `series`。
- 走势抖动：调优 `NEXT_PUBLIC_CHART_APPEND_MS` 与 `NEXT_PUBLIC_ODDS_DELTA`，并确认服务端推送频率与分桶设置（如 `bucket=1s`）。
- 清算线异常：确认 `selectedTeam` 有效以及末尾点 `home/away` 取值合理。

## 源文件索引
- 前端组件：<mcfolder name="components/sports" path="c:\Users\94447\Desktop\crypto\doc\KMarket\KM-main\fronted\components\sports"></mcfolder>
- 前端 Hooks：<mcfolder name="hooks" path="c:\Users\94447\Desktop\crypto\doc\KMarket\KM-main\fronted\hooks"></mcfolder>
- SSE 客户端：<mcfolder name="lib/sports" path="c:\Users\94447\Desktop\crypto\doc\KMarket\KM-main\fronted\lib\sports"></mcfolder>
- 后端路由：<mcfile name="sports_live.rs" path="c:\Users\94447\Desktop\crypto\doc\KMarket\KM-main\kmarket-backend\src\routes\sports_live.rs"></mcfile>

