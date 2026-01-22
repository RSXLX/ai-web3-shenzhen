---
status: 已审核
version: 1.0
last_updated: 2026-01-13
module: 兼容层
---

# 兼容层模块

## 1. 模块概述

兼容层模块提供前端 database.ts 使用的 API 接口，将后端数据转换为前端期望的格式。

### 1.1 核心功能

| 功能 | 说明 |
|-----|-----|
| 市场格式转换 | 将 Market 转为 FrontendMarket |
| 持仓格式转换 | 将 Order 转为 Position |
| 创建/关闭持仓 | 兼容前端调用方式 |

### 1.2 文件清单

| 文件 | 说明 |
|-----|-----|
| `src/routes/compat.rs` | 兼容层 API |
| `src/models/dto.rs` | 数据传输对象 |

---

## 2. API 接口

### 2.1 获取前端市场列表

```
GET /api/v1/compat/markets?page=1&page_size=50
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

### 2.2 获取用户持仓

```
GET /api/v1/compat/users/{address}/positions?status=open&fixture_id=1001
```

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
        "margin": "100.00"
      }
    ],
    "total": 5
  }
}
```

### 2.3 按钱包查询持仓

```
GET /api/v1/compat/positions/by-wallet?wallet_address=0x...&status=open
```

### 2.4 创建持仓

```
POST /api/v1/compat/positions
Content-Type: application/json

{
  "wallet_address": "0x...",
  "fixture_id": "1001",
  "side": "home",
  "amount": "100.00",
  "odds": 1.85,
  "leverage": 1
}
```

### 2.5 关闭持仓

```
POST /api/v1/compat/positions/close
Content-Type: application/json

{
  "position_id": "10001",
  "wallet_address": "0x..."
}
```

### 2.6 市场结算

```
POST /api/v1/compat/markets/resolve
Content-Type: application/json

{
  "fixture_id": "1001",
  "winning_side": "home"
}
```

### 2.7 持仓领奖

```
POST /api/v1/compat/positions/claim
Content-Type: application/json

{
  "position_id": "10001",
  "wallet_address": "0x..."
}
```

---

## 3. 字段映射

### 3.1 Market → FrontendMarket

| 后端字段 | 前端字段 | 说明 |
|---------|---------|-----|
| market_id | fixture_id | 字符串化 |
| option_a | home_team | 主队 |
| option_b | away_team | 客队 |
| odds_home_bps | home_odds | BPS → 小数 |
| odds_away_bps | away_odds | BPS → 小数 |

### 3.2 Order → Position

| 后端字段 | 前端字段 | 说明 |
|---------|---------|-----|
| order_id | id | 字符串化 |
| fixture_id | fixture_id | 字符串化 |
| option | side | 1=home, 2=away |
| status=placed | status | open |
| status=cancelled/settled | status | closed |
