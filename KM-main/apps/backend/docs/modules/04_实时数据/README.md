---
status: 已审核
version: 1.0
last_updated: 2026-01-13
module: 实时数据
---

# 实时数据模块

## 1. 模块概述

实时数据模块负责处理 NBA 比赛的实时赔率和比分数据，并通过 SSE 推送到前端。

### 1.1 核心功能

| 功能 | 说明 |
|-----|-----|
| 赔率接收 | 接收 TheRundown 或模拟赔率 |
| 赔率存储 | 存储到 odds_ticks 表 |
| SSE 推送 | 实时推送赔率/比分变动 |
| 模拟比赛 | 支持赔率和比分模拟 |

### 1.2 文件清单

| 文件 | 说明 |
|-----|-----|
| `src/routes/sports_live.rs` | 实时数据 API |
| `src/routes/sse_events.rs` | SSE 事件推送 |
| `src/models/odds_tick.rs` | 赔率数据模型 |

---

## 2. 需求设计

### 2.1 赔率数据

| ID | 需求 | 优先级 | 状态 |
|----|-----|-------|-----|
| L-001 | 接收并存储赔率数据 | P0 | ✅ |
| L-002 | 赔率历史查询 | P0 | ✅ |
| L-003 | 最新赔率查询 | P0 | ✅ |
| L-004 | 触发限价单撮合 | P0 | ✅ |

### 2.2 SSE 推送

| ID | 需求 | 优先级 | 状态 |
|----|-----|-------|-----|
| L-005 | SSE 连接管理 | P0 | ✅ |
| L-006 | 赔率变动推送 | P0 | ✅ |
| L-007 | 比分变动推送 | P0 | ✅ |
| L-008 | 心跳检测 | P1 | ✅ |

### 2.3 模拟比赛

| ID | 需求 | 优先级 | 状态 |
|----|-----|-------|-----|
| L-009 | 启动模拟比赛 | P1 | ✅ |
| L-010 | 随机赔率/比分生成 | P1 | ✅ |
| L-011 | 停止模拟并结算 | P1 | ✅ |

---

## 3. 技术设计

### 3.1 赔率数据模型

```rust
pub struct OddsTick {
    pub id: i64,
    pub match_id: String,
    pub home: f64,
    pub away: f64,
    pub liquidation: Option<f64>,
    pub meta: Option<JsonValue>,
    pub source: Option<String>,
    pub ts: DateTime<Utc>,
    // TheRundown 扩展
    pub affiliate_name: Option<String>,
    pub american_home: Option<i32>,
    pub american_away: Option<i32>,
}
```

### 3.2 SSE 架构

```
┌─────────────────────────────────────────────────────────────┐
│                      AppState                               │
│  event_tx: broadcast::Sender<String>  ◄─────────────────┐   │
└─────────────────────────────────────────────────────────────┘
                         │                                 │
                         │ subscribe()                     │
                         ▼                                 │
┌─────────────────────────────────────┐    ┌───────────────────┐
│         SSE Stream                  │    │ post_odds / scores │
│  GET /sports/live/stream            │    │ 发布事件           │
│  filter by match_id                 │    └───────────────────┘
└─────────────────────────────────────┘
```

### 3.3 事件格式

```
event: odds
data: {"match_id":"123","home":1.85,"away":2.10}

event: scores
data: {"match_id":"123","home":98,"away":95,"period":4}

event: heartbeat
data: {"ts":"2026-01-13T10:00:30Z"}
```

---

## 4. API 接口

### 4.1 SSE 事件流

```
GET /api/v1/sports/live/stream?match_id=123
Accept: text/event-stream
```

### 4.2 发送赔率

```
POST /api/v1/sports/live/odds
Content-Type: application/json

{
  "match_id": "123",
  "home": 1.85,
  "away": 2.10,
  "source": "therundown"
}
```

### 4.3 发送比分

```
POST /api/v1/sports/live/scores
Content-Type: application/json

{
  "match_id": "123",
  "home_score": 98,
  "away_score": 95,
  "period": 4
}
```

### 4.4 获取赔率历史

```
GET /api/v1/sports/history/odds?match_id=123&limit=100
```

### 4.5 获取最新赔率

```
GET /api/v1/odds_ticks/latest?match_id=123
```

### 4.6 启动模拟

```
POST /api/v1/sports/live/sim/start
Authorization: Bearer <admin_token>
Content-Type: application/json

{
  "market_id": 1,
  "duration_seconds": 300
}
```

### 4.7 停止模拟

```
POST /api/v1/sports/live/sim/stop
Authorization: Bearer <admin_token>
Content-Type: application/json

{
  "market_id": 1
}
```

---

## 5. 模块规格

### 5.1 sports_live.rs 函数

| 函数 | 路由 | 说明 |
|-----|-----|-----|
| `stream` | GET /sports/live/stream | SSE 流 |
| `ws_stream` | GET /sports/live/ws | WebSocket 流 |
| `post_odds` | POST /sports/live/odds | 发送赔率 |
| `post_scores` | POST /sports/live/scores | 发送比分 |
| `post_events` | POST /sports/live/events | 发送事件 |
| `post_finish` | POST /sports/live/finish | 结束比赛 |
| `get_history_odds` | GET /sports/history/odds | 历史赔率 |
| `get_odds_ticks_latest` | GET /odds_ticks/latest | 最新赔率 |
| `sim_start` | POST /sports/live/sim/start | 启动模拟 |
| `sim_stop` | POST /sports/live/sim/stop | 停止模拟 |

### 5.2 事件发布

```rust
pub fn publish(state: &AppState, key: &str, payload: String) {
    let msg = format!("{}:{}", key, payload);
    let _ = state.event_tx.send(msg);
}
```

---

## 6. 常见问题

### 6.1 SSE 连接泄漏

**问题**: 连接断开后资源未释放

**解决**: 
1. 设置心跳检测 (30秒)
2. 超时自动断开
3. 使用 `tokio::select!` 处理取消

### 6.2 赔率数据过期

**问题**: 下单时使用的赔率已过期

**解决**: 
- OddsValidator 检查数据时效
- 默认最大过期时间 60 秒
