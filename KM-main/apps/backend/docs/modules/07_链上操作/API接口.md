---
status: 已审核
version: 1.0
last_updated: 2026-01-13
module: 链上操作
---

# 链上操作 - API 接口文档

## 1. 概述

本文档定义链上操作模块的所有 API 接口。

**Base URL**: `/api/v1`

**认证**: 所有接口需要管理员 JWT Token

---

## 2. 市场合约接口

### 2.1 创建链上市场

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

**请求示例**:
```json
{
  "title": "Lakers vs Warriors",
  "description": "NBA Game",
  "option_a": "Lakers",
  "option_b": "Warriors",
  "start_time": 1736762400,
  "end_time": 1736773200
}
```

**响应**:
```json
{
  "success": true,
  "data": {
    "onchain_market_id": 123,
    "tx_hash": "0x1234567890abcdef...",
    "market_address": "0xabcdef1234567890..."
  }
}
```

---

### 2.2 创建并绑定 NBA 市场

```
POST /admin/onchain/markets/create-market
Authorization: Bearer <admin_token>
Content-Type: application/json
```

**请求参数**:

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| local_market_id | int | 是 | 本地市场ID |
| create_onchain | bool | 否 | 是否创建链上市场 |

**响应**:
```json
{
  "success": true,
  "data": {
    "local_market_id": 1,
    "onchain_market_id": 123,
    "tx_hash": "0x...",
    "bound": true
  }
}
```

---

### 2.3 更新链上市场状态

```
PUT /admin/onchain/markets/{id}/status
Authorization: Bearer <admin_token>
Content-Type: application/json
```

**请求参数**:

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| status | string | 是 | 新状态 (active/closed) |

**请求示例**:
```json
{
  "status": "active"
}
```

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

### 2.4 结算链上市场

```
POST /admin/onchain/markets/{id}/settle
Authorization: Bearer <admin_token>
Content-Type: application/json
```

**请求参数**:

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| result | int | 是 | 结算结果 (1=OptionA, 2=OptionB) |

**请求示例**:
```json
{
  "result": 1
}
```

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

### 2.5 取消链上市场

```
POST /admin/onchain/markets/{id}/cancel
Authorization: Bearer <admin_token>
```

**响应**:
```json
{
  "success": true,
  "data": {
    "tx_hash": "0x...",
    "refund_initiated": true
  }
}
```

---

### 2.6 提取平台费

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
    "amount": "1000.00",
    "recipient": "0x..."
  }
}
```

---

## 3. 公共链上接口

### 3.1 公共创建市场

> 需要 Service Token 而非管理员 Token

```
POST /onchain/public/markets/create
X-Service-Token: <service_token>
Content-Type: application/json
```

**请求参数**: 同管理员创建市场

**响应**: 同管理员创建市场

---

### 3.2 公共更新状态

```
PUT /onchain/public/markets/{id}/status
X-Service-Token: <service_token>
Content-Type: application/json
```

**请求参数**: 同管理员更新状态

---

### 3.3 公共结算市场

```
POST /onchain/public/markets/{id}/settle
X-Service-Token: <service_token>
Content-Type: application/json
```

**请求参数**: 同管理员结算

---

### 3.4 公共绑定市场

```
POST /onchain/public/markets/{id}/bind
X-Service-Token: <service_token>
Content-Type: application/json
```

**请求参数**:

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| onchain_market_id | int | 是 | 链上市场ID |
| market_address | string | 否 | 合约地址 |

**响应**:
```json
{
  "success": true,
  "data": {
    "local_market_id": 1,
    "onchain_market_id": 123,
    "bound": true
  }
}
```

---

## 4. Token 操作接口

### 4.1 查询 KMARK 余额

```
GET /wallets/{address}/kmark_balance
```

**响应**:
```json
{
  "success": true,
  "data": {
    "address": "0x1234...abcd",
    "balance": "100000000000000000000",
    "balance_formatted": "100.00",
    "decimals": 18
  }
}
```

---

## 5. 内部调用接口

> 以下接口由系统内部调用，不对外暴露

### 5.1 Mint Token (内部)

通过 `claims_worker` 调用:

```rust
// 伪代码
kmark_service.mint_kmark(user_address, amount).await
```

**返回**:
- `tx_hash`: 交易哈希
- 成功后更新 `payout_claims` 状态

---

## 6. 错误码

| 错误码 | HTTP | 说明 |
|-------|------|-----|
| CHAIN_NOT_ENABLED | 400 | 链上功能未启用 |
| CHAIN_ERROR | 500 | 链上操作失败 |
| INVALID_MARKET_ID | 400 | 市场ID无效 |
| MARKET_NOT_ON_CHAIN | 400 | 市场未上链 |
| INSUFFICIENT_GAS | 500 | Gas 不足 |
| NONCE_TOO_LOW | 500 | Nonce 过低 |
| TX_TIMEOUT | 500 | 交易确认超时 |
| TX_REVERTED | 500 | 交易被回滚 |

---

## 7. 交易状态

| 状态 | 说明 |
|-----|-----|
| null | 未提交链上 |
| pending | 已发送，等待确认 |
| confirmed | 已确认 |
| failed | 交易失败 |
| timeout | 确认超时 |

---

## 8. 使用示例

### 8.1 完整创建链上市场流程

```bash
# 1. 创建链上市场
curl -X POST http://localhost:8080/api/v1/admin/onchain/markets/create \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Lakers vs Warriors",
    "option_a": "Lakers",
    "option_b": "Warriors",
    "start_time": 1736762400,
    "end_time": 1736773200
  }'

# 2. 激活市场
curl -X PUT http://localhost:8080/api/v1/admin/onchain/markets/123/status \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"status": "active"}'

# 3. 结算市场
curl -X POST http://localhost:8080/api/v1/admin/onchain/markets/123/settle \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"result": 1}'
```
