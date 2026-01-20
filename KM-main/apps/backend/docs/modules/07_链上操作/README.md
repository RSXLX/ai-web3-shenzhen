---
status: 已审核
version: 1.0
last_updated: 2026-01-13
module: 链上操作
---

# 链上操作模块

## 1. 模块概述

链上操作模块负责与 EVM 链上智能合约交互，包括市场创建、订单上链、结算等操作。

### 1.1 核心功能

| 功能 | 说明 |
|-----|-----|
| 市场合约 | 创建/更新/结算链上市场 |
| Token 操作 | Mint KMARK Token |
| 交易队列 | 异步处理链上交易 |
| Nonce 管理 | 防止交易冲突 |

### 1.2 文件清单

| 文件 | 说明 |
|-----|-----|
| `src/onchain/eth.rs` | EVM 合约交互 |
| `src/onchain/tx_worker.rs` | 交易处理器 |
| `src/onchain/nonce_manager.rs` | Nonce 管理 |
| `src/onchain/chain_service.rs` | 链服务抽象 |
| `src/onchain/provider_pool.rs` | RPC 连接池 |
| `src/routes/admin_onchain.rs` | 链上操作 API |

---

## 2. 技术设计

### 2.1 架构

```
┌──────────────────────────────────────────────────────────┐
│                    Route Handlers                        │
└────────────────────────┬─────────────────────────────────┘
                         │
          ┌──────────────┴──────────────┐
          ▼                              ▼
┌─────────────────┐            ┌─────────────────┐
│ EthSettlementService │       │ KmarkTokenService │
│ (市场合约)       │            │ (Token合约)      │
└────────┬────────┘            └────────┬────────┘
         └──────────────┬───────────────┘
                        ▼
              ┌─────────────────┐
              │   tx_worker     │
              │ (异步交易处理)   │
              └────────┬────────┘
                       │
         ┌─────────────┴─────────────┐
         ▼                            ▼
┌─────────────────┐          ┌─────────────────┐
│  NonceManager   │          │  ChainService   │
└─────────────────┘          └─────────────────┘
```

### 2.2 合约接口

```rust
// PredictionMarket 合约
abigen!(PredictionMarket, r"[
    function createMarket(...) external returns (uint256)
    function updateMarketStatus(uint256 marketId, uint8 status) external
    function settleMarket(uint256 marketId, uint8 result) external
    function cancelMarket(uint256 marketId) external
    function placeOrder(...) external
]");

// KMARKToken 合约
abigen!(KMARKToken, r"[
    function mint(address to, uint256 amount) external
    function balanceOf(address account) external view returns (uint256)
]");
```

### 2.3 交易处理流程

```
RelayerTask 入队
    │
    ▼
┌────────────────┐
│ tx_worker 接收 │
└───────┬────────┘
        │
        ▼
┌────────────────┐
│ 获取 Nonce    │
└───────┬────────┘
        │
        ▼
┌────────────────┐
│ 构建签名交易   │
└───────┬────────┘
        │
        ▼
┌────────────────┐
│ 发送到链上     │
└───────┬────────┘
        │
        ▼
┌────────────────┐
│ 更新状态=pending │
└───────┬────────┘
        │
        ▼
┌────────────────┐
│ 异步等待确认   │
└───────┬────────┘
        │
    ┌───┴───┐
    ▼       ▼
confirmed  failed
```

---

## 3. API 接口

### 3.1 创建链上市场

```
POST /api/v1/admin/onchain/markets/create
Authorization: Bearer <admin_token>
Content-Type: application/json

{
  "title": "Lakers vs Warriors",
  "option_a": "Lakers",
  "option_b": "Warriors",
  "start_time": 1736762400,
  "end_time": 1736773200
}
```

### 3.2 更新链上市场状态

```
PUT /api/v1/admin/onchain/markets/{id}/status
Content-Type: application/json

{
  "status": "active"
}
```

### 3.3 链上结算市场

```
POST /api/v1/admin/onchain/markets/{id}/settle
Content-Type: application/json

{
  "result": 1
}
```

### 3.4 取消链上市场

```
POST /api/v1/admin/onchain/markets/{id}/cancel
```

### 3.5 提取平台费

```
POST /api/v1/admin/onchain/markets/{id}/withdraw-fee
```

### 3.6 公共创建接口

```
POST /api/v1/onchain/public/markets/create
POST /api/v1/onchain/public/markets/{id}/bind
```

---

## 4. 模块规格

### 4.1 EthSettlementService

```rust
impl EthSettlementService {
    pub fn new(config: EthConfig) -> Self;
    pub async fn create_market(...) -> Result<U256>;
    pub async fn get_market(market_id: U256) -> Result<MarketData>;
    pub async fn next_market_id() -> Result<U256>;
    pub async fn update_market_status(...) -> Result<TxHash>;
    pub async fn settle(market_id, result, ...) -> Result<TxHash>;
    pub async fn cancel_market(...) -> Result<TxHash>;
    pub async fn withdraw_platform_fee(...) -> Result<TxHash>;
}
```

### 4.2 KmarkTokenService

```rust
impl KmarkTokenService {
    pub fn new(config: TokenConfig) -> Self;
    pub async fn mint_kmark(to: Address, amount: U256, ...) -> Result<TxHash>;
    pub async fn balance_of(address: Address) -> Result<U256>;
    pub fn token_decimals() -> u8;
}
```

### 4.3 tx_worker

```rust
pub async fn run_worker(
    mut rx: Receiver<RelayerTask>,
    db_pool: PgPool,
    chain_service: Arc<ChainService>,
    nonce_manager: Arc<dyn NonceProvider>,
    wallets: HashMap<Address, LocalWallet>,
);

pub async fn recover_pending_orders(
    db_pool: &PgPool,
    tx_sender: &Sender<RelayerTask>,
) -> Result<()>;
```

---

## 5. 配置项

| 变量 | 必填 | 说明 |
|-----|-----|-----|
| ONCHAIN_ETH_ENABLED | 否 | 启用链上功能 |
| RPC_URL | 条件 | EVM RPC URL |
| PRIVATE_KEY | 条件 | 签名私钥 |
| CONTRACT_ADDRESS | 条件 | 市场合约地址 |
| TOKEN_ADDRESS | 条件 | KMARK Token 地址 |

---

## 6. 常见问题

### 6.1 Nonce 冲突

**问题**: 多个交易使用相同 Nonce

**解决**: 使用 NonceManager 集中管理

### 6.2 交易确认超时

**问题**: 等待确认时超时

**解决**: 
1. 设置 120 秒超时
2. 失败后标记待重试

### 6.3 Gas 估算不足

**问题**: 交易因 Gas 不足失败

**解决**: 预留 20% 余量
```rust
let gas_limit = estimated_gas * 120 / 100;
```
