---
status: 已审核
version: 1.0
last_updated: 2026-01-13
module: 奖励系统
---

# 奖励系统模块

## 1. 模块概述

奖励系统模块负责用户签到奖励和奖励领取功能。

### 1.1 核心功能

| 功能 | 说明 |
|-----|-----|
| 每日签到 | 用户每日签到领取奖励 |
| 连续签到 | 连续签到获得倍数加成 |
| 奖励领取 | 领取累积奖励 (链上 mint) |
| 签到日历 | 展示签到记录 |

### 1.2 文件清单

| 文件 | 说明 |
|-----|-----|
| `src/routes/rewards.rs` | 奖励 API |
| `src/repository/rewards_repo.rs` | 奖励数据访问 |
| `src/claims_worker.rs` | 领奖处理器 |

---

## 2. 需求设计

### 2.1 签到功能

| ID | 需求 | 优先级 | 状态 |
|----|-----|-------|-----|
| R-001 | 每日签到 | P1 | ✅ |
| R-002 | 连续签到倍数奖励 | P1 | ✅ |
| R-003 | 签到日历展示 | P2 | ✅ |
| R-004 | 签到历史查询 | P2 | ✅ |

### 2.2 奖励领取

| ID | 需求 | 优先级 | 状态 |
|----|-----|-------|-----|
| R-005 | 领取累积奖励 | P1 | ✅ |
| R-006 | 链上 mint KMARK | P1 | ✅ |
| R-007 | 领取状态查询 | P1 | ✅ |

---

## 3. 技术设计

### 3.1 签到倍数配置

| 连续天数 | 倍数 |
|---------|-----|
| 1 | 1.0x |
| 2 | 1.2x |
| 3 | 1.5x |
| 4 | 2.0x |
| 5 | 2.5x |
| 6 | 3.0x |
| 7+ | 3.0x |

### 3.2 领取流程

```
领取请求
    │
    ▼
┌────────────────┐
│ 创建 claim 记录 │
│ status=pending │
└───────┬────────┘
        │
        ▼
┌────────────────┐
│ claims_worker 处理 │
│ 调用链上 mint │
└───────┬────────┘
        │
    ┌───┴───┐
    │       │
    ▼       ▼
confirmed  failed
```

---

## 4. API 接口

### 4.1 获取奖励配置

```
GET /api/v1/rewards/config
```

**响应**:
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

### 4.2 每日签到

```
POST /api/v1/rewards/checkin
Authorization: Bearer <token>
```

**响应**:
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

### 4.3 获取奖励状态

```
GET /api/v1/rewards/status
Authorization: Bearer <token>
```

**响应**:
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

### 4.4 领取奖励

```
POST /api/v1/rewards/claim
Authorization: Bearer <token>
```

### 4.5 获取签到日历

```
GET /api/v1/rewards/calendar?year=2026&month=1
Authorization: Bearer <token>
```

**响应**:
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

### 4.6 获取签到历史

```
GET /api/v1/rewards/history?page=1&limit=10
Authorization: Bearer <token>
```

---

## 5. 模块规格

### 5.1 rewards.rs 函数

| 函数 | 路由 | 说明 |
|-----|-----|-----|
| `get_config` | GET /rewards/config | 获取配置 |
| `checkin_write` | POST /rewards/checkin | 签到 |
| `status` | GET /rewards/status | 状态 |
| `claim` | POST /rewards/claim | 领取 |
| `claim_status` | GET /rewards/claim/status | 领取状态 |
| `history` | GET /rewards/history | 历史 |
| `calendar` | GET /rewards/calendar | 日历 |

### 5.2 claims_worker

**文件**: `src/claims_worker.rs`

**职责**:
1. 从 payout_claims 表获取 pending 记录
2. 调用 KmarkTokenService.mint_kmark()
3. 更新状态为 confirmed 或 failed
