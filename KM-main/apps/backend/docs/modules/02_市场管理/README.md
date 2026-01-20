---
status: 已审核
version: 1.0
last_updated: 2026-01-13
module: 市场管理
---

# 市场管理模块

## 1. 模块概述

市场管理模块负责预测市场的创建、状态管理和结算。每个市场对应一场 NBA 比赛。

### 1.1 核心功能

| 功能 | 说明 |
|-----|-----|
| 市场创建 | 创建预测市场并关联 NBA 比赛 |
| 状态管理 | 管理市场生命周期状态 |
| 市场结算 | 比赛结束后结算市场 |
| 链上同步 | 可选的链上市场操作 |

### 1.2 文件清单

| 文件 | 说明 |
|-----|-----|
| `src/routes/markets.rs` | 市场公共 API |
| `src/routes/admin_markets.rs` | 管理员市场 API |
| `src/repository/market_repo.rs` | 市场数据访问 |
| `src/models/market.rs` | 市场数据模型 |

---

## 2. 需求设计

### 2.1 市场创建

| ID | 需求 | 优先级 | 状态 |
|----|-----|-------|-----|
| M-001 | 创建本地市场记录 | P0 | ✅ |
| M-002 | 关联 NBA 比赛 api_match_id | P0 | ✅ |
| M-003 | 设置初始赔率 (BPS) | P0 | ✅ |
| M-004 | 可选链上创建 | P0 | ✅ |
| M-005 | 支持主客队信息 | P1 | ✅ |

### 2.2 市场状态

```
Pending ──▶ Active ──▶ Closed ──▶ Settled
              │                     ▲
              └────▶ Cancelled ─────┘
```

| 状态 | 说明 |
|-----|-----|
| Pending | 待激活，不可下单 |
| Active | 进行中，可下单 |
| Closed | 已关闭，不可下单 |
| Settled | 已结算 |
| Cancelled | 已取消 |

### 2.3 市场结算

| ID | 需求 | 优先级 | 状态 |
|----|-----|-------|-----|
| M-006 | 手动结算（指定获胜方）| P0 | ✅ |
| M-007 | 自动结算（比赛结束触发）| P0 | ✅ |
| M-008 | 批量结算订单 | P0 | ✅ |
| M-009 | 链上结算同步 | P0 | ✅ |

---

## 3. 技术设计

### 3.1 数据模型

```rust
pub struct Market {
    pub id: i64,
    pub market_id: i64,          // 业务ID
    pub title: String,
    pub description: Option<String>,
    pub option_a: String,        // 主队
    pub option_b: String,        // 客队
    pub api_match_id: Option<i64>, // NBA 比赛ID
    pub start_time: DateTime<Utc>,
    pub end_time: DateTime<Utc>,
    pub status: MarketStatus,
    pub winning_option: Option<i16>, // 1=A, 2=B
    pub version: i32,            // 乐观锁
    // 队伍信息
    pub home_name: Option<String>,
    pub away_name: Option<String>,
    pub home_score: Option<i32>,
    pub away_score: Option<i32>,
    // 赔率 (BPS)
    pub odds_home_bps: Option<i32>,
    pub odds_away_bps: Option<i32>,
    pub live_odds_home_bps: Option<i32>,
    pub live_odds_away_bps: Option<i32>,
    // 链上
    pub onchain_market_id: Option<i64>,
}
```

### 3.2 结算流程

```
结算请求
    │
    ▼
┌────────────────┐
│ 验证市场状态   │
└───────┬────────┘
        │
        ▼
┌────────────────┐
│ 更新 winning_option │
│ 状态 → Settled │
└───────┬────────┘
        │
        ▼
┌────────────────┐
│ 批量结算订单   │
│ 胜者: 返本金+收益 │
│ 败者: 本金归零  │
└───────┬────────┘
        │
        ▼
┌────────────────┐
│ 更新用户余额   │
└────────────────┘
```

---

## 4. API 接口

### 4.1 获取市场列表

```
GET /api/v1/markets?page=1&page_size=50&status=active
```

### 4.2 获取市场详情

```
GET /api/v1/markets/{id}
```

### 4.3 获取市场统计

```
GET /api/v1/markets/{id}/stats
```

**响应**:
```json
{
  "success": true,
  "data": {
    "bets_a": 150,
    "bets_b": 120,
    "amount_a": "15000.00",
    "amount_b": "12000.00"
  }
}
```

### 4.4 创建市场 (管理员)

```
POST /api/v1/admin/markets
Authorization: Bearer <admin_token>
Content-Type: application/json

{
  "title": "Lakers vs Warriors",
  "option_a": "Lakers",
  "option_b": "Warriors",
  "start_time": "2026-01-13T20:00:00Z",
  "end_time": "2026-01-13T23:00:00Z",
  "odds_home_bps": 1850,
  "odds_away_bps": 2100
}
```

### 4.5 结算市场 (管理员)

```
POST /api/v1/admin/markets/{id}/settle
Authorization: Bearer <admin_token>
Content-Type: application/json

{
  "winning_option": 1
}
```

### 4.6 结算市场和订单

```
POST /api/v1/admin/markets/{id}/settle-and-orders
Authorization: Bearer <admin_token>
Content-Type: application/json

{
  "winning_option": 1
}
```

---

## 5. 模块规格

### 5.1 MarketRepository 方法

| 方法 | 说明 |
|-----|-----|
| `get_active_markets` | 获取活跃市场 |
| `find_by_market_id` | 按业务ID查询 |
| `get_market_stats` | 获取统计数据 |
| `create` | 创建市场 |
| `update_status_with_version` | 带版本更新状态 |
| `list_frontend_markets` | 前端格式列表 |

### 5.2 admin_markets.rs 函数

| 函数 | 路由 | 说明 |
|-----|-----|-----|
| `list_markets` | GET /admin/markets | 市场列表 |
| `create_market` | POST /admin/markets | 创建市场 |
| `get_market_detail` | GET /admin/markets/{id} | 市场详情 |
| `update_market` | PUT /admin/markets/{id} | 更新市场 |
| `settle_market` | POST /admin/markets/{id}/settle | 结算市场 |
| `settle_market_and_orders` | POST /admin/markets/{id}/settle-and-orders | 结算市场和订单 |

---

## 6. 常见问题

### 6.1 赔率格式

**问题**: 赔率存储和计算不一致

**解决**: 
- 存储使用 BPS (基点)，1 BPS = 0.01%
- 赔率 1.85 存储为 18500 BPS
- 转换时 `odds = bps / 10000`

### 6.2 乐观锁冲突

**问题**: 并发更新市场状态失败

**解决**: 使用 version 字段，更新时检查版本
```rust
WHERE id = $1 AND version = $2
```
