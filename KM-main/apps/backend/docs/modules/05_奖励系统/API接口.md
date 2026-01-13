---
status: 已审核
version: 1.0
last_updated: 2026-01-13
module: 奖励系统
---

# 奖励系统 - API 接口文档

## 1. 概述

本文档定义奖励系统模块的所有 API 接口。

**Base URL**: `/api/v1`

**认证**: 部分接口需要用户 JWT Token

---

## 2. 奖励配置接口

### 2.1 获取奖励配置

```
GET /rewards/config
```

**响应**:
```json
{
  "success": true,
  "data": {
    "daily_checkin_reward": "10",
    "streak_multipliers": [1.0, 1.2, 1.5, 2.0, 2.5, 3.0, 3.0],
    "max_streak_days": 7,
    "min_claim_amount": "1"
  }
}
```

**字段说明**:

| 字段 | 说明 |
|-----|-----|
| daily_checkin_reward | 每日签到基础奖励 |
| streak_multipliers | 连续签到倍数 (第1天到第7天) |
| max_streak_days | 最大连续天数 |
| min_claim_amount | 最小领取金额 |

---

## 3. 签到接口

### 3.1 每日签到

```
POST /rewards/checkin
Authorization: Bearer <token>
```

**响应**:
```json
{
  "success": true,
  "data": {
    "reward_amount": "15.00",
    "current_streak": 3,
    "multiplier": 1.5,
    "total_unclaimed": "45.00",
    "next_checkin_available": "2026-01-14T00:00:00Z"
  }
}
```

**字段说明**:

| 字段 | 说明 |
|-----|-----|
| reward_amount | 本次获得奖励 |
| current_streak | 当前连续签到天数 |
| multiplier | 当前倍数 |
| total_unclaimed | 累积未领取奖励 |
| next_checkin_available | 下次可签到时间 |

**错误响应**:

| 错误码 | HTTP | 说明 |
|-------|------|-----|
| ALREADY_CHECKED_IN | 400 | 今日已签到 |

---

### 3.2 获取签到状态

```
GET /rewards/status
Authorization: Bearer <token>
```

**响应**:
```json
{
  "success": true,
  "data": {
    "unclaimed_amount": "45.00",
    "current_streak": 3,
    "last_checkin": "2026-01-13T08:00:00Z",
    "can_checkin_today": false,
    "next_checkin_available": "2026-01-14T00:00:00Z"
  }
}
```

---

### 3.3 获取签到日历

```
GET /rewards/calendar?year={year}&month={month}
Authorization: Bearer <token>
```

**参数**:

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| year | int | 是 | 年份 |
| month | int | 是 | 月份 (1-12) |

**响应**:
```json
{
  "success": true,
  "data": {
    "year": 2026,
    "month": 1,
    "checked_days": [1, 2, 3, 5, 6, 7, 10, 11, 12, 13],
    "streak_info": {
      "current_streak": 4,
      "longest_streak": 7
    }
  }
}
```

---

### 3.4 获取签到历史

```
GET /rewards/history?page={page}&limit={limit}
Authorization: Bearer <token>
```

**参数**:

| 参数 | 类型 | 必填 | 默认 | 说明 |
|-----|-----|-----|-----|-----|
| page | int | 否 | 1 | 页码 |
| limit | int | 否 | 20 | 每页数量 |

**响应**:
```json
{
  "success": true,
  "data": {
    "records": [
      {
        "id": 100,
        "date": "2026-01-13",
        "reward_amount": "15.00",
        "streak_day": 3,
        "multiplier": 1.5,
        "created_at": "2026-01-13T08:00:00Z"
      }
    ],
    "total": 25,
    "page": 1,
    "limit": 20
  }
}
```

---

## 4. 奖励领取接口

### 4.1 领取奖励

```
POST /rewards/claim
Authorization: Bearer <token>
Content-Type: application/json
```

**请求参数**:

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| wallet_address | string | 否 | 接收地址 (默认用户地址) |

**响应**:
```json
{
  "success": true,
  "data": {
    "claim_id": 123,
    "amount": "45.00",
    "status": "pending",
    "message": "Claim submitted, processing..."
  }
}
```

**说明**: 领取后会创建 payout_claim 记录，由 claims_worker 异步处理链上 mint

**错误响应**:

| 错误码 | HTTP | 说明 |
|-------|------|-----|
| INSUFFICIENT_BALANCE | 400 | 无可领取奖励 |
| MIN_CLAIM_NOT_MET | 400 | 未达到最小领取金额 |

---

### 4.2 查询领取状态

```
GET /rewards/claim/status
Authorization: Bearer <token>
```

**响应**:
```json
{
  "success": true,
  "data": {
    "pending_claims": [
      {
        "claim_id": 123,
        "amount": "45.00",
        "status": "pending",
        "created_at": "2026-01-13T10:00:00Z"
      }
    ],
    "completed_claims": [
      {
        "claim_id": 100,
        "amount": "30.00",
        "status": "confirmed",
        "tx_hash": "0x...",
        "confirmed_at": "2026-01-12T10:05:00Z"
      }
    ]
  }
}
```

**领取状态**:

| 状态 | 说明 |
|-----|-----|
| pending | 等待处理 |
| processing | 链上处理中 |
| confirmed | 已确认 |
| failed | 失败 |

---

### 4.3 查询特定领取

```
GET /rewards/claim/{claim_id}
Authorization: Bearer <token>
```

**响应**:
```json
{
  "success": true,
  "data": {
    "claim_id": 123,
    "amount": "45.00",
    "status": "confirmed",
    "tx_hash": "0x...",
    "created_at": "2026-01-13T10:00:00Z",
    "confirmed_at": "2026-01-13T10:05:00Z"
  }
}
```

---

## 5. 错误码

| 错误码 | HTTP | 说明 |
|-------|------|-----|
| UNAUTHORIZED | 401 | 未登录 |
| ALREADY_CHECKED_IN | 400 | 今日已签到 |
| INSUFFICIENT_BALANCE | 400 | 无可领取奖励 |
| MIN_CLAIM_NOT_MET | 400 | 未达最小金额 |
| CLAIM_NOT_FOUND | 404 | 领取记录不存在 |
| CLAIM_PROCESSING | 400 | 有正在处理的领取 |

---

## 6. 使用示例

### 6.1 签到流程

```javascript
// 1. 检查是否可签到
const statusRes = await fetch('/api/v1/rewards/status', {
  headers: { 'Authorization': `Bearer ${token}` }
});
const status = await statusRes.json();

if (status.data.can_checkin_today) {
  // 2. 执行签到
  const checkinRes = await fetch('/api/v1/rewards/checkin', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${token}` }
  });
  const result = await checkinRes.json();
  console.log(`获得 ${result.data.reward_amount} KMARK!`);
}
```

### 6.2 领取流程

```javascript
// 1. 检查可领取金额
const statusRes = await fetch('/api/v1/rewards/status', {
  headers: { 'Authorization': `Bearer ${token}` }
});
const { unclaimed_amount } = await statusRes.json().data;

if (parseFloat(unclaimed_amount) > 0) {
  // 2. 提交领取
  const claimRes = await fetch('/api/v1/rewards/claim', {
    method: 'POST',
    headers: { 
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({})
  });
  
  // 3. 轮询状态
  const { claim_id } = await claimRes.json().data;
  // ... poll status until confirmed
}
```
