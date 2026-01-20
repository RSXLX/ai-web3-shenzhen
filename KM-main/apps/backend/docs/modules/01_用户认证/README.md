---
status: 已审核
version: 1.0
last_updated: 2026-01-13
module: 用户认证
---

# 用户认证模块

## 1. 模块概述

用户认证模块负责处理用户登录、注册和会话管理，支持 SIWE (Sign-In With Ethereum) 和传统钱包签名两种方式。

### 1.1 核心功能

| 功能 | 说明 |
|-----|-----|
| SIWE 登录 | 基于以太坊签名的去中心化登录 |
| 钱包登录 | 简化版钱包签名登录 |
| JWT 管理 | 无状态 Token 认证 |
| 自动注册 | 首次登录自动创建用户 |

### 1.2 文件清单

| 文件 | 说明 |
|-----|-----|
| `src/routes/user_auth.rs` | 用户认证 API |
| `src/routes/admin_auth.rs` | 管理员认证 API |
| `src/utils/auth.rs` | JWT 工具函数 |
| `src/repository/user_repo.rs` | 用户数据访问 |

---

## 2. 需求设计

### 2.1 SIWE 登录流程

| ID | 需求 | 优先级 | 状态 |
|----|-----|-------|-----|
| A-001 | 生成 UUID Nonce | P0 | ✅ |
| A-002 | 返回签名消息模板 | P0 | ✅ |
| A-003 | 验证签名并恢复地址 | P0 | ✅ |
| A-004 | 自动创建用户（如不存在）| P0 | ✅ |
| A-005 | 签发 JWT Token | P0 | ✅ |
| A-006 | Nonce 使用后删除 | P1 | ✅ |

### 2.2 管理员登录

| ID | 需求 | 优先级 | 状态 |
|----|-----|-------|-----|
| A-007 | 邮箱密码登录 | P0 | ✅ |
| A-008 | Argon2 密码验证 | P0 | ✅ |
| A-009 | 登录审计日志 | P0 | ✅ |

---

## 3. 技术设计

### 3.1 SIWE 流程

```
┌──────┐     ┌──────────┐     ┌──────────┐     ┌──────────┐
│ 前端 │────▶│ GET Nonce │────▶│ 钱包签名 │────▶│ Verify   │
└──────┘     └──────────┘     └──────────┘     └──────────┘
    │              │               │                │
    │  请求 nonce  │   返回 UUID   │   发送签名     │ 验证+JWT
    ▼              ▼               ▼                ▼
1. GET /auth/siwe/nonce?address=0x...
                  ▼
         生成 UUID 存入 DB
         返回 nonce + message
                           ▼
2.                前端使用钱包签名
                                      ▼
3.                           POST /auth/siwe/verify
                             解析 message
                             ecrecover 验证
                             创建/获取用户
                             签发 JWT
```

### 3.2 JWT 配置

| 配置 | 值 | 说明 |
|-----|---|-----|
| 算法 | HS256 | 对称加密 |
| 有效期 | 30 分钟 | 用户 Token |
| 管理员有效期 | 30 分钟 | 管理员 Token |
| 密钥变量 | JWT_SECRET | 环境变量 |

---

## 4. API 接口

### 4.1 获取 SIWE Nonce

```
GET /api/v1/auth/siwe/nonce?address=0x...
```

**响应**:
```json
{
  "success": true,
  "data": {
    "nonce": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
    "message": "Sign in to KMarket..."
  }
}
```

### 4.2 验证 SIWE 签名

```
POST /api/v1/auth/siwe/verify
Content-Type: application/json

{
  "message": "Sign in to KMarket...",
  "signature": "0x..."
}
```

**响应**:
```json
{
  "success": true,
  "data": {
    "token": "eyJ...",
    "user": {
      "id": 1,
      "address": "0x..."
    }
  }
}
```

### 4.3 钱包登录

```
POST /api/v1/auth/wallet/login
Content-Type: application/json

{
  "address": "0x...",
  "message": "Login message",
  "signature": "0x..."
}
```

### 4.4 登出

```
POST /api/v1/auth/logout
```

### 4.5 管理员登录

```
POST /api/v1/admin/auth/login
Content-Type: application/json

{
  "email": "admin@example.com",
  "password": "secret"
}
```

---

## 5. 模块规格

### 5.1 user_auth.rs 函数

| 函数 | 路由 | 说明 |
|-----|-----|-----|
| `siwe_nonce` | GET /auth/siwe/nonce | 生成 nonce |
| `siwe_verify` | POST /auth/siwe/verify | 验证签名 |
| `wallet_login` | POST /auth/wallet/login | 钱包登录 |
| `logout` | POST /auth/logout | 登出 |

### 5.2 admin_auth.rs 函数

| 函数 | 路由 | 说明 |
|-----|-----|-----|
| `login` | POST /admin/auth/login | 管理员登录 |

### 5.3 依赖

```
user_auth.rs
    ├── AppState
    ├── UserRepository.get_or_create_by_address
    ├── siwe (签名验证库)
    └── jsonwebtoken (JWT库)
```

---

## 6. 常见问题

### 6.1 钱包地址大小写

**问题**: 同一地址因大小写被识别为不同用户

**解决**: 统一转小写存储
```rust
let address = req.address.to_lowercase();
```

### 6.2 Nonce 重放攻击

**问题**: 相同签名被重复使用

**解决**: 
1. Nonce 使用后立即删除
2. 设置 10 分钟过期时间

### 6.3 Token 过期处理

**问题**: 前端收到 401 不知道原因

**解决**: 返回明确错误码
```rust
ApiResponse::error("TOKEN_EXPIRED", "请重新登录")
```
