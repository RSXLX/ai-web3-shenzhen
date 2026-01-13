# 赛中实时赔率需求分析

> 版本：1.0  
> 更新日期：2026-01-09  
> 目标：定义赛中实时赔率的完整功能需求

---

## 1. 概述

### 1.1 功能定位

赛中实时赔率是体育博彩系统的核心功能，允许用户在比赛进行期间根据场上形势变化进行下注（俗称"滚球盘"）。赔率会根据比分变化、时间流逝、下注量分布等因素动态调整。

### 1.2 业务价值

- **提高用户粘性**：用户可持续关注比赛并参与博彩
- **增加交易量**：相比赛前，赛中提供更多下注机会
- **降低用户风险**：用户可根据场上实际情况做出更准确判断

---

## 2. 数据流架构

### 2.1 实时数据来源

```mermaid
graph LR
    NBA[NBA 官方 API] --> NS[nba-service]
    NS --> BE[Backend]
    BE --> SSE[SSE 推送]
    SSE --> FE[Frontend]
    
    subgraph 数据类型
        S[比分 scores]
        O[赔率 odds]
        E[事件 events]
    end
```

### 2.2 现有 API 接口

| 接口 | 方法 | 路径 | 功能 |
|------|------|------|------|
| 实时视图 | GET | `/api/v1/sports/live/view` | 获取市场当前状态 |
| SSE 订阅 | GET | `/api/v1/sports/live/stream` | 实时推送更新 |
| 历史赔率 | GET | `/api/v1/sports/live/history/odds` | 赔率走势数据 |
| 推送赔率 | POST | `/api/v1/sports/live/odds` | 后台更新赔率 |
| 推送比分 | POST | `/api/v1/sports/live/scores` | 后台更新比分 |

### 2.3 SSE 消息格式

```typescript
interface SSEUpdateMessage {
  kind: 'odds' | 'scores' | 'events' | 'status';
  ts: string;           // ISO 时间戳
  home?: number;        // 主队赔率/比分
  away?: number;        // 客队赔率/比分
  elapsed?: number;     // 已进行秒数
  event?: string;       // 事件描述
}
```

---

## 3. 赔率计算模型

### 3.1 影响因素

| 因素 | 权重 | 说明 |
|------|------|------|
| 比分变化 | 高 | 进球/得分直接影响胜率预期 |
| 剩余时间 | 中 | 时间越少，反转概率越低 |
| 下注量分布 | 中 | 平衡盘口，控制风险 |
| 历史数据 | 低 | 球队近期状态参考 |

### 3.2 赔率调整规则

```
新赔率 = 基础赔率 × 比分系数 × 时间系数 × 资金系数

比分系数:
  - 每领先1分: 领先方赔率 × 0.95, 落后方赔率 × 1.05
  
时间系数:
  - 进行到50%: 赔率波动幅度 × 0.8
  - 进行到75%: 赔率波动幅度 × 0.5
  - 进行到90%: 赔率波动幅度 × 0.2
```

### 3.3 赔率边界

- **最低赔率**: 1.01（避免几乎必赢情况）
- **最高赔率**: 50.00（控制极端风险）
- **最小变动**: 0.01

---

## 4. 前端交互需求

### 4.1 赔率显示

| 需求 | 优先级 | 说明 |
|------|--------|------|
| 实时刷新 | P0 | SSE 推送后立即更新 UI |
| 变化动画 | P0 | 上涨绿色▲，下跌红色▼ |
| 历史走势 | P1 | ECharts 折线图展示 |
| 赔率锁定 | P1 | 下注时锁定当前赔率 |

### 4.2 变化指示器

```css
/* 已实现 */
.odd-item.odds-up .odd-value { color: #10b981; }
.odd-item.odds-down .odd-value { color: #ef4444; }

/* 建议增加 */
.odds-flash-up { animation: flash-green 0.5s; }
.odds-flash-down { animation: flash-red 0.5s; }
```

### 4.3 下注时赔率验证

```typescript
// 前端发送时携带赔率时间戳
const request = {
  odds: currentOdds,
  oddsTs: Date.now(),  // 赔率获取时间
  // ...
};

// 后端验证时效性（5秒内有效）
if (Date.now() - req.oddsTs > 5000) {
  throw new Error('ODDS_EXPIRED');
}
```

---

## 5. 后端服务需求

### 5.1 赔率更新频率

| 场景 | 频率 | 说明 |
|------|------|------|
| 正常比赛 | 5-10秒 | 常规更新 |
| 得分事件 | 立即 | 进球后1秒内推送 |
| 关键时刻 | 1-2秒 | 最后5分钟加速更新 |

### 5.2 数据存储

```sql
-- 赔率历史表
CREATE TABLE odds_history (
  id SERIAL PRIMARY KEY,
  market_id BIGINT NOT NULL,
  home_odds DECIMAL(10,4),
  away_odds DECIMAL(10,4),
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_odds_market_time ON odds_history(market_id, created_at);
```

### 5.3 SSE 连接管理

- **心跳机制**: 每30秒发送 `:ping` 保持连接
- **重连策略**: 客户端断开后自动重连，指数退避
- **连接限制**: 单用户最多3个SSE连接

---

## 6. 异常处理

### 6.1 赔率过期

```typescript
// 用户提交时赔率已变化
if (error.code === 'ODDS_EXPIRED') {
  ElMessage.warning('赔率已变化，请确认新赔率后重试');
  // 自动刷新当前赔率
  await refreshOdds();
}
```

### 6.2 暂停投注

```typescript
// 关键时刻（如判罚争议）暂停投注
if (marketStatus === 'suspended') {
  ElMessage.info('投注暂时关闭，请稍后再试');
  // 禁用下注按钮，但保持赔率显示
}
```

### 6.3 连接中断

```typescript
// SSE 断开处理
eventSource.onerror = () => {
  // 显示连接状态
  connectionStatus.value = 'disconnected';
  // 尝试重连
  setTimeout(reconnect, 3000);
};
```

---

## 7. 性能要求

| 指标 | 目标 | 测量方式 |
|------|------|----------|
| SSE 延迟 | < 500ms | 从事件发生到前端展示 |
| 赔率计算 | < 100ms | 后端处理时间 |
| 页面更新 | < 16ms | 60fps 流畅渲染 |
| 内存占用 | < 50MB | 单页面长时间观看 |

---

## 8. 待实现功能清单

| 功能 | 状态 | 说明 |
|------|------|------|
| SSE 基础连接 | ✅ 已实现 | `createLiveStream` |
| 赔率实时更新 | ✅ 已实现 | `oddsChange` 动画 |
| 比分实时更新 | ✅ 已实现 | `liveScore` |
| 赔率走势图 | ✅ 已实现 | ECharts |
| 赔率时效验证 | ⚠️ 后端待完善 | `oddsTs` 字段 |
| 暂停投注机制 | ❌ 未实现 | `suspended` 状态 |
| 重连策略优化 | ✅ 已实现 | 指数退避 (最大30s) |

---

## 附录 A: 数据结构参考

### LiveViewResponse

```typescript
interface LiveViewResponse {
  ok: boolean;
  fixture_id: string;
  market_id: string;
  title: string;
  homeTeam: string;
  awayTeam: string;
  homeTeamId: number;
  awayTeamId: number;
  odds: { home: number; away: number };
  preOdds: { home: number; away: number };
  liveOdds: { home: number; away: number };
  status: 'pre' | 'live' | 'final';
  homeScore: number;
  awayScore: number;
  elapsedSecs: number;
  kickoff_time: string;
}
```

---

*文档结束*
