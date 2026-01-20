---
status: 已审核
version: 1.0
last_updated: 2026-01-13
module: 管理后台
---

# 管理后台模块

## 1. 模块概述

管理后台模块提供系统管理功能，包括仪表盘、用户管理、订单管理、市场管理等。

### 1.1 核心功能

| 功能 | 说明 |
|-----|-----|
| 仪表盘 | 系统统计概览、待处理事项 |
| 用户管理 | 用户列表、状态管理、黑白名单 |
| 订单管理 | 订单列表、取消、结算 |
| 市场管理 | 市场 CRUD、结算操作 |
| 审计日志 | 操作日志查询 |
| 轮播图 | 首页轮播图管理 |

### 1.2 文件清单

| 文件 | 说明 |
|-----|-----|
| `src/routes/admin_auth.rs` | 管理员认证 |
| `src/routes/admin_dashboard.rs` | 仪表盘 |
| `src/routes/admin_users.rs` | 用户管理 |
| `src/routes/admin_orders.rs` | 订单管理 |
| `src/routes/admin_markets.rs` | 市场管理 |
| `src/routes/admin_audit.rs` | 审计日志 |
| `src/routes/admin_carousel.rs` | 轮播图 |
| `src/routes/admin_nba.rs` | NBA 数据导入 |

---

## 2. API 接口

### 2.1 仪表盘

```
GET /api/v1/admin/dashboard/stats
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
    "pending_orders": 500
  }
}
```

```
GET /api/v1/admin/dashboard/pending-orders?limit=10
GET /api/v1/admin/dashboard/pending-markets?limit=10
GET /api/v1/admin/dashboard/order-trends
GET /api/v1/admin/dashboard/market-distribution
```

### 2.2 用户管理

```
GET /api/v1/admin/users?page=1&limit=20
GET /api/v1/admin/users/{id}
PUT /api/v1/admin/users/{id}/status
POST /api/v1/admin/users/{id}/blacklist
POST /api/v1/admin/users/{id}/whitelist
GET /api/v1/admin/users/{id}/stats
```

### 2.3 订单管理

```
GET /api/v1/admin/orders?page=1&limit=20&status=placed
GET /api/v1/admin/orders/{id}
POST /api/v1/admin/orders/{id}/cancel
POST /api/v1/admin/orders/{id}/settle
```

### 2.4 市场管理

```
GET /api/v1/admin/markets?page=1&limit=20
POST /api/v1/admin/markets
GET /api/v1/admin/markets/{id}
PUT /api/v1/admin/markets/{id}
POST /api/v1/admin/markets/{id}/settle
POST /api/v1/admin/markets/{id}/settle-and-orders
POST /api/v1/admin/markets/{id}/deactivate
POST /api/v1/admin/markets/{id}/bind_onchain
```

### 2.5 审计日志

```
GET /api/v1/admin/audit?page=1&limit=50&action=order.create
```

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
        "payload_json": { ... },
        "created_at": "2026-01-13T10:00:00Z"
      }
    ],
    "total": 5000
  }
}
```

### 2.6 轮播图

```
GET /api/v1/admin/carousel
POST /api/v1/admin/carousel
PUT /api/v1/admin/carousel/{id}
DELETE /api/v1/admin/carousel/{id}
```

---

## 3. 模块规格

### 3.1 admin_dashboard.rs 函数

| 函数 | 路由 | 说明 |
|-----|-----|-----|
| `get_stats` | GET /admin/dashboard/stats | 统计概览 |
| `get_pending_orders` | GET /admin/dashboard/pending-orders | 待处理订单 |
| `get_pending_markets` | GET /admin/dashboard/pending-markets | 待处理市场 |
| `get_order_trends` | GET /admin/dashboard/order-trends | 订单趋势 |
| `get_market_distribution` | GET /admin/dashboard/market-distribution | 市场分布 |

### 3.2 admin_users.rs 函数

| 函数 | 路由 | 说明 |
|-----|-----|-----|
| `list_users` | GET /admin/users | 用户列表 |
| `get_user_detail` | GET /admin/users/{id} | 用户详情 |
| `update_user_status` | PUT /admin/users/{id}/status | 更新状态 |
| `set_blacklist` | POST /admin/users/{id}/blacklist | 加黑名单 |
| `set_whitelist` | POST /admin/users/{id}/whitelist | 加白名单 |
| `get_user_stats` | GET /admin/users/{id}/stats | 用户统计 |

### 3.3 admin_orders.rs 函数

| 函数 | 路由 | 说明 |
|-----|-----|-----|
| `list_orders` | GET /admin/orders | 订单列表 |
| `get_order_detail` | GET /admin/orders/{id} | 订单详情 |
| `cancel_order` | POST /admin/orders/{id}/cancel | 取消订单 |
| `settle_order` | POST /admin/orders/{id}/settle | 结算订单 |

---

## 4. 认证要求

所有管理后台接口需要管理员 JWT Token:

```
Authorization: Bearer <admin_token>
```

管理员 Token 通过 `/api/v1/admin/auth/login` 获取。
