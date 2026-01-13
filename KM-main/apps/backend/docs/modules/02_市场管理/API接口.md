---
status: 已审核
version: 1.0
last_updated: 2026-01-13
module: 市场管理
---

# 市场管理 - API 接口文档

## 1. 概述

本文档定义市场管理模块的所有 API 接口。

**Base URL**: `/api/v1`

---

## 2. 公共接口

### 2.1 获取市场列表

```
GET /markets?page={page}&page_size={page_size}&status={status}
```

**参数**:

| 参数 | 类型 | 必填 | 默认 | 说明 |
|-----|-----|-----|-----|-----|
| page | int | 否 | 1 | 页码 |
| page_size | int | 否 | 50 | 每页数量 |
| status | string | 否 | - | 状态筛选 |

**响应**:
```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "market_id": 1001,
      "title": "Lakers vs Warriors",
      "description": "NBA Regular Season",
      "option_a": "Lakers",
      "option_b": "Warriors",
      "api_match_id": 12345,
      "start_time": "2026-01-13T20:00:00Z",
      "end_time": "2026-01-13T23:00:00Z",
      "status": "active",
      "winning_option": null,
      "home_name": "Lakers",
      "away_name": "Warriors",
      "odds_home_bps": 18500,
      "odds_away_bps": 21000,
      "live_odds_home_bps": 19000,
      "live_odds_away_bps": 20500
    }
  ]
}
```

---

### 2.2 获取市场详情

```
GET /markets/{id}
```

**响应**:
```json
{
  "success": true,
  "data": {
    "id": 1,
    "market_id": 1001,
    "title": "Lakers vs Warriors",
    "description": "NBA Regular Season",
    "option_a": "Lakers",
    "option_b": "Warriors",
    "api_match_id": 12345,
    "start_time": "2026-01-13T20:00:00Z",
    "end_time": "2026-01-13T23:00:00Z",
    "status": "active",
    "winning_option": null,
    "version": 1,
    "created_at": "2026-01-13T10:00:00Z",
    "updated_at": "2026-01-13T10:00:00Z",
    "home_name": "Lakers",
    "away_name": "Warriors",
    "home_code": 13,
    "away_code": 9,
    "home_score": 98,
    "away_score": 95,
    "odds_home_bps": 18500,
    "odds_away_bps": 21000,
    "live_odds_home_bps": 19000,
    "live_odds_away_bps": 20500,
    "onchain_market_id": null,
    "market_address": null
  }
}
```

---

### 2.3 获取市场统计

```
GET /markets/{id}/stats
```

**响应**:
```json
{
  "success": true,
  "data": {
    "bets_a": 150,
    "bets_b": 120,
    "amount_a": "15000.00",
    "amount_b": "12000.00",
    "total_orders": 270
  }
}
```

---

### 2.4 创建市场

```
POST /markets
Authorization: Bearer <admin_token>
Content-Type: application/json
```

**请求参数**:

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| title | string | 是 | 市场标题 |
| description | string | 否 | 市场描述 |
| option_a | string | 是 | 选项A (主队) |
| option_b | string | 是 | 选项B (客队) |
| start_time | string | 是 | 开始时间 (ISO 8601) |
| end_time | string | 是 | 结束时间 (ISO 8601) |
| api_match_id | int | 否 | NBA 比赛ID |
| home_name | string | 否 | 主队名称 |
| away_name | string | 否 | 客队名称 |
| odds_home_bps | int | 否 | 主队赔率 (BPS) |
| odds_away_bps | int | 否 | 客队赔率 (BPS) |

**请求示例**:
```json
{
  "title": "Lakers vs Warriors",
  "description": "NBA Regular Season Game",
  "option_a": "Lakers",
  "option_b": "Warriors",
  "start_time": "2026-01-13T20:00:00Z",
  "end_time": "2026-01-13T23:00:00Z",
  "api_match_id": 12345,
  "home_name": "Lakers",
  "away_name": "Warriors",
  "odds_home_bps": 18500,
  "odds_away_bps": 21000
}
```

**响应**:
```json
{
  "success": true,
  "data": {
    "id": 1,
    "market_id": 1001,
    "title": "Lakers vs Warriors",
    "status": "pending",
    ...
  }
}
```

---

### 2.5 更新市场状态

```
PUT /markets/{id}
Authorization: Bearer <admin_token>
Content-Type: application/json
```

**请求参数**:

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| status | string | 是 | 新状态 |
| expected_version | int | 是 | 当前版本 (乐观锁) |

**请求示例**:
```json
{
  "status": "active",
  "expected_version": 1
}
```

**响应**:
```json
{
  "success": true,
  "data": {
    "id": 1,
    "status": "active",
    "version": 2
  }
}
```

---

### 2.6 删除市场

```
DELETE /markets/{id}
Authorization: Bearer <admin_token>
```

**响应**:
```json
{
  "success": true,
  "data": null
}
```

---

## 3. 管理员接口

### 3.1 管理员市场列表

```
GET /admin/markets?page=1&limit=20&status=active
Authorization: Bearer <admin_token>
```

**响应**:
```json
{
  "success": true,
  "data": {
    "markets": [...],
    "total": 150,
    "page": 1,
    "limit": 20
  }
}
```

---

### 3.2 创建 NBA 市场

```
POST /admin/markets/create-nba
Authorization: Bearer <admin_token>
Content-Type: application/json
```

**请求参数**:

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| game_id | int | 是 | NBA 比赛ID |
| home_team | string | 是 | 主队名称 |
| away_team | string | 是 | 客队名称 |
| start_time | string | 是 | 开始时间 |

**响应**: 同创建市场

---

### 3.3 停用市场

```
POST /admin/markets/{id}/deactivate
Authorization: Bearer <admin_token>
```

**响应**:
```json
{
  "success": true,
  "data": {
    "id": 1,
    "status": "cancelled"
  }
}
```

---

### 3.4 结算市场

```
POST /admin/markets/{id}/settle
Authorization: Bearer <admin_token>
Content-Type: application/json
```

**请求参数**:

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| winning_option | int | 是 | 获胜选项 (1=A, 2=B) |

**请求示例**:
```json
{
  "winning_option": 1
}
```

**响应**:
```json
{
  "success": true,
  "data": {
    "market_id": 1,
    "status": "settled",
    "winning_option": 1
  }
}
```

---

### 3.5 结算市场和订单

```
POST /admin/markets/{id}/settle-and-orders
Authorization: Bearer <admin_token>
Content-Type: application/json
```

**请求参数**: 同结算市场

**响应**:
```json
{
  "success": true,
  "data": {
    "market": {
      "id": 1,
      "status": "settled",
      "winning_option": 1
    },
    "settlements": [
      {
        "order_id": 10001,
        "is_winner": true,
        "payout": "185.00",
        "pnl": "85.00"
      },
      {
        "order_id": 10002,
        "is_winner": false,
        "payout": "0",
        "pnl": "-100.00"
      }
    ],
    "total_settled": 270,
    "total_winners": 150,
    "total_payout": "27750.00"
  }
}
```

---

### 3.6 绑定链上市场

```
POST /admin/markets/{id}/bind_onchain
Authorization: Bearer <admin_token>
Content-Type: application/json
```

**请求参数**:

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| onchain_market_id | int | 是 | 链上市场ID |
| market_address | string | 否 | 市场合约地址 |

**响应**:
```json
{
  "success": true,
  "data": {
    "id": 1,
    "onchain_market_id": 123,
    "market_address": "0x..."
  }
}
```

---

### 3.7 获取绑定建议

```
GET /admin/markets/binding-suggestions
Authorization: Bearer <admin_token>
```

**响应**:
```json
{
  "success": true,
  "data": [
    {
      "local_market_id": 1,
      "title": "Lakers vs Warriors",
      "suggested_onchain_id": 123,
      "match_score": 0.95
    }
  ]
}
```

---

### 3.8 重试链上结算

```
POST /admin/markets/{id}/onchain-settle-retry
Authorization: Bearer <admin_token>
```

**响应**:
```json
{
  "success": true,
  "data": {
    "tx_hash": "0x...",
    "status": "pending"
  }
}
```

---

## 4. 链上操作接口

### 4.1 创建链上市场

```
POST /admin/onchain/markets/create
Authorization: Bearer <admin_token>
Content-Type: application/json
```

**请求参数**:

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| title | string | 是 | 市场标题 |
| description | string | 否 | 描述 |
| option_a | string | 是 | 选项A |
| option_b | string | 是 | 选项B |
| start_time | int | 是 | 开始时间 (Unix) |
| end_time | int | 是 | 结束时间 (Unix) |

**响应**:
```json
{
  "success": true,
  "data": {
    "onchain_market_id": 123,
    "tx_hash": "0x...",
    "market_address": "0x..."
  }
}
```

---

### 4.2 更新链上市场状态

```
PUT /admin/onchain/markets/{id}/status
Authorization: Bearer <admin_token>
Content-Type: application/json
```

**请求参数**:

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| status | string | 是 | 新状态 (active/closed) |

**响应**:
```json
{
  "success": true,
  "data": {
    "tx_hash": "0x...",
    "new_status": "active"
  }
}
```

---

### 4.3 链上结算市场

```
POST /admin/onchain/markets/{id}/settle
Authorization: Bearer <admin_token>
Content-Type: application/json
```

**请求参数**:

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| result | int | 是 | 结算结果 (1=A, 2=B) |

**响应**:
```json
{
  "success": true,
  "data": {
    "tx_hash": "0x...",
    "settlement_result": "OptionA"
  }
}
```

---

### 4.4 取消链上市场

```
POST /admin/onchain/markets/{id}/cancel
Authorization: Bearer <admin_token>
```

**响应**:
```json
{
  "success": true,
  "data": {
    "tx_hash": "0x..."
  }
}
```

---

### 4.5 提取平台费用

```
POST /admin/onchain/markets/{id}/withdraw-fee
Authorization: Bearer <admin_token>
```

**响应**:
```json
{
  "success": true,
  "data": {
    "tx_hash": "0x...",
    "amount": "1000.00"
  }
}
```

---

## 5. 公共链上接口

### 5.1 公共创建市场

```
POST /onchain/public/markets/create
X-Service-Token: <service_token>
Content-Type: application/json
```

**参数**: 同管理员创建

---

### 5.2 公共绑定市场

```
POST /onchain/public/markets/{id}/bind
X-Service-Token: <service_token>
Content-Type: application/json
```

**参数**: 同管理员绑定

---

## 6. 兼容层接口

### 6.1 获取前端市场列表

```
GET /compat/markets?page=1&page_size=50
```

**响应**:
```json
{
  "success": true,
  "data": [
    {
      "fixture_id": "1001",
      "market_id": 1,
      "title": "Lakers vs Warriors",
      "home_team": "Lakers",
      "away_team": "Warriors",
      "home_odds": 1.85,
      "away_odds": 2.10,
      "status": "active",
      "start_time": "2026-01-13T20:00:00Z"
    }
  ]
}
```

---

## 7. 错误码

| 错误码 | HTTP | 说明 |
|-------|------|-----|
| MARKET_NOT_FOUND | 404 | 市场不存在 |
| MARKET_NOT_ACTIVE | 400 | 市场未激活 |
| INVALID_STATUS_TRANSITION | 400 | 非法状态转换 |
| CONFLICT | 409 | 版本冲突 |
| INVALID_TIME_RANGE | 400 | 时间范围无效 |
| ALREADY_SETTLED | 400 | 已结算 |
| CHAIN_ERROR | 500 | 链上操作失败 |
