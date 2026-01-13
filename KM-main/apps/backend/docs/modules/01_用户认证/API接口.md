---
status: 已审核
version: 1.0
last_updated: 2026-01-13
module: 用户认证
---

# 用户认证 - API 接口文档

## 1. 概述

本文档定义用户认证模块的所有 API 接口。

**Base URL**: `/api/v1`

---

## 2. SIWE 认证

### 2.1 获取 Nonce

```
GET /auth/siwe/nonce?address={address}
```

**参数**:

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| address | string | 是 | 钱包地址 (0x...) |

**响应**:
```json
{
  "success": true,
  "data": {
    "nonce": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
    "message": "Sign in to KMarket\n\nNonce: a1b2c3d4-e5f6-7890-abcd-ef1234567890\nIssued At: 2026-01-13T10:00:00Z"
  }
}
```

---

### 2.2 验证 SIWE 签名

```
POST /auth/siwe/verify
Content-Type: application/json
```

**请求参数**:

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| message | string | 是 | 签名的原始消息 |
| signature | string | 是 | 以太坊签名 (0x...) |

**请求示例**:
```json
{
  "message": "Sign in to KMarket\n\nNonce: a1b2c3d4...\nIssued At: 2026-01-13T10:00:00Z",
  "signature": "0x1234567890abcdef..."
}
```

**成功响应**:
```json
{
  "success": true,
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "user": {
      "id": 1,
      "address": "0x1234567890abcdef1234567890abcdef12345678",
      "username": null,
      "created_at": "2026-01-13T10:00:00Z"
    }
  }
}
```

**错误响应**:

| 错误码 | HTTP | 说明 |
|-------|------|-----|
| INVALID_SIGNATURE | 401 | 签名验证失败 |
| INVALID_NONCE | 401 | Nonce 无效或过期 |

---

## 3. 钱包登录 (简化版)

### 3.1 钱包登录

```
POST /auth/wallet/login
Content-Type: application/json
```

**请求参数**:

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| address | string | 是 | 钱包地址 |
| message | string | 是 | 签名消息 |
| signature | string | 是 | 以太坊签名 |

**请求示例**:
```json
{
  "address": "0x1234567890abcdef1234567890abcdef12345678",
  "message": "Login to KMarket at 2026-01-13T10:00:00Z",
  "signature": "0x..."
}
```

**响应**: 同 SIWE 验证

---

## 4. 管理员认证

### 4.1 管理员登录

```
POST /admin/auth/login
Content-Type: application/json
```

**请求参数**:

| 参数 | 类型 | 必填 | 说明 |
|-----|-----|-----|-----|
| email | string | 是 | 管理员邮箱 |
| password | string | 是 | 密码 |

**请求示例**:
```json
{
  "email": "admin@kmarket.io",
  "password": "secret123"
}
```

**成功响应**:
```json
{
  "success": true,
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "admin": {
      "id": 1,
      "email": "admin@kmarket.io",
      "role": "admin"
    }
  }
}
```

**错误响应**:

| 错误码 | HTTP | 说明 |
|-------|------|-----|
| INVALID_CREDENTIALS | 401 | 邮箱或密码错误 |

---

## 5. 会话管理

### 5.1 登出

```
POST /auth/logout
```

**响应**:
```json
{
  "success": true,
  "data": null
}
```

**说明**: 清除 Cookie 中的 Token

---

### 5.2 获取当前用户

```
GET /auth/me
Authorization: Bearer <token>
```

**响应**:
```json
{
  "success": true,
  "data": {
    "id": 1,
    "address": "0x1234567890abcdef1234567890abcdef12345678",
    "username": "player1",
    "email": null,
    "kmark_balance": "100000.00"
  }
}
```

---

## 6. Token 使用

### 6.1 Header 方式

```
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

### 6.2 Cookie 方式

```
Cookie: token=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

---

## 7. 错误码汇总

| 错误码 | HTTP | 说明 |
|-------|------|-----|
| UNAUTHORIZED | 401 | 未提供 Token |
| INVALID_TOKEN | 401 | Token 格式错误 |
| TOKEN_EXPIRED | 401 | Token 已过期 |
| INVALID_SIGNATURE | 401 | 签名验证失败 |
| INVALID_NONCE | 401 | Nonce 无效 |
| INVALID_CREDENTIALS | 401 | 凭证错误 |
| FORBIDDEN | 403 | 权限不足 |

---

## 8. 使用示例

### 8.1 前端 SIWE 流程

```javascript
// 1. 获取 Nonce
const nonceRes = await fetch(`/api/v1/auth/siwe/nonce?address=${address}`);
const { nonce, message } = await nonceRes.json();

// 2. 请求签名
const signature = await wallet.signMessage(message);

// 3. 验证登录
const verifyRes = await fetch('/api/v1/auth/siwe/verify', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ message, signature }),
});
const { token, user } = await verifyRes.json();

// 4. 存储 Token
localStorage.setItem('token', token);
```
