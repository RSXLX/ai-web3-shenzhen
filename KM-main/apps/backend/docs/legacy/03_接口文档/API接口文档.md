---
status: 已审核
version: 1.0
last_updated: 2026-01-13
reviewer: 系统生成
---

# KMarket 后端 API 接口文档

## 1. 概述

### 1.1 基础信息

| 项目 | 说明 |
|-----|-----|
| Base URL | `/api/v1` |
| 协议 | HTTP/HTTPS |
| 数据格式 | JSON |
| 字符编码 | UTF-8 |

### 1.2 认证方式

大部分接口需要 JWT Token 认证：

```
Authorization: Bearer <token>
```

或通过 Cookie：
```
Cookie: token=<token>
```

### 1.3 响应格式

**成功响应**：
```json
{
  "success": true,
  "data": { ... }
}
```

**错误响应**：
```json
{
  "success": false,
  "code": "ERROR_CODE",
  "message": "错误描述"
}
```

---

## 2. 用户认证 API

### 2.1 获取 SIWE Nonce

**请求**：
```
GET /auth/siwe/nonce?address={address}
```

**参数**：

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| address | string | 是 | 钱包地址 (0x...) |

**响应**：
```json
{
  "success": true,
  "data": {
    "nonce": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
    "message": "Sign in to KMarket with Ethereum.\n\nNonce: a1b2c3d4...\nIssued At: 2026-01-13T10:00:00Z\nExpiration Time: 2026-01-13T10:10:00Z"
  }
}
```

---

### 2.2 验证 SIWE 签名

**请求**：
```
POST /auth/siwe/verify
Content-Type: application/json

{
  "message": "Sign in to KMarket...",
  "signature": "0x..."
}
```

**响应**：
```json
{
  "success": true,
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "user": {
      "id": 1,
      "address": "0x1234...abcd",
      "username": null
    }
  }
}
```

---

### 2.3 钱包登录 (简化版)

**请求**：
```
POST /auth/wallet/login
Content-Type: application/json

{
  "address": "0x1234...abcd",
  "message": "Login message",
  "signature": "0x..."
}
```

**响应**：
```json
{
  "success": true,
  "data": {
    "token": "eyJ...",
    "user_id": 1
  }
}
```

---

### 2.4 登出

**请求**：
```
POST /auth/logout
```

**响应**：
```json
{
  "success": true,
  "data": null
}
```

---

## 3. 市场 API

### 3.1 获取市场列表

**请求**：
```
GET /markets?page={page}&page_size={page_size}&status={status}
```

**参数**：

| 参数 | 类型 | 必填 | 默认值 | 说明 |
|-----|-----|-----|-------|-----|
| page | int | 否 | 1 | 页码 |
| page_size | int | 否 | 50 | 每页数量 |
| status | string | 否 | - | 状态过滤 |

**响应**：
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
      "start_time": "2026-01-13T20:00:00Z",
      "end_time": "2026-01-13T23:00:00Z",
      "status": "active",
      "winning_option": null,
      "home_name": "Lakers",
      "away_name": "Warriors",
      "odds_home_bps": 1850,
      "odds_away_bps": 2100
    }
  ]
}
```

---

### 3.2 获取市场详情

**请求**：
```
GET /markets/{id}
```

**响应**：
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
    "odds_home_bps": 1850,
    "odds_away_bps": 2100,
    "live_odds_home_bps": 1900,
    "live_odds_away_bps": 2050
  }
}
```

---

### 3.3 获取市场统计

**请求**：
```
GET /markets/{id}/stats
```

**响应**：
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

### 3.4 创建市场

**请求**：
```
POST /markets
Authorization: Bearer <admin_token>
Content-Type: application/json

{
  "title": "Lakers vs Warriors",
  "description": "NBA Regular Season",
  "option_a": "Lakers",
  "option_b": "Warriors",
  "start_time": "2026-01-13T20:00:00Z",
  "end_time": "2026-01-13T23:00:00Z",
  "home_name": "Lakers",
  "away_name": "Warriors",
  "odds_home_bps": 1850,
  "odds_away_bps": 2100
}
```

**响应**：
```json
{
  "success": true,
  "data": {
    "id": 1,
    "market_id": 1001,
    ...
  }
}
```

---

### 3.5 更新市场状态

**请求**：
```
PUT /markets/{id}
Authorization: Bearer <admin_token>
Content-Type: application/json

{
  "status": "active",
  "expected_version": 1
}
```

**响应**：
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

## 4. 订单 API

### 4.1 创建订单 (按用户ID)

**请求**：
```
POST /orders
Content-Type: application/json

{
  "user_id": 1,
  "market_id": 1,
  "amount": "100.00",
  "odds": "1.85",
  "option": 1
}
```

**响应**：
```json
{
  "success": true,
  "data": {
    "id": 1,
    "order_id": 10001,
    "user_id": 1,
    "market_id": 1,
    "amount": "100.00",
    "odds": "1.85",
    "option": 1,
    "status": "placed",
    "created_at": "2026-01-13T10:00:00Z"
  }
}
```

---

### 4.2 创建订单 (按钱包地址)

**请求**：
```
POST /orders/address
Authorization: Bearer <token>
Content-Type: application/json

{
  "wallet_address": "0x1234...abcd",
  "market_id": 1,
  "amount": "100.00",
  "option": 1,
  "order_type": "market",
  "submitted_odds": "1.85",
  "signature": "0x...",
  "leverage": 1
}
```

**参数说明**：

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| wallet_address | string | 是 | 钱包地址 |
| market_id | int | 是 | 市场ID |
| amount | string | 是 | 下注金额 |
| option | int | 是 | 投注选项 (1=A, 2=B) |
| order_type | string | 否 | 订单类型 (market/limit) |
| submitted_odds | string | 否 | 提交赔率 |
| limit_odds | string | 否 | 限价单目标赔率 |
| signature | string | 否 | 签名 |
| leverage | int | 否 | 杠杆倍数 |

**响应**：
```json
{
  "success": true,
  "data": {
    "id": 1,
    "order_id": 10001,
    "market_id": 1,
    "amount": "100.00",
    "odds": "1.85",
    "option": 1,
    "status": "placed",
    "order_type": "market",
    "onchain_status": null
  }
}
```

---

### 4.3 获取签名消息模板

**请求**：
```
GET /orders/sign-message?market_id=1&amount=100&option=1&wallet_address=0x...
```

**响应**：
```json
{
  "success": true,
  "data": {
    "message": "Place order on KMarket\nMarket: 1\nAmount: 100\nOption: 1\nTimestamp: 1736762400",
    "hash": "0x..."
  }
}
```

---

### 4.4 获取订单详情

**请求**：
```
GET /orders/{id}
```

**响应**：
```json
{
  "success": true,
  "data": {
    "id": 1,
    "order_id": 10001,
    "user_id": 1,
    "market_id": 1,
    "fixture_id": 1001,
    "amount": "100.00",
    "odds": "1.85",
    "option": 1,
    "status": "placed",
    "version": 1,
    "created_at": "2026-01-13T10:00:00Z",
    "updated_at": "2026-01-13T10:00:00Z",
    "order_type": "market",
    "limit_odds": null,
    "close_price": null,
    "close_pnl": null,
    "leverage": 1,
    "margin": null,
    "liquidation_price": null
  }
}
```

---

### 4.5 获取用户订单

**请求**：
```
GET /users/{address}/orders?page=1&limit=10&status=placed
```

**参数**：

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| page | int | 否 | 页码 |
| limit | int | 否 | 每页数量 |
| status | string | 否 | 状态过滤 |

**响应**：
```json
{
  "success": true,
  "data": {
    "orders": [...],
    "total": 25,
    "page": 1,
    "limit": 10
  }
}
```

---

### 4.6 获取用户统计

**请求**：
```
GET /users/{address}/stats
```

**响应**：
```json
{
  "success": true,
  "data": {
    "total_orders": 50,
    "total_amount": "5000.00",
    "total_pnl": "1200.00",
    "win_rate": 0.65
  }
}
```

---

### 4.7 获取平仓报价

> 获取订单的实时平仓报价，包含根据当前赔率计算的盈亏金额。

**请求**：
```
GET /orders/{id}/cash-out-quote?wallet_address=0x...
```

**参数说明**：

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| wallet_address | string | 否 | 订单所有者钱包（可选，用于验证所有权）|

**响应**：
```json
{
  "success": true,
  "data": {
    "order_id": 10001,
    "entry_odds": 1.85,
    "current_odds": 2.00,
    "amount": 100.00,
    "margin": 100.00,
    "leverage": 1,
    "cash_out_value": 105.95,
    "profit": 5.95,
    "profit_rate": 0.0595,
    "fee_rate": 0.02,
    "fee_amount": 2.16,
    "valid_until": "2026-01-13T10:00:05Z"
  }
}
```

**响应字段说明**：

| 字段 | 类型 | 说明 |
|-----|-----|-----|
| entry_odds | float | 入场赔率 |
| current_odds | float | 当前实时赔率 |
| cash_out_value | float | 平仓可得金额（用户最终拿回的钱）|
| profit | float | 盈亏金额（正=盈利，负=亏损）|
| profit_rate | float | 盈亏率（基于保证金）|
| fee_rate | float | 手续费率 (2%) |
| fee_amount | float | 手续费金额 |
| valid_until | string | 报价有效期 (5秒) |

**计算公式**：
```
odds_ratio = current_odds / entry_odds
raw_cash_out = margin × odds_ratio
cash_out_value = raw_cash_out × (1 - fee_rate)
profit = cash_out_value - margin
```

---

### 4.8 执行平仓

> 执行平仓操作，将根据当前赔率结算盈亏，并将平仓价值退还给用户。

**请求**：
```
POST /orders/{id}/cash-out
Authorization: Bearer <token>
Content-Type: application/json

{
  "wallet_address": "0x1234...abcd",
  "expected_value": 105.95,
  "slippage_bps": 100
}
```

**请求参数**：

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| wallet_address | string | 是 | 订单所有者钱包地址 |
| expected_value | float | 是 | 预期平仓价值（用于滑点保护）|
| slippage_bps | int | 是 | 滑点容忍度（基点，100 = 1%）|

**成功响应**：
```json
{
  "success": true,
  "data": {
    "order_id": 10001,
    "status": "cashed_out",
    "cash_out_value": 105.95,
    "entry_odds": 1.85,
    "exit_odds": 2.00,
    "profit": 5.95,
    "fee": 2.16,
    "slippage": 0.00
  }
}
```

**响应字段说明**：

| 字段 | 类型 | 说明 |
|-----|-----|-----|
| cash_out_value | float | 退还给用户的金额 |
| entry_odds | float | 入场赔率 |
| exit_odds | float | 平仓时赔率 |
| profit | float | 盈亏金额（正=盈利，负=亏损）|
| fee | float | 扣除的手续费 |
| slippage | float | 实际滑点金额 |

**错误响应**：

| 错误码 | HTTP | 说明 |
|-------|------|-----|
| INVALID_ORDER_STATUS | 400 | 订单状态不是 placed |
| FORBIDDEN | 403 | 非订单所有者 |
| SLIPPAGE_EXCEEDED | 400 | 价格变动超出容忍范围 |
| ORDER_NOT_FOUND | 404 | 订单不存在 |

---


### 4.9 领取订单奖励

**请求**：
```
POST /orders/{id}/claim
Authorization: Bearer <token>
Content-Type: application/json

{
  "wallet_address": "0x..."
}
```

**响应**：
```json
{
  "success": true,
  "data": {
    "claim_id": 123,
    "order_id": 10001,
    "amount": "185.00",
    "status": "pending"
  }
}
```

---

### 4.10 查询领奖状态

**请求**：
```
GET /orders/{id}/claim-status
```

**响应**：
```json
{
  "success": true,
  "data": {
    "claim_id": 123,
    "status": "confirmed",
    "tx_hash": "0x...",
    "confirmed_at": "2026-01-13T10:10:00Z"
  }
}
```

---

## 5. 用户 API

### 5.1 获取用户资料

**请求**：
```
GET /users/{address}/profile
```

**响应**：
```json
{
  "success": true,
  "data": {
    "id": 1,
    "address": "0x1234...abcd",
    "username": "player1",
    "email": "player@example.com",
    "twitter_username": "@player1",
    "avatar_url": "/uploads/avatars/1.png",
    "created_at": "2026-01-01T00:00:00Z"
  }
}
```

---

### 5.2 更新用户资料

**请求**：
```
PUT /users/{address}/profile
Authorization: Bearer <token>
Content-Type: application/json

{
  "username": "newname",
  "email": "newemail@example.com",
  "twitter_username": "@newhandle",
  "expected_version": 1
}
```

**响应**：
```json
{
  "success": true,
  "data": {
    "id": 1,
    "username": "newname",
    "version": 2
  }
}
```

---

### 5.3 上传头像

**请求**：
```
POST /users/{address}/avatar
Authorization: Bearer <token>
Content-Type: multipart/form-data

file: <image_file>
```

**响应**：
```json
{
  "success": true,
  "data": {
    "avatar_url": "/uploads/avatars/1_1736762400.png"
  }
}
```

---

### 5.4 获取 KMARK 余额

**请求**：
```
GET /users/{address}/balance
```

**响应**：
```json
{
  "success": true,
  "data": {
    "address": "0x1234...abcd",
    "balance": "100000000000000000000000",
    "balance_formatted": "100000.00"
  }
}
```

---

### 5.5 重置余额 (管理员)

**请求**：
```
POST /users/{address}/balance/reset
Authorization: Bearer <admin_token>
Content-Type: application/json

{
  "amount": "50000000000000000000000"
}
```

**响应**：
```json
{
  "success": true,
  "data": {
    "new_balance": "50000000000000000000000"
  }
}
```

---

## 6. 实时数据 API

### 6.1 SSE 事件流

**请求**：
```
GET /sports/live/stream?match_id=123
Accept: text/event-stream
```

**事件格式**：
```
event: odds
data: {"match_id":"123","home":1.85,"away":2.10,"ts":"2026-01-13T10:00:00Z"}

event: scores
data: {"match_id":"123","home_score":98,"away_score":95,"period":4}

event: heartbeat
data: {"ts":"2026-01-13T10:00:30Z"}
```

---

### 6.2 获取赔率历史

**请求**：
```
GET /sports/history/odds?match_id=123&limit=100
```

**响应**：
```json
{
  "success": true,
  "data": [
    {
      "ts": "2026-01-13T10:00:00Z",
      "home": 1.85,
      "away": 2.10
    },
    {
      "ts": "2026-01-13T09:55:00Z",
      "home": 1.82,
      "away": 2.15
    }
  ]
}
```

---

### 6.3 获取最新赔率

**请求**：
```
GET /odds_ticks/latest?match_id=123
```

**响应**：
```json
{
  "success": true,
  "data": {
    "id": 12345,
    "match_id": "123",
    "home": 1.85,
    "away": 2.10,
    "ts": "2026-01-13T10:00:00Z",
    "source": "therundown"
  }
}
```

---

### 6.4 发送赔率数据

**请求**：
```
POST /sports/live/odds
Content-Type: application/json

{
  "match_id": "123",
  "home": 1.85,
  "away": 2.10,
  "source": "therundown"
}
```

**响应**：
```json
{
  "success": true,
  "data": "ok"
}
```

---

### 6.5 启动模拟比赛

**请求**：
```
POST /sports/live/sim/start
Authorization: Bearer <admin_token>
Content-Type: application/json

{
  "market_id": 1,
  "duration_seconds": 300
}
```

**响应**：
```json
{
  "success": true,
  "data": {
    "sim_started_at": "2026-01-13T10:00:00Z",
    "sim_ends_at": "2026-01-13T10:05:00Z"
  }
}
```

---

### 6.6 停止模拟比赛

**请求**：
```
POST /sports/live/sim/stop
Authorization: Bearer <admin_token>
Content-Type: application/json

{
  "market_id": 1
}
```

**响应**：
```json
{
  "success": true,
  "data": {
    "final_home_score": 105,
    "final_away_score": 98,
    "winning_option": 1
  }
}
```

---

## 7. 奖励 API

### 7.1 获取奖励配置

**请求**：
```
GET /rewards/config
```

**响应**：
```json
{
  "success": true,
  "data": {
    "daily_checkin_reward": "10",
    "streak_multipliers": [1, 1.2, 1.5, 2.0, 2.5, 3.0, 3.0],
    "max_streak_days": 7
  }
}
```

---

### 7.2 每日签到

**请求**：
```
POST /rewards/checkin
Authorization: Bearer <token>
```

**响应**：
```json
{
  "success": true,
  "data": {
    "reward_amount": "15",
    "current_streak": 3,
    "multiplier": 1.5,
    "next_checkin_available": "2026-01-14T00:00:00Z"
  }
}
```

---

### 7.3 获取奖励状态

**请求**：
```
GET /rewards/status
Authorization: Bearer <token>
```

**响应**：
```json
{
  "success": true,
  "data": {
    "unclaimed_amount": "150",
    "current_streak": 5,
    "last_checkin": "2026-01-13T08:00:00Z",
    "can_checkin_today": false
  }
}
```

---

### 7.4 领取奖励

**请求**：
```
POST /rewards/claim
Authorization: Bearer <token>
Content-Type: application/json

{}
```

**响应**：
```json
{
  "success": true,
  "data": {
    "claimed_amount": "150",
    "tx_hash": "0x...",
    "status": "pending"
  }
}
```

---

### 7.5 获取签到日历

**请求**：
```
GET /rewards/calendar?year=2026&month=1
Authorization: Bearer <token>
```

**响应**：
```json
{
  "success": true,
  "data": {
    "year": 2026,
    "month": 1,
    "checked_days": [1, 2, 3, 5, 6, 7, 10, 11, 12, 13]
  }
}
```

---

## 8. 排行榜 API

### 8.1 获取排行榜

**请求**：
```
GET /leaderboard?page=1&limit=50
```

**响应**：
```json
{
  "success": true,
  "data": {
    "items": [
      {
        "rank": 1,
        "address": "0x1234...abcd",
        "username": "whale",
        "dollar_score": "50000.00",
        "ref_score": "0",
        "pts_score": "1200",
        "multiplier": 1.5,
        "total": "76800.00"
      }
    ],
    "page": 1,
    "limit": 50,
    "total_users": 1000
  }
}
```

---

### 8.2 获取个人排名

**请求**：
```
GET /leaderboard/{address}
```

**响应**：
```json
{
  "success": true,
  "data": {
    "rank": 42,
    "address": "0x1234...abcd",
    "username": "player1",
    "dollar_score": "1500.00",
    "ref_score": "0",
    "pts_score": "50",
    "multiplier": 1.0,
    "total": "1550.00"
  }
}
```

---

## 9. 管理后台 API

### 9.1 管理员登录

**请求**：
```
POST /admin/auth/login
Content-Type: application/json

{
  "email": "admin@example.com",
  "password": "secret"
}
```

**响应**：
```json
{
  "success": true,
  "data": {
    "token": "eyJ..."
  }
}
```

---

### 9.2 获取仪表盘统计

**请求**：
```
GET /admin/dashboard/stats
Authorization: Bearer <admin_token>
```

**响应**：
```json
{
  "success": true,
  "data": {
    "total_users": 5000,
    "total_markets": 150,
    "total_orders": 25000,
    "total_volume": "1500000.00",
    "active_markets": 10,
    "pending_orders": 500
  }
}
```

---

### 9.3 获取待处理订单

**请求**：
```
GET /admin/dashboard/pending-orders?limit=10
Authorization: Bearer <admin_token>
```

**响应**：
```json
{
  "success": true,
  "data": [
    {
      "id": 123,
      "order_id": 10001,
      "user_address": "0x...",
      "market_title": "Lakers vs Warriors",
      "amount": "100.00",
      "status": "placed",
      "created_at": "2026-01-13T10:00:00Z"
    }
  ]
}
```

---

### 9.4 管理市场列表

**请求**：
```
GET /admin/markets?page=1&limit=20&status=active
Authorization: Bearer <admin_token>
```

**响应**：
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

### 9.5 结算市场

**请求**：
```
POST /admin/markets/{id}/settle
Authorization: Bearer <admin_token>
Content-Type: application/json

{
  "winning_option": 1
}
```

**响应**：
```json
{
  "success": true,
  "data": {
    "market_id": 1,
    "winning_option": 1,
    "settled_orders": 150,
    "total_payout": "15000.00"
  }
}
```

---

### 9.6 结算市场和订单

**请求**：
```
POST /admin/markets/{id}/settle-and-orders
Authorization: Bearer <admin_token>
Content-Type: application/json

{
  "winning_option": 1
}
```

**响应**：
```json
{
  "success": true,
  "data": {
    "market": { ... },
    "settlements": [
      {
        "order_id": 10001,
        "is_winner": true,
        "payout": "185.00"
      }
    ]
  }
}
```

---

### 9.7 获取审计日志

**请求**：
```
GET /admin/audit?page=1&limit=50&action=order.create
Authorization: Bearer <admin_token>
```

**响应**：
```json
{
  "success": true,
  "data": {
    "logs": [
      {
        "id": 12345,
        "actor_id": 1,
        "action": "order.create",
        "resource": "orders",
        "resource_id": 10001,
        "payload_json": { ... },
        "created_at": "2026-01-13T10:00:00Z"
      }
    ],
    "total": 5000
  }
}
```

---

## 10. 链上操作 API

### 10.1 创建链上市场

**请求**：
```
POST /admin/onchain/markets/create
Authorization: Bearer <admin_token>
Content-Type: application/json

{
  "title": "Lakers vs Warriors",
  "description": "NBA Game",
  "option_a": "Lakers",
  "option_b": "Warriors",
  "start_time": 1736762400,
  "end_time": 1736773200
}
```

**响应**：
```json
{
  "success": true,
  "data": {
    "onchain_market_id": 1,
    "tx_hash": "0x...",
    "market_address": "0x..."
  }
}
```

---

### 10.2 更新链上市场状态

**请求**：
```
PUT /admin/onchain/markets/{id}/status
Authorization: Bearer <admin_token>
Content-Type: application/json

{
  "status": "active"
}
```

**响应**：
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

### 10.3 链上结算市场

**请求**：
```
POST /admin/onchain/markets/{id}/settle
Authorization: Bearer <admin_token>
Content-Type: application/json

{
  "result": 1
}
```

**响应**：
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

## 11. 兼容层 API

### 11.1 获取前端市场列表

**请求**：
```
GET /compat/markets?page=1&page_size=50
```

**响应**：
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

### 11.2 获取用户持仓

**请求**：
```
GET /compat/users/{address}/positions?status=open&fixture_id=1001&page=1&limit=10
```

**响应**：
```json
{
  "success": true,
  "data": {
    "positions": [
      {
        "id": "10001",
        "fixture_id": "1001",
        "side": "home",
        "amount": "100.00",
        "entry_odds": 1.85,
        "current_odds": 1.90,
        "unrealized_pnl": "2.70",
        "status": "open",
        "created_at": "2026-01-13T10:00:00Z"
      }
    ],
    "total": 5
  }
}
```

---

### 11.3 创建持仓

**请求**：
```
POST /compat/positions
Authorization: Bearer <token>
Content-Type: application/json

{
  "wallet_address": "0x...",
  "fixture_id": "1001",
  "side": "home",
  "amount": "100.00",
  "odds": 1.85,
  "signature": "0x..."
}
```

**响应**：
```json
{
  "success": true,
  "data": {
    "position_id": "10001",
    "fixture_id": "1001",
    "amount": "100.00",
    "odds": 1.85,
    "status": "open"
  }
}
```

---

### 11.4 平仓

**请求**：
```
POST /compat/positions/close
Authorization: Bearer <token>
Content-Type: application/json

{
  "position_id": "10001",
  "wallet_address": "0x..."
}
```

**响应**：
```json
{
  "success": true,
  "data": {
    "position_id": "10001",
    "close_price": "92.00",
    "pnl": "-8.00",
    "status": "closed"
  }
}
```

---

## 12. 错误码说明

| 错误码 | HTTP 状态 | 说明 |
|-------|---------|-----|
| INVALID_INPUT | 400 | 请求参数错误 |
| UNAUTHORIZED | 401 | 未认证或 Token 过期 |
| FORBIDDEN | 403 | 无权限访问 |
| NOT_FOUND | 404 | 资源不存在 |
| CONFLICT | 409 | 资源冲突（乐观锁） |
| INTERNAL_ERROR | 500 | 服务器内部错误 |
| MARKET_NOT_ACTIVE | 400 | 市场未激活 |
| INSUFFICIENT_BALANCE | 400 | 余额不足 |
| INVALID_ODDS | 400 | 赔率无效 |
| ORDER_ALREADY_SETTLED | 400 | 订单已结算 |
| CHAIN_ERROR | 500 | 链上操作失败 |
