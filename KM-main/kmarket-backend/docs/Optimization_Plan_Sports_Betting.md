# Sports Betting Module Optimization Report

## 1. Data Integrity & Resilience (数据完整性与弹性)

### Issue: Event Gap on Reconnect (重连时事件丢失)
*   **Problem**: Currently, we fetch the full event history only on initial load or when status transitions to `live`. If the SSE connection drops and reconnects, any events that occurred during the downtime are lost unless the page is refreshed.
*   **Proposed Optimization**:
    *   Implement a `lastEventId` or `lastEventTs` tracker in `useSportsBetting`.
    *   On SSE reconnection, call an API (e.g., `/api/v1/sports/history/events?since={lastEventTs}`) to fetch missing events.
    *   Deduplicate events in the frontend state to avoid showing the same goal twice.

### Issue: Duplicate Events (重复事件)
*   **Problem**: We append events from SSE (`setEvents(prev => [...prev, newEvent])`) and also fetch history (`setEvents(historyEvents)`). If not carefully managed, this can lead to duplication if the history fetch overlaps with SSE messages.
*   **Proposed Optimization**:
    *   Use a unique `id` for each event (currently using `ts` which might collide or be imprecise).
    *   Change `setEvents` to use a `Map` or check for existence before appending.

## 2. Visualization & UX (可视化与用户体验)

### Issue: Event Overlap on Chart (图表事件重叠)
*   **Problem**: If multiple events (e.g., a goal and a yellow card) happen within the same minute, their icons on the chart will overlap, making them unreadable.
*   **Proposed Optimization**:
    *   **Cluster Markers**: If events are within `x` pixels of each other, group them into a single "Multi-Event" marker. Hovering reveals the list.
    *   **Vertical Stacking**: Offset markers vertically (Goal at top, Cards slightly lower) to avoid collision.

### Issue: Time Axis Alignment (时间轴对齐)
*   **Problem**: The chart uses `(ts - startTs) / 60000` for the X-axis. This represents "Wall Clock Time". In sports like soccer, the clock stops at half-time (45'), but wall clock continues. This creates a flat line on the chart during half-time which distorts the "Match Minute" view.
*   **Proposed Optimization**:
    *   Switch X-axis to use `period` and `clock_seconds` data from the backend if available.
    *   Alternatively, detect the half-time gap in the frontend and "collapse" it visually in the chart.

### Issue: Tooltip Detail (提示信息)
*   **Problem**: The current tooltip shows `ts` and `type`. It lacks context like "Who scored?" or "Player Name".
*   **Proposed Optimization**:
    *   Parse the `details` JSON field in the `MatchEvent` interface.
    *   Enhance `CustomLineTooltip` in `OptimizedLiveOddsChart` to render these details (e.g., "Goal: Haaland (35')").

## 3. Backend Performance (后端性能)

### Issue: Full History Fetch (全量历史拉取)
*   **Problem**: `/api/v1/sports/history/events` currently returns *all* events for a match. For a long match with many events (e.g., basketball), this payload grows.
*   **Proposed Optimization**:
    *   Add `from_ts` or `limit` parameters to the API.
    *   Frontend should only request what it needs (e.g., "events since last check").

## 4. Code Structure (代码结构)

### Issue: Hook Bloat (`useSportsBetting` 膨胀)
*   **Problem**: `useSportsBetting.ts` is over 600 lines long. It handles odds simulation (legacy), polling, SSE, betting logic, and event tracking.
*   **Proposed Optimization**:
    *   **Split Hooks**:
        *   `useMatchOdds(matchId)`: Handles odds polling and SSE.
        *   `useMatchEvents(matchId)`: Handles event history and updates.
        *   `useBettingSlip(matchId, odds)`: Handles wager calculations and placement.
    *   This will make the code easier to test and maintain.

## 5. Type Safety (类型安全)

### Issue: Loose `details` Type (松散的类型定义)
*   **Problem**: `MatchEvent.details` is `any`. This invites runtime errors if backend data changes.
*   **Proposed Optimization**:
    *   Define strict Zod schemas or TypeScript interfaces for event details (e.g., `GoalDetails`, `CardDetails`).
    *   Validate incoming SSE/API data against these schemas.
