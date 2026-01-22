---
status: 已审核
version: 1.0
last_updated: 2026-01-13
module: 管理后台
---

# 管理后台 - API 接口文档

## 1. 概述

本文档定义管理后台模块的所有 API 接口。

**Base URL**: `/api/v1/admin`

**认证**: 所有接口需要管理员 JWT Token

```
Authorization: Bearer <admin_token>
```

---

## 2. 仪表盘接口

### 2.1 获取统计概览

```
GET /admin/dashboard/stats
```

**响应**:
```json
{
  "success": true,
  "data": {
    "total_users": 5000,
    "total_markets": 150,
    "total_orders": 25000,
    "total_volume": "1500000.00",
    "active_markets": 10,
    "pending_orders": 500,
    "today_new_users": 50,
    "today_orders": 200
  }
}
```

---

### 2.2 获取待处理订单

```
GET /admin/dashboard/pending-orders?limit={limit}
```

**参数**:

| 参数 | 类型 | 必填 | 默认 | 说明 |
|-----|-----|-----|-----|-----|
| limit | int | 否 | 10 | 返回数量 |

**响应**:
```json
{
  "success": true,
  "data": [
    {
      "id": 10001,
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

### 2.3 获取待结算市场

```
GET /admin/dashboard/pending-markets?limit={limit}
```

**响应**:
```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "title": "Lakers vs Warriors",
      "status": "closed",
      "end_time": "2026-01-13T23:00:00Z",
      "total_orders": 270
    }
  ]
}
```

---

### 2.4 获取订单趋势

```
GET /admin/dashboard/order-trends?days={days}
```

**参数**:

| 参数 | 类型 | 必填 | 默认 | 说明 |
|-----|-----|-----|-----|-----|
| days | int | 否 | 7 | 统计天数 |

**响应**:
```json
{
  "success": true,
  "data": [
    {"date": "2026-01-07", "count": 150, "volume": "15000.00"},
    {"date": "2026-01-08", "count": 180, "volume": "18000.00"}
  ]
}
```

---

### 2.5 获取市场分布

```
GET /admin/dashboard/market-distribution
```

**响应**:
```json
{
  "success": true,
  "data": {
    "by_status": {
      "pending": 5,
      "active": 10,
      "closed": 20,
      "settled": 115
    },
    "by_sport": {
      "NBA": 140,
      "NFL": 10
    }
  }
}
```

---

## 3. 用户管理接口

### 3.1 获取用户列表

```
GET /admin/users?page={page}&limit={limit}&search={search}
```

**参数**:

| 参数 | 类型 | 必填 | 默认 | 说明 |
|-----|-----|-----|-----|-----|
| page | int | 否 | 1 | 页码 |
| limit | int | 否 | 20 | 每页数量 |
| search | string | 否 | - | 搜索关键词 |

**响应**:
```json
{
  "success": true,
  "data": {
    "users": [
      {
        "id": 1,
        "address": "0x1234...abcd",
        "username": "player1",
        "email": null,
        "status": "active",
        "kmark_balance": "100000.00",
        "created_at": "2026-01-01T00:00:00Z"
      }
    ],
    "total": 5000,
    "page": 1,
    "limit": 20
  }
}
```

---

### 3.2 获取用户详情

```
GET /admin/users/{id}
```

**响应**:
```json
{
  "success": true,
  "data": {
    "id": 1,
    "address": "0x1234...abcd",
    "username": "player1",
    "email": null,
    "status": "active",
    "kmark_balance": "100000.00",
    "twitter_username": null,
    "created_at": "2026-01-01T00:00:00Z",
    "orders_count": 50,
    "total_volume": "5000.00",
    "total_pnl": "1200.00"
  }
}
```

---

### 3.3 更新用户状态

```
PUT /admin/users/{id}/status
Content-Type: application/json
```

**请求参数**:

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| status | string | 是 | 新状态 (active/banned) |

**响应**:
```json
{
  "success": true,
  "data": {
    "id": 1,
    "status": "banned"
  }
}
```

---

### 3.4 设置黑名单

```
POST /admin/users/{id}/blacklist
```

**响应**:
```json
{
  "success": true,
  "data": {
    "id": 1,
    "blacklisted": true
  }
}
```

---

### 3.5 获取用户统计

```
GET /admin/users/{id}/stats
```

**响应**:
```json
{
  "success": true,
  "data": {
    "total_orders": 50,
    "win_count": 30,
    "loss_count": 20,
    "win_rate": 0.6,
    "total_volume": "5000.00",
    "total_pnl": "1200.00"
  }
}
```

---

## 4. 订单管理接口

### 4.1 获取订单列表

```
GET /admin/orders?page={page}&limit={limit}&status={status}&market_id={market_id}
```

**参数**:

| 参数 | 类型 | 必填 | 默认 | 说明 |
|-----|-----|-----|-----|-----|
| page | int | 否 | 1 | 页码 |
| limit | int | 否 | 20 | 每页数量 |
| status | string | 否 | - | 状态筛选 |
| market_id | int | 否 | - | 市场筛选 |

**响应**:
```json
{
  "success": true,
  "data": {
    "orders": [
      {
        "id": 10001,
        "order_id": 10001,
        "user_address": "0x...",
        "market_id": 1,
        "market_title": "Lakers vs Warriors",
        "amount": "100.00",
        "odds": "1.85",
        "option": 1,
        "status": "placed",
        "created_at": "2026-01-13T10:00:00Z"
      }
    ],
    "total": 25000,
    "page": 1,
    "limit": 20
  }
}
```

---

### 4.2 获取订单详情

```
GET /admin/orders/{id}
```

**响应**:
```json
{
  "success": true,
  "data": {
    "id": 10001,
    "order_id": 10001,
    "user_id": 1,
    "user_address": "0x...",
    "market_id": 1,
    "market_title": "Lakers vs Warriors",
    "amount": "100.00",
    "odds": "1.85",
    "option": 1,
    "status": "placed",
    "version": 1,
    "order_type": "market",
    "leverage": 1,
    "margin": "100.00",
    "onchain_status": null,
    "created_at": "2026-01-13T10:00:00Z"
  }
}
```

---

### 4.3 取消订单

```
POST /admin/orders/{id}/cancel
```

**响应**:
```json
{
  "success": true,
  "data": {
    "id": 10001,
    "status": "cancelled",
    "refunded": true
  }
}
```

---

### 4.4 结算订单

```
POST /admin/orders/{id}/settle
Content-Type: application/json
```

**请求参数**:

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| is_winner | bool | 是 | 是否获胜 |

**响应**:
```json
{
  "success": true,
  "data": {
    "id": 10001,
    "status": "settled",
    "payout": "185.00",
    "pnl": "85.00"
  }
}
```

---

## 5. 审计日志接口

### 5.1 获取审计日志

```
GET /admin/audit?page={page}&limit={limit}&action={action}&actor_id={actor_id}
```

**参数**:

| 参数 | 类型 | 必填 | 默认 | 说明 |
|-----|-----|-----|-----|-----|
| page | int | 否 | 1 | 页码 |
| limit | int | 否 | 50 | 每页数量 |
| action | string | 否 | - | 按操作类型筛选 |
| actor_id | int | 否 | - | 按操作者筛选 |

**响应**:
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
        "payload_json": {"amount": "100.00", "market_id": 1},
        "created_at": "2026-01-13T10:00:00Z"
      }
    ],
    "total": 5000,
    "page": 1,
    "limit": 50
  }
}
```

---

## 6. 轮播图管理接口

### 6.1 获取轮播图列表

```
GET /admin/carousel
```

**响应**:
```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "title": "Welcome Banner",
      "image_url": "/images/banner1.jpg",
      "link_url": "/markets",
      "sort_order": 1,
      "is_active": true
    }
  ]
}
```

---

### 6.2 创建轮播图

```
POST /admin/carousel
Content-Type: application/json
```

**请求参数**:

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| title | string | 是 | 标题 |
| image_url | string | 是 | 图片URL |
| link_url | string | 否 | 跳转链接 |
| sort_order | int | 否 | 排序 |
| is_active | bool | 否 | 是否激活 |

**响应**:
```json
{
  "success": true,
  "data": {
    "id": 2,
    "title": "New Banner"
  }
}
```

---

### 6.3 更新轮播图

```
PUT /admin/carousel/{id}
Content-Type: application/json
```

**请求参数**: 同创建

---

### 6.4 删除轮播图

```
DELETE /admin/carousel/{id}
```

---

## 7. NBA 数据管理接口

### 7.1 导入 NBA 赛程

```
POST /admin/nba/import-schedule
Content-Type: application/json
```

**请求参数**:

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| date | string | 是 | 日期 (YYYY-MM-DD) |

**响应**:
```json
{
  "success": true,
  "data": {
    "imported": 10,
    "markets_created": 10
  }
}
```

---

### 7.2 同步 NBA 赔率

```
POST /admin/nba/sync-odds
```

**响应**:
```json
{
  "success": true,
  "data": {
    "synced": 8,
    "failed": 2
  }
}
```

---

## 8. 错误码

| 错误码 | HTTP | 说明 |
|-------|------|-----|
| UNAUTHORIZED | 401 | 未登录 |
| FORBIDDEN | 403 | 权限不足 |
| USER_NOT_FOUND | 404 | 用户不存在 |
| ORDER_NOT_FOUND | 404 | 订单不存在 |
| MARKET_NOT_FOUND | 404 | 市场不存在 |
| INVALID_STATUS | 400 | 状态无效 |
