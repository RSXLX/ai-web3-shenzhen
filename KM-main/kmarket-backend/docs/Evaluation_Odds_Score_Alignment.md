# 体育博彩图表数据与真实比赛数据的时间对齐评估

## 1. 评估结论

**当前状态**：**部分对齐，存在历史盲区**。

1.  **实时数据 (Real-time)**：通过 SSE 推送的 `odds` 和 `scores` 能够保持较高的实时性。前端接收到事件后立即更新，视觉上是同步的。
2.  **赔率历史 (Odds History)**：后端 `odds_ticks` 表记录了完整的赔率变化历史 (`ts`, `period`, `clock_seconds`)，前端图表能正确回放赔率走势。
3.  **比分历史 (Scores History)**：**严重缺失**。后端仅在 `markets` 表中存储**当前**比分快照，未记录比分变化的历史时间点。
    *   **后果**：图表无法展示“比分何时发生变化”。例如，无法在图表的时间轴上标记“第 35 分钟进球”这一事件，导致用户无法直观看到赔率剧烈波动（如进球导致赔率跳变）的原因。
4.  **时间轴 (Time Axis)**：前端图表目前使用**墙钟时间 (Wall-clock Time)** (`ts - startTs`) 转换为分钟数，而非**比赛时钟 (Match Clock)** (`period` + `clock_seconds`)。
    *   **后果**：如果比赛中途暂停（如中场休息、伤停），墙钟时间会继续走，导致图表出现一段平直的线，而比赛时钟应该停止。这与真实比赛体验不符。

---

## 2. 详细分析

### 2.1. 数据模型分析

| 数据类型 | 存储表 | 字段 | 历史记录能力 | 说明 |
| :--- | :--- | :--- | :--- | :--- |
| **赔率 (Odds)** | `odds_ticks` | `match_id`, `ts`, `home_odds`, `away_odds`, `period`, `clock_seconds` | ✅ 支持 | 每一笔赔率变化都被持久化，包含发生时的物理时间和比赛时间（如果源数据提供）。 |
| **比分 (Scores)** | `markets` | `home_score`, `away_score`, `updated_at` | ❌ 不支持 | 仅保存最新状态。旧比分被覆盖，无法追溯比分是哪一秒变成 1:0 的。 |
| **事件 (Events)** | 无 (仅 SSE) | `type`, `ts` | ❌ 不支持 | `post_events` 接口仅做 SSE 广播，未写入数据库。刷新页面后事件丢失。 |

### 2.2. 前端图表渲染分析 (`OptimizedLiveOddsChart.tsx`)

*   **X 轴逻辑**：
    ```typescript
    const s = data[0].ts;
    // 使用物理时间差计算分钟数
    return data.map(p => ({ x: Math.max(0, (p.ts - s) / 60000), ... }));
    ```
    *   **问题**：完全依赖 `ts` (timestamp)。如果比赛 10:00 开始，10:45 中场休息 15 分钟，11:00 下半场开始。图表上会显示 0~60 分钟，其中 45~60 分钟是一条直线（中场休息）。真实比赛习惯是显示 45' (HT) 然后下半场从 46' 开始，或者明确标记休息区。

*   **比分叠加**：
    *   目前图表**没有**接收比分或事件数据 (`data` 属性仅包含 `home/away` 赔率)。
    *   无法在曲线上通过图标或垂直线标记“进球时刻”。

### 2.3. 对齐风险点

1.  **源数据延迟**：如果赔率源和比分源不同步（例如比分源快 5 秒），用户会先看到比分变了，赔率没变（或反之），产生困惑。目前后端分开处理 `post_scores` 和 `post_odds`，加剧了这种风险。
2.  **刷新丢失上下文**：用户在比赛进行中刷新页面，能看到完整的赔率曲线，但**看不到**过去发生的进球事件点，因为后端没存。

---

## 3. 优化建议与解决方案

为了实现“完美对齐真实比赛数据”，建议实施以下改造：

### 3.1. 数据库层面 (Backend)

1.  **新增 `score_ticks` 表**（或复用 `odds_ticks`）：
    *   建议在 `odds_ticks` 表中增加 `home_score` 和 `away_score` 字段，或者创建一个独立的 `match_events` 表记录关键事件（进球、红黄牌、阶段变更）。
    *   **推荐方案**：创建 `match_events` 表。
        ```sql
        CREATE TABLE match_events (
            id BIGSERIAL PRIMARY KEY,
            match_id TEXT NOT NULL,
            ts TIMESTAMPTZ DEFAULT NOW(),
            period INT,
            clock_seconds INT,
            event_type VARCHAR(50), -- 'GOAL', 'PERIOD_START', 'CARD'
            home_score INT,
            away_score INT,
            details JSONB
        );
        ```

2.  **持久化事件**：
    *   修改 `post_scores`：不仅更新 `markets`，同时插入一条 `match_events` 记录。
    *   修改 `post_events`：将事件写入 `match_events` 表。

### 3.2. 接口层面 (API)

1.  **增强 History API**：
    *   `/api/v1/sports/history/odds` 应该同时返回 `events` 列表。
    *   或者新增 `/api/v1/sports/history/events` 供前端获取时间轴上的关键点。

### 3.3. 前端层面 (Frontend)

1.  **图表增强**：
    *   `OptimizedLiveOddsChart` 接收 `events` 属性。
    *   使用 Recharts 的 `<ReferenceLine>` 或 `<ReferenceDot>` 根据 `event.ts` 在 X 轴对应位置绘制进球图标。
2.  **X 轴优化**（可选高级功能）：
    *   如果后端提供了准确的 `period` 和 `clock_seconds`，优先使用它们构建 X 轴，而非物理时间。这样能自动过滤中场休息，符合体育迷习惯。

## 4. 总结

目前系统在**实时性**上是对齐的，但在**历史回溯**和**事件因果展示**上存在缺失。如果不记录比分历史，用户只能看到赔率波动，却不知道波动的原因（是不是进球了？），这在复盘时体验不佳。

**建议优先级**：
1.  (高) 后端记录 Score/Event 历史。
2.  (中) 前端图表支持渲染 Event 标记。
3.  (低) X 轴从墙钟时间切换为比赛时钟时间。

---

## 5. 前端代码问题与解决方案 (2024-12-12 更新)

### 5.1. 已发现问题

#### 问题 1: OptimizedLiveOddsChart 未定义

**文件**: `SportsBettingClient.tsx`

**原因**: 组件使用了 `<OptimizedLiveOddsChart>` 但未添加导入语句。

**解决方案**:
```diff
+import { OptimizedLiveOddsChart } from '@/components/sports/OptimizedLiveOddsChart';
```

#### 问题 2: events 变量未定义

**文件**: `SportsBettingClient.tsx`

**原因**: `events` 变量未从 `useSportsBetting` hook 中解构。

**解决方案**:
```diff
  const {
    matchData,
    chartData,
    liveChartData,
    isLive,
    isFinal,
    ...
    bets,
    placeBet,
+   events,
  } = hookData ?? useSportsBetting(fixtureId);
```

### 5.2. 三种比赛状态代码架构

当前代码架构已实现状态分离：

| 状态 | 组件文件 | 说明 |
|------|----------|------|
| **Pre-game** | `PregameMatchCard.tsx` | 赛前展示卡片 |
| **Live** | `SportsBettingClient.tsx` + `LiveMatchCard.tsx` | 实时投注逻辑 |
| **Final** | `PostMatchView.tsx` | 赛后结算视图 |

`SportsBettingPageClient.tsx` 中的条件渲染：
```typescript
{isFinal ? (
  <PostMatchView fixtureId={...} hookData={hook} />
) : (
  <SportsBettingClient ... />
)}
```

**结论**: 当前架构已较合理，无需进一步拆分文件。
