---
status: 已审核
version: 1.0
last_updated: 2026-01-13
module: 订单系统
---

# 订单系统 - API 接口文档

## 1. 概述

本文档定义订单系统的所有 API 接口。

**Base URL**: `/api/v1`

**认证方式**: JWT Token (部分接口需要)

---

## 2. 下单接口

### 2.1 创建订单 (按钱包地址)

> 前端主要使用此接口下单

**请求**:
```
POST /orders/address
Authorization: Bearer <token>
Content-Type: application/json
```

**请求参数**:

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| wallet_address | string | 是 | 钱包地址 (0x...) |
| market_id | int | 是 | 市场 ID |
| amount | string | 是 | 投注金额 |
| option | int | 是 | 投注选项 (1=主队, 2=客队) |
| order_type | string | 否 | 订单类型 (market/limit)，默认 market |
| submitted_odds | string | 否 | 提交赔率 (市价单) |
| limit_odds | string | 否 | 目标赔率 (限价单) |
| signature | string | 否 | 交易签名 (上链需要) |
| leverage | int | 否 | 杠杆倍数 (1-10)，默认 1 |

**请求示例**:
```json
{
  "wallet_address": "0x1234567890abcdef1234567890abcdef12345678",
  "market_id": 1,
  "amount": "100",
  "option": 1,
  "order_type": "market",
  "submitted_odds": "1.85",
  "leverage": 1
}
```

**成功响应**:
```json
{
  "success": true,
  "data": {
    "id": 1,
    "order_id": 10001,
    "user_id": 1,
    "market_id": 1,
    "fixture_id": 1001,
    "amount": "100",
    "odds": "1.85",
    "option": 1,
    "status": "placed",
    "order_type": "market",
    "leverage": 1,
    "margin": "100",
    "created_at": "2026-01-13T10:00:00Z"
  }
}
```

**错误响应**:

| 错误码 | HTTP | 说明 |
|-------|------|-----|
| MARKET_NOT_FOUND | 404 | 市场不存在 |
| MARKET_NOT_ACTIVE | 400 | 市场未激活 |
| INSUFFICIENT_BALANCE | 400 | 余额不足 |
| INVALID_ODDS | 400 | 赔率无效或过期 |
| INVALID_OPTION | 400 | 选项必须是 1 或 2 |

---

### 2.2 创建订单 (按用户ID)

> 内部使用，用户 ID 已知时调用

**请求**:
```
POST /orders
Content-Type: application/json
```

**请求参数**:

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| user_id | int | 是 | 用户 ID |
| market_id | int | 是 | 市场 ID |
| amount | string | 是 | 投注金额 |
| odds | string | 是 | 成交赔率 |
| option | int | 是 | 投注选项 |

**响应**: 同 2.1

---

### 2.3 获取签名消息模板

> 用于前端生成签名

**请求**:
```
GET /orders/sign-message?market_id=1&amount=100&option=1&wallet_address=0x...
```

**参数**:

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| market_id | int | 是 | 市场 ID |
| amount | string | 是 | 投注金额 |
| option | int | 是 | 投注选项 |
| wallet_address | string | 是 | 钱包地址 |

**响应**:
```json
{
  "success": true,
  "data": {
    "message": "Place order on KMarket\nMarket: 1\nAmount: 100\nOption: 1\nTimestamp: 1736762400",
    "hash": "0x1234567890abcdef..."
  }
}
```

---

## 3. 订单查询接口

### 3.1 获取订单详情

**请求**:
```
GET /orders/{id}
```

**响应**:
```json
{
  "success": true,
  "data": {
    "id": 1,
    "order_id": 10001,
    "user_id": 1,
    "market_id": 1,
    "fixture_id": 1001,
    "amount": "100",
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
    "closed_at": null,
    "leverage": 1,
    "margin": "100",
    "liquidation_price": null
  }
}
```

---

### 3.2 获取用户订单列表

**请求**:
```
GET /users/{address}/orders?page=1&limit=10&status=placed
```

**参数**:

| 参数 | 类型 | 必填 | 默认 | 说明 |
|-----|-----|-----|-----|-----|
| page | int | 否 | 1 | 页码 |
| limit | int | 否 | 10 | 每页数量 |
| status | string | 否 | - | 状态筛选 |

**响应**:
```json
{
  "success": true,
  "data": {
    "orders": [
      {
        "id": 1,
        "order_id": 10001,
        "market_id": 1,
        "amount": "100",
        "odds": "1.85",
        "option": 1,
        "status": "placed",
        "created_at": "2026-01-13T10:00:00Z"
      }
    ],
    "total": 25,
    "page": 1,
    "limit": 10
  }
}
```

---

### 3.3 获取用户统计

**请求**:
```
GET /users/{address}/stats
```

**响应**:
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

## 4. 平仓接口

### 4.1 获取平仓报价

> 获取订单的实时平仓报价，包含根据当前赔率计算的盈亏金额。

**请求**:
```
GET /orders/{id}/cash-out-quote?wallet_address=0x...
```

**参数**:

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| wallet_address | string | 否 | 订单所有者钱包（可选，用于验证所有权）|

**响应**:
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

**响应字段说明**:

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

**计算公式**:
```
odds_ratio = current_odds / entry_odds
raw_cash_out = margin × odds_ratio
cash_out_value = raw_cash_out × (1 - fee_rate)
profit = cash_out_value - margin
```

---

### 4.2 执行平仓

> 执行平仓操作，将根据当前赔率结算盈亏，并将平仓价值退还给用户。

**请求**:
```
POST /orders/{id}/cash-out
Authorization: Bearer <token>
Content-Type: application/json
```

**请求参数**:

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| wallet_address | string | 是 | 订单所有者钱包地址 |
| expected_value | float | 是 | 预期平仓价值（用于滑点保护）|
| slippage_bps | int | 是 | 滑点容忍度（基点，100 = 1%）|

**请求示例**:
```json
{
  "wallet_address": "0x1234...abcd",
  "expected_value": 105.95,
  "slippage_bps": 100
}
```

**成功响应**:
```json
{
  "success": true,
  "data": {
    "order_id": 10001,
    "status": "cancelled",
    "cash_out_value": 105.95,
    "entry_odds": 1.85,
    "exit_odds": 2.00,
    "profit": 5.95,
    "fee": 2.16,
    "slippage": 0.00
  }
}
```

**响应字段说明**:

| 字段 | 类型 | 说明 |
|-----|-----|-----|
| cash_out_value | float | 退还给用户的金额 |
| entry_odds | float | 入场赔率 |
| exit_odds | float | 平仓时赔率 |
| profit | float | 盈亏金额（正=盈利，负=亏损）|
| fee | float | 扣除的手续费 |
| slippage | float | 实际滑点金额 |

**错误响应**:

| 错误码 | HTTP | 说明 |
|-------|------|-----|
| INVALID_ORDER_STATUS | 400 | 订单状态不是 placed |
| FORBIDDEN | 403 | 非订单所有者 |
| SLIPPAGE_EXCEEDED | 400 | 价格变动超出容忍范围 |
| ORDER_NOT_FOUND | 404 | 订单不存在 |

---

## 5. 订单管理接口

### 5.1 更新订单状态

**请求**:
```
PUT /orders/{id}
Content-Type: application/json
```

**请求参数**:

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| status | string | 是 | 新状态 |
| expected_version | int | 是 | 当前版本（乐观锁）|

**响应**:
```json
{
  "success": true,
  "data": {
    "id": 1,
    "status": "cancelled",
    "version": 2
  }
}
```

---

### 5.2 删除订单

**请求**:
```
DELETE /orders/{id}
```

**响应**:
```json
{
  "success": true,
  "data": null
}
```

---

## 6. 奖励领取接口

### 6.1 领取订单奖励

> 异步化的订单奖励领取接口，创建 payout_claim 记录后立即返回

**请求**:
```
POST /orders/{id}/claim
Authorization: Bearer <token>
Content-Type: application/json
```

**请求参数**:

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| wallet_address | string | 是 | 接收奖励的钱包地址 |

**请求示例**:
```json
{
  "wallet_address": "0x1234...abcd"
}
```

**响应**:
```json
{
  "success": true,
  "data": {
    "claim_id": 123,
    "order_id": 10001,
    "amount": "185.00",
    "status": "pending",
    "message": "Claim submitted, processing..."
  }
}
```

---

### 6.2 查询领奖状态

**请求**:
```
GET /orders/{id}/claim-status
```

**响应**:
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

**状态说明**:

| 状态 | 说明 |
|-----|-----|
| pending | 等待处理 |
| processing | 正在上链 |
| confirmed | 已确认 |
| failed | 失败 |

---

## 7. 兼容层接口

> 前端 database.ts 使用的接口，数据格式已适配

### 7.1 获取用户持仓

**请求**:
```
GET /compat/users/{address}/positions?status=open&fixture_id=1001&page=1&limit=10
```

**参数**:

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| status | string | 否 | open/closed/all |
| fixture_id | string | 否 | 市场过滤 |
| page | int | 否 | 页码 |
| limit | int | 否 | 每页数量 |

**响应**:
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
        "leverage": 1,
        "margin": "100.00",
        "created_at": "2026-01-13T10:00:00Z"
      }
    ],
    "total": 5
  }
}
```

---

### 7.2 按钱包查询持仓

**请求**:
```
GET /compat/positions/by-wallet?wallet_address=0x...&status=open&fixture_id=1001
```

**响应**: 同 7.1

---

### 7.3 创建持仓

**请求**:
```
POST /compat/positions
Authorization: Bearer <token>
Content-Type: application/json
```

**请求参数**:

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| wallet_address | string | 是 | 钱包地址 |
| fixture_id | string | 是 | 市场 ID |
| side | string | 是 | home/away |
| amount | string | 是 | 投注金额 |
| odds | float | 是 | 成交赔率 |
| signature | string | 否 | 签名 |
| leverage | int | 否 | 杠杆倍数 |

**响应**:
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

### 7.4 关闭持仓

**请求**:
```
POST /compat/positions/close
Authorization: Bearer <token>
Content-Type: application/json
```

**请求参数**:

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| position_id | string | 是 | 持仓 ID |
| wallet_address | string | 是 | 钱包地址 |

**响应**:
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

## 8. 错误码汇总

| 错误码 | HTTP | 说明 |
|-------|------|-----|
| MARKET_NOT_FOUND | 404 | 市场不存在 |
| MARKET_NOT_ACTIVE | 400 | 市场未激活 |
| ORDER_NOT_FOUND | 404 | 订单不存在 |
| INSUFFICIENT_BALANCE | 400 | 余额不足 |
| INVALID_ODDS | 400 | 赔率无效 |
| ODDS_STALE | 400 | 赔率数据过期 |
| SLIPPAGE_EXCEEDED | 400 | 超出滑点容忍 |
| INVALID_ORDER_STATUS | 400 | 订单状态不允许此操作 |
| INVALID_OPTION | 400 | 投注选项无效 |
| FORBIDDEN | 403 | 无权限操作此订单 |
| CONFLICT | 409 | 乐观锁冲突，请重试 |
| ORDER_ALREADY_SETTLED | 400 | 订单已结算 |
| ORDER_ALREADY_CLAIMED | 400 | 奖励已领取 |
