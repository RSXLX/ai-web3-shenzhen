# 🔄 KMarket 前后端分离重构实施计划

> **分支**: `refactor/frontend-backend-separation`
> **开始日期**: 2025-11-20
> **预计完成**: 6-9 工作日
> **负责人**: 开发团队

---

## 📋 重构目标

### 核心问题
1. 🔴 **前端混杂后端逻辑** - Next.js API Routes被误用为业务逻辑层
2. 🔴 **合约交互权限混乱** - 管理员私钥暴露在前端环境
3. 🟡 **前端代理所有后端请求** - 增加网络跳转,性能损耗
4. 🟡 **后端合约能力未被利用** - Rust后端已有能力但未使用

### 重构目标
- ✅ 前端纯净化: 删除50个API Routes → 5个
- ✅ 权限隔离: 管理员私钥迁移到后端
- ✅ 性能优化: 减少一次网络跳转
- ✅ 架构清晰: 前端=UI, 后端=业务逻辑

---

## 🎯 实施策略: 5个Phase

```
Phase 1 (2-3天) → Phase 2 (1-2天) → Phase 3 (0.5天) → Phase 4 (1-2天) → Phase 5 (1天)
    ↓                  ↓                 ↓                ↓                ↓
后端API完善       前端API清理      环境变量迁移      测试验证         代码优化
```

---

## 📅 Phase 1: 后端API完善 (优先级: 🔴 最高)

**目标**: 确保Rust后端能够独立提供所有API服务

**时间**: 2-3 工作日

### 1.1 完善合约交互模块

#### 📁 新增文件
```
kmarket-backend/src/
├── onchain/
│   ├── mod.rs                    # 模块导出
│   ├── eth.rs                    # 现有文件,需扩展
│   └── contract_service.rs       # 新增: 统一合约服务层
└── routes/
    └── admin_onchain.rs          # 新增: 管理端合约路由
```

#### 🔧 实施步骤

**Step 1.1.1: 扩展合约ABI定义**

📝 编辑 `kmarket-backend/src/onchain/eth.rs`:
```rust
// 当前仅有 settleMarket,需要添加以下方法
abigen!(
    PredictionMarket,
    r"[
        // ✅ 新增: 创建市场
        function createMarket(string title, string description, string optionA, string optionB, uint256 startTime, uint256 endTime) external returns (uint256)

        // ✅ 新增: 更新市场状态
        function updateMarketStatus(uint256 marketId, uint8 newStatus) external

        // ✅ 新增: 取消市场
        function cancelMarket(uint256 marketId) external

        // ✅ 已有: 结算市场
        function settleMarket(uint256 marketId, uint8 result) external

        // ✅ 新增: 提取平台费用
        function withdrawPlatformFee(uint256 marketId) external

        // ✅ 已有: 查询市场
        function getMarket(uint256 marketId) external view returns (...)
    ]"
);
```

**Step 1.1.2: 实现合约操作方法**

📝 编辑 `kmarket-backend/src/onchain/eth.rs`:
```rust
impl EthSettlementService {
    // ✅ 新增: 创建市场
    pub async fn create_market(
        &self,
        title: String,
        description: String,
        option_a: String,
        option_b: String,
        start_time: U256,
        end_time: U256,
        gas_limit: U256,
        gas_price: U256
    ) -> Result<CreateMarketReceipt> {
        let tx = self.contract
            .create_market(title, description, option_a, option_b, start_time, end_time)
            .gas(gas_limit)
            .gas_price(gas_price);

        let pending = tx.send().await.context("Failed to send create market tx")?;
        let receipt = pending.await.context("Transaction failed")?
            .ok_or_else(|| anyhow::anyhow!("No receipt"))?;

        // 解析事件获取marketId
        let market_id = self.parse_market_created_event(&receipt)?;

        Ok(CreateMarketReceipt {
            tx_hash: format!("{:?}", receipt.transaction_hash),
            market_id: market_id.as_u64(),
            block_number: receipt.block_number.unwrap().as_u64(),
            gas_used: receipt.gas_used.unwrap().as_u64()
        })
    }

    // ✅ 新增: 更新市场状态
    pub async fn update_market_status(
        &self,
        market_id: U256,
        new_status: MarketStatus,
        gas_limit: U256,
        gas_price: U256
    ) -> Result<TransactionReceipt> {
        let tx = self.contract
            .update_market_status(market_id, new_status as u8)
            .gas(gas_limit)
            .gas_price(gas_price);

        let pending = tx.send().await.context("Failed to send update status tx")?;
        let receipt = pending.await.context("Transaction failed")?
            .ok_or_else(|| anyhow::anyhow!("No receipt"))?;

        Ok(receipt)
    }

    // ✅ 新增: 取消市场
    pub async fn cancel_market(
        &self,
        market_id: U256,
        gas_limit: U256,
        gas_price: U256
    ) -> Result<TransactionReceipt> {
        let tx = self.contract
            .cancel_market(market_id)
            .gas(gas_limit)
            .gas_price(gas_price);

        let pending = tx.send().await.context("Failed to send cancel tx")?;
        let receipt = pending.await.context("Transaction failed")?
            .ok_or_else(|| anyhow::anyhow!("No receipt"))?;

        Ok(receipt)
    }

    // ✅ 新增: 提取平台费用
    pub async fn withdraw_platform_fee(
        &self,
        market_id: U256,
        gas_limit: U256,
        gas_price: U256
    ) -> Result<TransactionReceipt> {
        let tx = self.contract
            .withdraw_platform_fee(market_id)
            .gas(gas_limit)
            .gas_price(gas_price);

        let pending = tx.send().await.context("Failed to send withdraw fee tx")?;
        let receipt = pending.await.context("Transaction failed")?
            .ok_or_else(|| anyhow::anyhow!("No receipt"))?;

        Ok(receipt)
    }

    // 辅助方法: 解析事件
    fn parse_market_created_event(&self, receipt: &TransactionReceipt) -> Result<U256> {
        // TODO: 解析 MarketCreated 事件获取 marketId
        // 如果合约没有事件,可以通过 nextMarketId - 1 获取
        Ok(U256::from(0)) // placeholder
    }
}

// 新增类型定义
#[derive(Debug)]
pub enum MarketStatus {
    Pending = 0,
    Active = 1,
    Cancelled = 2,
    Settled = 3
}

#[derive(Debug)]
pub struct CreateMarketReceipt {
    pub tx_hash: String,
    pub market_id: u64,
    pub block_number: u64,
    pub gas_used: u64
}
```

**Step 1.1.3: 创建管理端合约路由**

📝 新建 `kmarket-backend/src/routes/admin_onchain.rs`:
```rust
use actix_web::{web, HttpRequest, HttpResponse, Result};
use serde::Deserialize;
use ethers::types::U256;

use crate::state::AppState;
use crate::utils::response::ApiResponse;
use crate::onchain::eth::{EthConfig, EthSettlementService, MarketStatus};

// ========== 创建市场 ==========
#[derive(Deserialize)]
pub struct CreateMarketOnchainPayload {
    pub title: String,
    pub description: Option<String>,
    pub option_a: String,
    pub option_b: String,
    pub start_time: i64,  // Unix timestamp
    pub end_time: i64,
}

pub async fn create_market_onchain(
    req: HttpRequest,
    state: web::Data<AppState>,
    payload: web::Json<CreateMarketOnchainPayload>
) -> Result<HttpResponse> {
    // 1. 验证管理员身份
    let admin_id = crate::utils::auth::admin_actor_id(&req, &state.db_pool).await?;

    let p = payload.into_inner();

    // 2. 参数验证
    if p.end_time <= p.start_time {
        return Ok(HttpResponse::BadRequest().json(
            ApiResponse::<()>::error("invalid_time", "end_time must be after start_time")
        ));
    }

    // 3. 检查合约功能是否启用
    let onchain_enabled = std::env::var("ONCHAIN_ETH_ENABLED")
        .ok()
        .map(|v| v == "true")
        .unwrap_or(false);

    if !onchain_enabled {
        return Ok(HttpResponse::BadRequest().json(
            ApiResponse::<()>::error("onchain_disabled", "ONCHAIN_ETH_ENABLED is not true")
        ));
    }

    // 4. 获取合约地址
    let contract_addr = std::env::var("CONTRACT_ADDRESS")
        .map_err(|_| actix_web::error::ErrorInternalServerError("CONTRACT_ADDRESS not found"))?;

    // 5. 加载配置(包含ADMIN_PRIVATE_KEY)
    let cfg = EthConfig::from_env_for(&contract_addr)
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    // 6. 创建合约服务
    let svc = EthSettlementService::new(cfg.clone()).await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    // 7. 调用合约创建市场
    let start_time_u256 = U256::from(p.start_time as u64);
    let end_time_u256 = U256::from(p.end_time as u64);

    let receipt = svc.create_market(
        p.title.clone(),
        p.description.clone().unwrap_or_default(),
        p.option_a.clone(),
        p.option_b.clone(),
        start_time_u256,
        end_time_u256,
        cfg.gas_limit,
        cfg.max_gas_price
    ).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    // 8. 保存到数据库
    let market_id = receipt.market_id as i64;
    let _ = sqlx::query(
        r#"INSERT INTO markets
           (market_id, title, description, option_a, option_b, start_time, end_time,
            status, market_address, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())"#
    )
    .bind(market_id)
    .bind(&p.title)
    .bind(&p.description)
    .bind(&p.option_a)
    .bind(&p.option_b)
    .bind(chrono::DateTime::from_timestamp(p.start_time, 0))
    .bind(chrono::DateTime::from_timestamp(p.end_time, 0))
    .bind("pending")
    .bind(&contract_addr)
    .execute(&state.db_pool)
    .await
    .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    // 9. 审计日志
    let _ = sqlx::query(
        "INSERT INTO audit_logs (actor_id, action, resource, resource_id, payload_json)
         VALUES ($1, $2, $3, $4, $5)"
    )
    .bind(admin_id)
    .bind("admin.onchain_create_market")
    .bind("markets")
    .bind(market_id)
    .bind(serde_json::json!({
        "tx_hash": receipt.tx_hash,
        "market_id": market_id,
        "block_number": receipt.block_number,
        "gas_used": receipt.gas_used
    }))
    .execute(&state.db_pool)
    .await;

    // 10. 返回结果
    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "txHash": receipt.tx_hash,
        "marketId": market_id,
        "blockNumber": receipt.block_number,
        "gasUsed": receipt.gas_used
    }))))
}

// ========== 更新市场状态 ==========
#[derive(Deserialize)]
pub struct UpdateMarketStatusPayload {
    pub new_status: String,  // "pending", "active", "cancelled", "settled"
}

pub async fn update_market_status_onchain(
    req: HttpRequest,
    state: web::Data<AppState>,
    path: web::Path<i64>,
    payload: web::Json<UpdateMarketStatusPayload>
) -> Result<HttpResponse> {
    let admin_id = crate::utils::auth::admin_actor_id(&req, &state.db_pool).await?;
    let market_db_id = path.into_inner();
    let p = payload.into_inner();

    // 解析状态
    let new_status = match p.new_status.as_str() {
        "pending" => MarketStatus::Pending,
        "active" => MarketStatus::Active,
        "cancelled" => MarketStatus::Cancelled,
        "settled" => MarketStatus::Settled,
        _ => return Ok(HttpResponse::BadRequest().json(
            ApiResponse::<()>::error("invalid_status", "status must be pending/active/cancelled/settled")
        ))
    };

    // 获取市场的market_id和contract_address
    let row = sqlx::query("SELECT market_id, market_address FROM markets WHERE id = $1")
        .bind(market_db_id)
        .fetch_optional(&state.db_pool)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    let Some(r) = row else {
        return Ok(HttpResponse::NotFound().json(
            ApiResponse::<()>::error("market_not_found", "")
        ));
    };

    let market_id: i64 = r.try_get("market_id").unwrap_or(0);
    let contract_addr: String = r.try_get("market_address").unwrap_or_default();

    // 调用合约
    let cfg = EthConfig::from_env_for(&contract_addr)
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let svc = EthSettlementService::new(cfg.clone()).await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    let receipt = svc.update_market_status(
        U256::from(market_id as u64),
        new_status,
        cfg.gas_limit,
        cfg.max_gas_price
    ).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    // 更新数据库
    let _ = sqlx::query("UPDATE markets SET status = $1 WHERE id = $2")
        .bind(&p.new_status)
        .bind(market_db_id)
        .execute(&state.db_pool)
        .await;

    // 审计日志
    let _ = sqlx::query(
        "INSERT INTO audit_logs (actor_id, action, resource, resource_id, payload_json)
         VALUES ($1, $2, $3, $4, $5)"
    )
    .bind(admin_id)
    .bind("admin.onchain_update_status")
    .bind("markets")
    .bind(market_db_id)
    .bind(serde_json::json!({
        "tx_hash": format!("{:?}", receipt.transaction_hash),
        "new_status": p.new_status
    }))
    .execute(&state.db_pool)
    .await;

    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "txHash": format!("{:?}", receipt.transaction_hash),
        "status": p.new_status
    }))))
}

// ========== 取消市场 ==========
pub async fn cancel_market_onchain(
    req: HttpRequest,
    state: web::Data<AppState>,
    path: web::Path<i64>
) -> Result<HttpResponse> {
    let admin_id = crate::utils::auth::admin_actor_id(&req, &state.db_pool).await?;
    let market_db_id = path.into_inner();

    // 获取市场信息
    let row = sqlx::query("SELECT market_id, market_address FROM markets WHERE id = $1")
        .bind(market_db_id)
        .fetch_optional(&state.db_pool)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    let Some(r) = row else {
        return Ok(HttpResponse::NotFound().json(
            ApiResponse::<()>::error("market_not_found", "")
        ));
    };

    let market_id: i64 = r.try_get("market_id").unwrap_or(0);
    let contract_addr: String = r.try_get("market_address").unwrap_or_default();

    // 调用合约
    let cfg = EthConfig::from_env_for(&contract_addr)
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let svc = EthSettlementService::new(cfg.clone()).await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    let receipt = svc.cancel_market(
        U256::from(market_id as u64),
        cfg.gas_limit,
        cfg.max_gas_price
    ).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    // 更新数据库
    let _ = sqlx::query("UPDATE markets SET status = 'cancelled' WHERE id = $1")
        .bind(market_db_id)
        .execute(&state.db_pool)
        .await;

    // 审计日志
    let _ = sqlx::query(
        "INSERT INTO audit_logs (actor_id, action, resource, resource_id, payload_json)
         VALUES ($1, $2, $3, $4, $5)"
    )
    .bind(admin_id)
    .bind("admin.onchain_cancel_market")
    .bind("markets")
    .bind(market_db_id)
    .bind(serde_json::json!({
        "tx_hash": format!("{:?}", receipt.transaction_hash)
    }))
    .execute(&state.db_pool)
    .await;

    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "txHash": format!("{:?}", receipt.transaction_hash),
        "status": "cancelled"
    }))))
}

// ========== 提取平台费用 ==========
pub async fn withdraw_platform_fee_onchain(
    req: HttpRequest,
    state: web::Data<AppState>,
    path: web::Path<i64>
) -> Result<HttpResponse> {
    let admin_id = crate::utils::auth::admin_actor_id(&req, &state.db_pool).await?;
    let market_db_id = path.into_inner();

    // 获取市场信息
    let row = sqlx::query("SELECT market_id, market_address FROM markets WHERE id = $1")
        .bind(market_db_id)
        .fetch_optional(&state.db_pool)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    let Some(r) = row else {
        return Ok(HttpResponse::NotFound().json(
            ApiResponse::<()>::error("market_not_found", "")
        ));
    };

    let market_id: i64 = r.try_get("market_id").unwrap_or(0);
    let contract_addr: String = r.try_get("market_address").unwrap_or_default();

    // 调用合约
    let cfg = EthConfig::from_env_for(&contract_addr)
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let svc = EthSettlementService::new(cfg.clone()).await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    let receipt = svc.withdraw_platform_fee(
        U256::from(market_id as u64),
        cfg.gas_limit,
        cfg.max_gas_price
    ).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    // 审计日志
    let _ = sqlx::query(
        "INSERT INTO audit_logs (actor_id, action, resource, resource_id, payload_json)
         VALUES ($1, $2, $3, $4, $5)"
    )
    .bind(admin_id)
    .bind("admin.onchain_withdraw_fee")
    .bind("markets")
    .bind(market_db_id)
    .bind(serde_json::json!({
        "tx_hash": format!("{:?}", receipt.transaction_hash)
    }))
    .execute(&state.db_pool)
    .await;

    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "txHash": format!("{:?}", receipt.transaction_hash)
    }))))
}
```

**Step 1.1.4: 注册路由**

📝 编辑 `kmarket-backend/src/routes/mod.rs`:
```rust
pub mod admin_onchain;  // 新增

pub fn configure(cfg: &mut web::ServiceConfig) {
    cfg
        // ... 现有路由

        // 新增: 管理端合约操作路由
        .route("/api/v1/admin/onchain/markets/create",
               web::post().to(admin_onchain::create_market_onchain))
        .route("/api/v1/admin/onchain/markets/{id}/status",
               web::put().to(admin_onchain::update_market_status_onchain))
        .route("/api/v1/admin/onchain/markets/{id}/cancel",
               web::post().to(admin_onchain::cancel_market_onchain))
        .route("/api/v1/admin/onchain/markets/{id}/withdraw-fee",
               web::post().to(admin_onchain::withdraw_platform_fee_onchain));
}
```

### 1.2 添加CORS支持

📝 编辑 `kmarket-backend/Cargo.toml`:
```toml
[dependencies]
actix-cors = "0.7"  # 新增
```

📝 编辑 `kmarket-backend/src/main.rs`:
```rust
use actix_cors::Cors;
use actix_web::http::header;

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    // ... 现有代码

    let frontend_url = std::env::var("FRONTEND_URL")
        .unwrap_or_else(|_| "http://localhost:3000".to_string());

    HttpServer::new(move || {
        let cors = Cors::default()
            .allowed_origin(&frontend_url)
            .allowed_origin("http://localhost:3000")  // 开发环境
            .allowed_methods(vec!["GET", "POST", "PUT", "DELETE", "OPTIONS"])
            .allowed_headers(vec![
                header::AUTHORIZATION,
                header::CONTENT_TYPE,
                header::ACCEPT,
            ])
            .supports_credentials()  // 支持cookie认证
            .max_age(3600);

        App::new()
            .wrap(cors)  // 添加CORS中间件
            .app_data(state.clone())
            .configure(routes::configure)
    })
    .bind(("0.0.0.0", 8080))?
    .run()
    .await
}
```

### 1.3 验收标准

**Phase 1 完成检查清单:**

- [ ] ✅ `src/onchain/eth.rs` 新增 `create_market` 方法
- [ ] ✅ `src/onchain/eth.rs` 新增 `update_market_status` 方法
- [ ] ✅ `src/onchain/eth.rs` 新增 `cancel_market` 方法
- [ ] ✅ `src/onchain/eth.rs` 新增 `withdraw_platform_fee` 方法
- [ ] ✅ `src/routes/admin_onchain.rs` 创建完成
- [ ] ✅ 所有路由注册到 `routes/mod.rs`
- [ ] ✅ CORS中间件配置完成
- [ ] ✅ 编译通过: `cargo build --release`
- [ ] ✅ 单元测试通过(如有)
- [ ] ✅ 后端可以独立启动,监听8080端口

**测试命令:**
```bash
# 编译
cd kmarket-backend
cargo build --release

# 运行
./target/release/kmarket-backend

# 测试API (使用Postman或curl)
curl -X POST http://localhost:8080/api/v1/admin/onchain/markets/create \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -d '{
    "title": "Test Market",
    "optionA": "Yes",
    "optionB": "No",
    "start_time": 1700000000,
    "end_time": 1700086400
  }'
```

---

## 📅 Phase 2: 前端API清理 (优先级: 🟡 高)

**目标**: 移除所有前端API Routes,改为直接调用后端

**时间**: 1-2 工作日

### 2.1 创建统一API客户端

#### 📁 新增文件结构
```
fronted/lib/api/
├── client.ts           # 基础HTTP客户端
├── admin.ts            # 管理端API
├── markets.ts          # 市场API
├── positions.ts        # 仓位API
├── users.ts            # 用户API
├── types.ts            # TypeScript类型定义
└── index.ts            # 统一导出
```

#### 🔧 实施步骤

**Step 2.1.1: 创建基础HTTP客户端**

📝 新建 `fronted/lib/api/client.ts`:
```typescript
// 基础API客户端
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';

interface RequestOptions extends RequestInit {
  token?: string;
  params?: Record<string, any>;
}

class ApiClient {
  private baseURL: string;

  constructor(baseURL: string) {
    this.baseURL = baseURL;
  }

  private async request<T>(
    endpoint: string,
    options: RequestOptions = {}
  ): Promise<T> {
    const { token, params, ...fetchOptions } = options;

    // 构建URL
    let url = `${this.baseURL}${endpoint}`;
    if (params) {
      const searchParams = new URLSearchParams();
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          searchParams.append(key, String(value));
        }
      });
      const queryString = searchParams.toString();
      if (queryString) {
        url += `?${queryString}`;
      }
    }

    // 构建headers
    const headers: HeadersInit = {
      'Content-Type': 'application/json',
      ...fetchOptions.headers,
    };

    // 添加认证token
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    } else if (typeof window !== 'undefined') {
      // 尝试从cookie获取token
      const tokenCookie = document.cookie
        .split('; ')
        .find(row => row.startsWith('admin_token='));
      if (tokenCookie) {
        const cookieToken = tokenCookie.split('=')[1];
        headers['Authorization'] = `Bearer ${cookieToken}`;
      }
    }

    // 发送请求
    const response = await fetch(url, {
      ...fetchOptions,
      headers,
      credentials: 'include', // 支持cookie
    });

    // 处理响应
    if (!response.ok) {
      const error = await response.json().catch(() => ({
        error: { message: response.statusText }
      }));
      throw new Error(error.error?.message || `HTTP ${response.status}`);
    }

    return response.json();
  }

  async get<T>(endpoint: string, options?: RequestOptions): Promise<T> {
    return this.request<T>(endpoint, { ...options, method: 'GET' });
  }

  async post<T>(endpoint: string, data?: any, options?: RequestOptions): Promise<T> {
    return this.request<T>(endpoint, {
      ...options,
      method: 'POST',
      body: data ? JSON.stringify(data) : undefined,
    });
  }

  async put<T>(endpoint: string, data?: any, options?: RequestOptions): Promise<T> {
    return this.request<T>(endpoint, {
      ...options,
      method: 'PUT',
      body: data ? JSON.stringify(data) : undefined,
    });
  }

  async delete<T>(endpoint: string, options?: RequestOptions): Promise<T> {
    return this.request<T>(endpoint, { ...options, method: 'DELETE' });
  }
}

export const apiClient = new ApiClient(API_BASE_URL);
```

**Step 2.1.2: 创建管理端API**

📝 新建 `fronted/lib/api/admin.ts`:
```typescript
import { apiClient } from './client';
import type {
  Market,
  CreateMarketPayload,
  UpdateMarketPayload,
  OnchainTxResponse
} from './types';

export const adminApi = {
  // ========== 市场管理 ==========
  markets: {
    // 列表
    list: (params?: { page?: number; limit?: number; status?: string; q?: string }) =>
      apiClient.get<{ items: Market[]; pagination: any }>('/api/v1/admin/markets', { params }),

    // 创建(数据库)
    create: (data: CreateMarketPayload) =>
      apiClient.post<{ data: { id: number } }>('/api/v1/admin/markets', data),

    // 更新
    update: (id: number, data: UpdateMarketPayload) =>
      apiClient.put<{ data: { id: number } }>(`/api/v1/admin/markets/${id}`, data),

    // ========== 合约操作 (新) ==========
    onchain: {
      // 创建市场(上链)
      create: (data: {
        title: string;
        description?: string;
        option_a: string;
        option_b: string;
        start_time: number;
        end_time: number;
      }) =>
        apiClient.post<OnchainTxResponse>(
          '/api/v1/admin/onchain/markets/create',
          data
        ),

      // 更新市场状态(上链)
      updateStatus: (id: number, new_status: string) =>
        apiClient.put<OnchainTxResponse>(
          `/api/v1/admin/onchain/markets/${id}/status`,
          { new_status }
        ),

      // 取消市场(上链)
      cancel: (id: number) =>
        apiClient.post<OnchainTxResponse>(
          `/api/v1/admin/onchain/markets/${id}/cancel`
        ),

      // 结算市场(上链) - 已有
      settle: (id: number, winning_option: number) =>
        apiClient.post<OnchainTxResponse>(
          `/api/v1/admin/markets/${id}/settle`,
          { winning_option }
        ),

      // 提取平台费用(上链)
      withdrawFee: (id: number) =>
        apiClient.post<OnchainTxResponse>(
          `/api/v1/admin/onchain/markets/${id}/withdraw-fee`
        ),
    },
  },

  // ========== 订单管理 ==========
  orders: {
    list: (params?: { page?: number; limit?: number }) =>
      apiClient.get('/api/v1/admin/orders', { params }),

    get: (id: number) =>
      apiClient.get(`/api/v1/admin/orders/${id}`),
  },

  // ========== 用户管理 ==========
  users: {
    list: (params?: { page?: number; limit?: number }) =>
      apiClient.get('/api/v1/admin/users', { params }),

    get: (id: number) =>
      apiClient.get(`/api/v1/admin/users/${id}`),
  },
};
```

**Step 2.1.3: 创建类型定义**

📝 新建 `fronted/lib/api/types.ts`:
```typescript
// 通用响应
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
  };
}

// 合约交易响应
export interface OnchainTxResponse {
  data: {
    txHash: string;
    marketId?: number;
    blockNumber?: number;
    gasUsed?: number;
  };
}

// 市场类型
export interface Market {
  id: number;
  market_id: number;
  title: string;
  description?: string;
  option_a: string;
  option_b: string;
  start_time: string;
  end_time: string;
  status: 'pending' | 'active' | 'settled' | 'cancelled';
  winning_option?: number;
  market_address?: string;
}

// 创建市场
export interface CreateMarketPayload {
  market_id: number;
  title: string;
  description?: string;
  option_a: string;
  option_b: string;
  start_time: string;
  end_time: string;
  status: string;
}

// 更新市场
export interface UpdateMarketPayload {
  title?: string;
  description?: string;
  option_a?: string;
  option_b?: string;
  status?: string;
}
```

### 2.2 替换前端API调用

**Step 2.2.1: 替换管理端市场页面**

📝 编辑 `fronted/app/admin/markets/page.tsx`:
```typescript
// ❌ 旧代码
const handleCreateOnchain = async (formData) => {
  const res = await fetch('/api/admin/markets/create_onchain', {
    method: 'POST',
    body: JSON.stringify(formData)
  });
};

// ✅ 新代码
import { adminApi } from '@/lib/api';

const handleCreateOnchain = async (formData) => {
  try {
    const result = await adminApi.markets.onchain.create({
      title: formData.title,
      option_a: formData.optionA,
      option_b: formData.optionB,
      start_time: Math.floor(new Date(formData.startTime).getTime() / 1000),
      end_time: Math.floor(new Date(formData.endTime).getTime() / 1000),
    });

    console.log('交易哈希:', result.data.txHash);
    console.log('市场ID:', result.data.marketId);
    // 刷新列表...
  } catch (error) {
    console.error('创建失败:', error.message);
  }
};
```

### 2.3 删除前端API Routes

**Step 2.3.1: 删除合约相关API**

```bash
# 删除管理端合约操作API
rm -rf fronted/app/api/admin/markets/create_onchain
rm -rf fronted/app/api/admin/markets/settle_onchain
rm -rf fronted/app/api/admin/markets/update_status_onchain
rm -rf fronted/app/api/admin/markets/withdraw_fee_onchain
rm -rf fronted/app/api/admin/markets/[id]/bind_onchain
```

**Step 2.3.2: 删除简单代理API**

```bash
# 删除所有仅做代理的API Routes
rm -rf fronted/app/api/admin/markets/route.ts
rm -rf fronted/app/api/admin/orders/route.ts
rm -rf fronted/app/api/admin/users/route.ts
# ... 根据实际情况删除其他代理API
```

**Step 2.3.3: 保留必要的SSR API (可选)**

```bash
# 仅保留需要SSR的API
fronted/app/api/
├── markets/route.ts          # SSR市场列表
└── sports/fixtures/route.ts  # SSR赛事数据
```

### 2.4 验收标准

**Phase 2 完成检查清单:**

- [ ] ✅ `lib/api/client.ts` 创建完成
- [ ] ✅ `lib/api/admin.ts` 创建完成
- [ ] ✅ `lib/api/types.ts` 创建完成
- [ ] ✅ 管理端所有页面改用新API客户端
- [ ] ✅ 删除至少23个合约相关API Routes
- [ ] ✅ 前端编译通过: `npm run build`
- [ ] ✅ 前端可以正常启动: `npm run dev`
- [ ] ✅ 浏览器控制台无CORS错误

**测试步骤:**
```bash
# 1. 启动后端
cd kmarket-backend
cargo run --release

# 2. 启动前端
cd fronted
npm run dev

# 3. 测试管理端
# 打开 http://localhost:3000/admin/markets
# 尝试创建市场,观察网络请求
# 应该直接请求 http://localhost:8080/api/v1/admin/onchain/markets/create
```

---

## 📅 Phase 3: 环境变量迁移 (优先级: 🔴 高)

**目标**: 敏感配置从前端迁移到后端

**时间**: 0.5 工作日

### 3.1 后端环境变量配置

📝 编辑 `kmarket-backend/.env`:
```bash
# === 数据库配置 ===
DATABASE_URL=postgresql://user:password@localhost/kmarket

# === 合约配置 ===
ONCHAIN_ETH_ENABLED=true
ADMIN_PRIVATE_KEY=0x...                    # ✅ 管理员私钥 (仅后端)
RPC_URL=https://bsc-testnet.publicnode.com
CHAIN_ID=97
CONTRACT_ADDRESS=0x...
MAX_GAS_PRICE=20000000000
GAS_LIMIT=500000

# === 应用配置 ===
JWT_SECRET=your-secret-key
FRONTEND_URL=http://localhost:3000         # CORS配置
```

### 3.2 前端环境变量清理

📝 编辑 `fronted/.env.local`:
```bash
# === 后端API ===
NEXT_PUBLIC_API_URL=http://localhost:8080  # ✅ 后端地址

# === 合约配置 (仅用于C端读取) ===
NEXT_PUBLIC_CONTRACT_ADDRESS=0x...
NEXT_PUBLIC_CHAIN_ID=97
NEXT_PUBLIC_RPC_URL=https://bsc-testnet.publicnode.com

# ❌ 删除以下变量:
# MARKET_OWNER_PRIVATE_KEY  → 移到后端
# OWNER_PRIVATE_KEY         → 移到后端
# NEXT_PUBLIC_BACKEND_URL   → 改名为NEXT_PUBLIC_API_URL
```

### 3.3 更新部署文档

📝 编辑 `kmarket-backend/BACKEND-DEPLOYMENT.md`:
```markdown
## 环境变量配置

**必需变量:**
- `ADMIN_PRIVATE_KEY`: 管理员钱包私钥 (用于合约操作)
- `DATABASE_URL`: PostgreSQL连接字符串
- `CONTRACT_ADDRESS`: 预测市场合约地址

**可选变量:**
- `FRONTEND_URL`: 前端地址 (CORS配置)
- `RPC_URL`: 区块链RPC节点
- `CHAIN_ID`: 链ID (97=BSC Testnet)
```

### 3.4 验收标准

- [ ] ✅ 后端 `.env` 包含 `ADMIN_PRIVATE_KEY`
- [ ] ✅ 前端 `.env.local` 不包含任何私钥
- [ ] ✅ 部署文档已更新
- [ ] ✅ `.gitignore` 包含 `.env` 和 `.env.local`

---

## 📅 Phase 4: 测试验证 (优先级: 🔴 高)

**目标**: 确保迁移后功能完整且安全

**时间**: 1-2 工作日

### 4.1 功能测试清单

**管理端功能测试:**
- [ ] ✅ 创建市场(上链) - `/admin/markets` 页面
- [ ] ✅ 更新市场状态(上链)
- [ ] ✅ 取消市场(上链)
- [ ] ✅ 结算市场(上链)
- [ ] ✅ 提取平台费用(上链)
- [ ] ✅ 查看市场列表
- [ ] ✅ 查看订单列表
- [ ] ✅ 查看用户列表

**C端功能测试:**
- [ ] ✅ 浏览市场列表
- [ ] ✅ 用户下注(钱包签名)
- [ ] ✅ 领取奖励(钱包签名)

### 4.2 安全审计清单

- [ ] ✅ 前端代码中无 `ADMIN_PRIVATE_KEY`
- [ ] ✅ 前端代码中无 `MARKET_OWNER_PRIVATE_KEY`
- [ ] ✅ 后端所有 `/api/v1/admin/*` 路由需要JWT验证
- [ ] ✅ CORS仅允许信任的前端域名
- [ ] ✅ 审计日志记录所有管理操作
- [ ] ✅ 私钥不出现在日志输出中

### 4.3 性能测试

**对比指标:**
- [ ] 请求延迟: 迁移前 vs 迁移后
- [ ] 网络跳转: 3跳 → 2跳
- [ ] 前端包大小: 减少 viem/ethers (可选)

### 4.4 验收标准

- [ ] ✅ 所有功能测试通过
- [ ] ✅ 安全审计无高危问题
- [ ] ✅ 性能指标不低于迁移前

---

## 📅 Phase 5: 代码优化 (优先级: 🟢 中)

**目标**: 清理冗余代码,提升代码质量

**时间**: 1 工作日

### 5.1 前端清理

```bash
# 删除未使用的依赖 (可选,如果管理端不再直接操作合约)
npm uninstall viem  # 前端管理端不再需要

# 删除未使用的文件
rm fronted/lib/contract-admin.ts  # 管理端合约操作文件
rm fronted/scripts/create-market.ts  # 合约操作脚本
```

### 5.2 后端优化

📝 创建统一错误处理 `kmarket-backend/src/onchain/errors.rs`:
```rust
use thiserror::Error;

#[derive(Error, Debug)]
pub enum ContractError {
    #[error("Invalid contract address: {0}")]
    InvalidAddress(String),

    #[error("Transaction failed: {0}")]
    TransactionFailed(String),

    #[error("Validation failed: {0}")]
    ValidationFailed(String),

    #[error("Network error: {0}")]
    NetworkError(String),
}
```

### 5.3 文档更新

- [ ] ✅ 更新 `README.md`
- [ ] ✅ 更新 `ARCHITECTURE.md`
- [ ] ✅ 更新 `API.md`
- [ ] ✅ 更新 `DEPLOYMENT.md`

### 5.4 验收标准

- [ ] ✅ 前端依赖包减少
- [ ] ✅ 后端代码结构清晰
- [ ] ✅ 文档齐全且准确

---

## 🎯 总体时间线

```
Week 1:
  Day 1-2: Phase 1 (后端API完善)
  Day 3-4: Phase 2 (前端API清理)
  Day 5:   Phase 3 (环境变量迁移)

Week 2:
  Day 1-2: Phase 4 (测试验证)
  Day 3:   Phase 5 (代码优化)
  Day 4:   Code Review & 文档
  Day 5:   上线准备
```

---

## 🚀 上线检查清单

**生产环境部署前:**
- [ ] ✅ 所有Phase验收标准通过
- [ ] ✅ Code Review完成
- [ ] ✅ 生产环境变量配置完成
- [ ] ✅ 数据库备份完成
- [ ] ✅ 回滚方案准备完成
- [ ] ✅ 监控告警配置完成

**上线步骤:**
1. ✅ 部署后端 (kmarket-backend)
2. ✅ 验证后端API正常
3. ✅ 部署前端 (fronted)
4. ✅ 验证前端功能正常
5. ✅ 监控观察30分钟
6. ✅ 如有问题执行回滚

---

## 📞 联系人

- **技术负责人**: [您的名字]
- **紧急联系**: [联系方式]

---

**Last Updated**: 2025-11-20
**Branch**: `refactor/frontend-backend-separation`
