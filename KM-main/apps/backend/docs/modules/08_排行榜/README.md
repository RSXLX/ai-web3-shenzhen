---
status: 已审核
version: 1.0
last_updated: 2026-01-13
module: 排行榜
---

# 排行榜模块

## 1. 模块概述

排行榜模块提供用户排名功能，基于盈亏金额、积分等多维度计算用户排名。

### 1.1 文件清单

| 文件 | 说明 |
|-----|-----|
| `src/routes/leaderboard.rs` | 排行榜 API |

---

## 2. API 接口

### 2.1 获取排行榜

```
GET /api/v1/leaderboard?page=1&limit=50
```

**响应**:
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

### 2.2 获取个人排名

```
GET /api/v1/leaderboard/{address}
```

**响应**:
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

### 2.3 别名路由 (兼容)

```
GET /leaderboard
GET /leaderboard/{address}
```

---

## 3. 评分规则

| 维度 | 说明 |
|-----|-----|
| dollar_score | 盈亏金额 |
| ref_score | 推荐积分 |
| pts_score | 活动积分 |
| multiplier | 倍数加成 |
| total | 总分 = (dollar + ref + pts) × multiplier |
