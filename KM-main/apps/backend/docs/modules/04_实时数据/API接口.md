---
status: 已审核
version: 1.0
last_updated: 2026-01-13
module: 实时数据
---

# 实时数据 - API 接口文档

## 1. 概述

本文档定义实时数据模块的所有 API 接口。

**Base URL**: `/api/v1`

---

## 2. SSE 接口

### 2.1 SSE 事件流

```
GET /sports/live/stream?match_id={match_id}
Accept: text/event-stream
```

**参数**:

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| match_id | string | 否 | 过滤指定比赛 |

**事件类型**:

| 事件 | 格式 | 说明 |
|-----|-----|-----|
| odds | `{"match_id","home","away"}` | 赔率更新 |
| scores | `{"match_id","home","away","period"}` | 比分更新 |
| finish | `{"match_id","final"}` | 比赛结束 |
| heartbeat | `{"ts"}` | 心跳 (30s) |

**示例**:
```
event: odds
data: {"match_id":"123","home":1.85,"away":2.10}

event: scores
data: {"match_id":"123","home":98,"away":95,"period":4}

event: heartbeat
data: {"ts":"2026-01-13T10:00:30Z"}
```

---

### 2.2 WebSocket 流

```
WS /sports/live/ws?match_id={match_id}
```

**消息格式**: 同 SSE

---

## 3. 数据推送接口

### 3.1 发送赔率数据

```
POST /sports/live/odds
Content-Type: application/json
```

**请求参数**:

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| match_id | string | 是 | 比赛ID |
| home | float | 是 | 主队赔率 |
| away | float | 是 | 客队赔率 |
| source | string | 否 | 数据来源 |

**请求示例**:
```json
{
  "match_id": "123",
  "home": 1.85,
  "away": 2.10,
  "source": "therundown"
}
```

**响应**:
```json
{
  "success": true,
  "data": {
    "tick_id": 12345,
    "broadcasted": true
  }
}
```

---

### 3.2 发送比分数据

```
POST /sports/live/scores
Content-Type: application/json
```

**请求参数**:

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| match_id | string | 是 | 比赛ID |
| home_score | int | 是 | 主队得分 |
| away_score | int | 是 | 客队得分 |
| period | int | 否 | 当前节次 |

**请求示例**:
```json
{
  "match_id": "123",
  "home_score": 98,
  "away_score": 95,
  "period": 4
}
```

**响应**:
```json
{
  "success": true,
  "data": {
    "market_updated": true,
    "broadcasted": true
  }
}
```

---

### 3.3 发送比赛结束信号

```
POST /sports/live/finish
Content-Type: application/json
```

**请求参数**:

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| match_id | string | 是 | 比赛ID |

**响应**:
```json
{
  "success": true,
  "data": {
    "market_settled": true,
    "winning_option": 1
  }
}
```

---

### 3.4 批量事件推送

```
POST /sports/live/events
Content-Type: application/json
```

**请求参数**:

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| events | array | 是 | 事件列表 |

**事件类型**:
```json
{
  "events": [
    {"type": "odds", "match_id": "123", "home": 1.85, "away": 2.10},
    {"type": "scores", "match_id": "123", "home": 98, "away": 95}
  ]
}
```

---

## 4. 历史查询接口

### 4.1 获取赔率历史

```
GET /sports/history/odds?match_id={match_id}&limit={limit}
```

**参数**:

| 参数 | 类型 | 必填 | 默认 | 说明 |
|-----|-----|-----|-----|-----|
| match_id | string | 是 | - | 比赛ID |
| limit | int | 否 | 100 | 返回数量 |

**响应**:
```json
{
  "success": true,
  "data": [
    {
      "id": 12345,
      "match_id": "123",
      "home": 1.85,
      "away": 2.10,
      "source": "therundown",
      "ts": "2026-01-13T10:00:00Z"
    },
    {
      "id": 12344,
      "match_id": "123",
      "home": 1.80,
      "away": 2.15,
      "source": "therundown",
      "ts": "2026-01-13T09:59:00Z"
    }
  ]
}
```

---

### 4.2 获取最新赔率

```
GET /odds_ticks/latest?match_id={match_id}
```

**响应**:
```json
{
  "success": true,
  "data": {
    "id": 12345,
    "match_id": "123",
    "home": 1.85,
    "away": 2.10,
    "ts": "2026-01-13T10:00:00Z"
  }
}
```

---

## 5. 模拟接口

### 5.1 启动模拟

```
POST /sports/live/sim/start
Authorization: Bearer <admin_token>
Content-Type: application/json
```

**请求参数**:

| 参数 | 类型 | 必填 | 默认 | 说明 |
|-----|-----|-----|-----|-----|
| market_id | int | 是 | - | 市场ID |
| duration_seconds | int | 否 | 300 | 模拟时长 |

**请求示例**:
```json
{
  "market_id": 1,
  "duration_seconds": 300
}
```

**响应**:
```json
{
  "success": true,
  "data": {
    "market_id": 1,
    "simulation_started": true,
    "ends_at": "2026-01-13T10:05:00Z"
  }
}
```

---

### 5.2 停止模拟

```
POST /sports/live/sim/stop
Authorization: Bearer <admin_token>
Content-Type: application/json
```

**请求参数**:

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| market_id | int | 是 | 市场ID |

**响应**:
```json
{
  "success": true,
  "data": {
    "market_id": 1,
    "simulation_stopped": true,
    "market_settled": true,
    "winning_option": 1
  }
}
```

---

## 6. TheRundown 数据接口

### 6.1 批量同步赔率

```
POST /sports/therundown/odds
X-Service-Token: <service_token>
Content-Type: application/json
```

**请求参数**:

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| events | array | 是 | TheRundown 事件列表 |

**响应**:
```json
{
  "success": true,
  "data": {
    "processed": 10,
    "matched": 8,
    "stored": 8
  }
}
```

---

## 7. 错误码

| 错误码 | HTTP | 说明 |
|-------|------|-----|
| MATCH_NOT_FOUND | 404 | 比赛不存在 |
| MARKET_NOT_FOUND | 404 | 市场不存在 |
| SIM_ALREADY_RUNNING | 400 | 模拟已在运行 |
| SIM_NOT_RUNNING | 400 | 模拟未运行 |
| INVALID_ODDS | 400 | 赔率无效 |

---

## 8. 使用示例

### 8.1 前端 SSE 连接

```javascript
const eventSource = new EventSource('/api/v1/sports/live/stream?match_id=123');

eventSource.addEventListener('odds', (e) => {
  const data = JSON.parse(e.data);
  console.log('Odds update:', data);
});

eventSource.addEventListener('scores', (e) => {
  const data = JSON.parse(e.data);
  console.log('Score update:', data);
});

eventSource.addEventListener('heartbeat', (e) => {
  console.log('Connection alive');
});

eventSource.onerror = () => {
  console.log('Connection lost, reconnecting...');
};
```
