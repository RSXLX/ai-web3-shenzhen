# 体育博彩图表功能优化方案 (Backend-Driven Real Data)

## 1. 现状问题分析

目前前端 (`useSportsBetting.ts`) 存在混合了真实数据与前端模拟数据的逻辑，导致“和赔率结合不好”的问题。主要表现为：

1.  **前端模拟干扰**：存在 `computeLiveOddsFromScore` 函数，且在 `simMode === 'on'` 时会忽略后端数据，直接在前端根据比分生成模拟赔率。
2.  **数据源不统一**：
    *   初始化加载使用 `/api/v1/markets/raw/by-market-id` (即 `live/view`)。
    *   历史数据使用 `/api/v1/sports/history/odds`。
    *   实时更新使用 SSE (`/api/v1/sports/live/stream`)。
    *   **问题**：轮询逻辑 (`useEffect` tick) 中包含了一套独立的前端赔率计算逻辑，可能覆盖 SSE 推送的真实数据。
3.  **Mock 模式残留**：`NEXT_PUBLIC_USE_ODDS_MOCK` 和 `NEXT_PUBLIC_SIMULATE_LIVE_ODDS` 开关虽然存在，但默认行为可能导致非预期的模拟数据展示。

## 2. 优化目标

**核心目标**：彻底移除/禁用前端的一切赔率计算与模拟逻辑，完全依赖后端提供的真实数据（通过 History API + SSE 推送 + 兜底轮询）。

## 3. 详细优化方案

### 3.1. 配置调整 (Configuration)

首先确保环境变量配置为使用真实数据模式。

*   **`NEXT_PUBLIC_USE_ODDS_MOCK`**: 设置为 `false`。
*   **`NEXT_PUBLIC_SIMULATE_LIVE_ODDS`**: 设置为 `off`。
*   **`NEXT_PUBLIC_SPORTS_USE_SSE`**: 确保为 `true`。

### 3.2. 前端代码重构 (`useSportsBetting.ts`)

#### A. 移除前端赔率计算逻辑
删除或通过条件判断彻底屏蔽 `computeLiveOddsFromScore` 函数的调用。前端不再根据 Score Gap 计算 Odds，而是无条件信任后端返回的 `home_odds` / `away_odds`。

#### B. 统一数据加载流程

1.  **初始化 (Initial Load)**:
    *   调用 `/api/v1/markets/raw/by-market-id` (或 `live/view`) 获取比赛元数据、当前比分、当前最新赔率。
    *   同时调用 `/api/v1/sports/history/odds` 获取历史走势数据 (`liveSeries`)。
    *   **关键点**：确保 History 数据的最后一个点与 View 接口返回的当前赔率在时间轴上是连续的，避免 UI 跳变。

2.  **实时更新 (Real-time Updates via SSE)**:
    *   监听 `odds` 事件：直接更新 `matchData.odds` 并追加到 `liveSeries`。
    *   监听 `scores` 事件：直接更新 `matchData.score`。
    *   **去除平滑/插值算法**：如果后端数据已经是真实的，前端不需要为了平滑而人为修改数据（除非是为了动画效果，但数值应准确）。
    *   **逻辑简化**：
      ```typescript
      // 伪代码
      if (d.kind === 'odds') {
          const newOdds = { home: d.home, away: d.away };
          setMatchData(prev => ({ ...prev, odds: newOdds }));
          appendChartPoint(d.ts, newOdds); // 直接追加，不进行 Delta 校验或前端平滑
      }
      ```

3.  **轮询兜底 (Polling Fallback)**:
    *   仅在 SSE 断开连接时启用，或作为低频的一致性检查（例如每 10s 一次）。
    *   轮询接口返回的数据应具备最高优先级（因为它是 Snapshot），用于修正可能因 SSE 丢包导致的累积误差。
    *   **移除轮询中的模拟逻辑**：删除 `if (simMode === 'on') { ... }` 代码块，确保轮询只同步后端状态。

#### C. 图表组件优化 (`OptimizedLiveOddsChart.tsx`)

*   **数据对齐**：确保 `data` 属性接收到的 `liveSeries` 数组是严格按时间排序的，且没有重复时间戳。
*   **断点处理**：如果后端数据在某段时间缺失（例如网络中断），图表应能正确处理（显示断开或直线连接，取决于产品需求，建议直线连接但给予视觉提示）。
*   **Y轴量程**：根据真实赔率波动自动调整 Y 轴 Domain，避免赔率波动过小导致看起来像直线，或波动过大超出视图。

### 3.3. 后端数据校验 (Backend Validation)

虽然本次任务主要在前端，但需确认后端接口表现符合预期：
*   `/api/v1/sports/live/view`: 确认返回的 `liveOdds` 是数据库中最新的真实值。
*   `/api/v1/sports/live/stream`: 确认推送频率合理（例如 1秒/次 或 赔率变化时推送），避免前端渲染压力过大。

## 4. 实施步骤 (Step-by-Step Implementation)

1.  **清理模拟代码**：
    *   在 `useSportsBetting.ts` 中，找到 `useEffect` 中的轮询逻辑，删除 `simMode === 'on'` 分支下的 `computeLiveOddsFromScore` 调用。
    *   确保 `finalHomeOdds` / `finalAwayOdds` 变量直接取自 API 响应 (`h`, `a`)。

2.  **优化 SSE 处理**：
    *   检查 `subscribeFixtureStream` 回调。确保收到 `odds` 事件后，直接 `setLiveSeries` 追加点。
    *   建议保留 `DELTA_THRESHOLD` 检查以减少不必要的重绘，但阈值应设得很小（如 0.001），或者完全由后端控制推送频率。

3.  **强化初始化同步**：
    *   在 `loadFixtureById` 中，确保从 `live/view` 拿到的 `liveOdds` 能够正确初始化 `matchData.odds`。
    *   确保 `history/odds` 返回的数据被正确解析并填充到 `liveSeries`。

4.  **测试验证**：
    *   在本地启动后端，并模拟发送 `post_odds` 请求到后端。
    *   观察前端页面：图表应立即跟随后端数据的变化而变化，不再受比分影响自动计算。

## 5. 预期效果

*   **真实性**：图表和赔率面板显示的数值与后端数据库完全一致。
*   **稳定性**：消除因前端模拟算法导致的非预期波动。
*   **一致性**：历史曲线与当前实时点无缝衔接。
