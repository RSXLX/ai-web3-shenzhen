# Phase 2 实现方案：中间件与 NonceManager (MVP / In-Memory 版)

**文档状态**: 已修订 (Integration Optimized)  
**对应阶段**: Phase 2 (Middleware Layer)  
**目标**: 解决 Relayer 模式下的并发交易冲突问题，确保交易按序上链。  
**约束**: **不引入 Redis**，仅使用内存结构实现（适用于单实例部署）。

---

## 1. 核心目标与需求分析

1.  **Nonce 严格顺序管理**: 在高并发环境下，确保为每个 Relayer 钱包分配的 Nonce 是严格递增且不重复的。
2.  **进程内并发控制**: 防止多个并发请求同时操作同一个 Relayer 钱包。
3.  **任务解耦**: 使用内存通道（Channel）实现“生产者-消费者”模型，平滑流量峰值。
4.  **轻量级架构**: 移除外部存储依赖，降低 MVP 阶段的运维复杂度。

---

## 2. 技术架构设计

### 2.1 组件交互流程
```mermaid
graph TD
    A[API Handler] -->|Send Task| B(Tokio Channel: mpsc::Sender)
    C[Relayer Worker] -->|Receive Task| B
    C -->|Acquire Lock| D{InMemory Mutex}
    C -->|Check Override| C1{task.nonce?}
    C1 --Yes--> C2[Use Provided Nonce]
    C1 --No--> E[NonceManager: Get Next]
    E -->|Atomic Add| F[(Memory Map)]
    E -.->|Sync (Init/Error)| G[Chain RPC]
    C -->|Send Tx| G
    G -->|Success| H[Update Order Status]
    G -->|Fail| I[Retry Policy]
```

### 2.2 技术栈选型
*   **队列**: `tokio::sync::mpsc` (多生产者-单消费者模式)。
*   **并发安全**: `tokio::sync::Mutex`, `std::sync::atomic`, `dashmap` (可选) 或 `std::collections::HashMap`。
*   **依赖库**: 
    *   标准库与 `tokio` 即可，无需 `redis`。

---

## 3. 数据结构与接口定义

### 3.1 交易任务结构 (Task Queue Item)
```rust
#[derive(Debug, Clone)]
pub struct RelayerTask {
    pub task_id: String,      // UUID
    pub order_id: String,     // 业务订单ID
    pub relayer_address: String, 
    pub to: String,           
    pub data: String,         // Hex String (0x prefixed ABI encoded data)
    pub value: String,        // Hex String (0x prefixed amount in wei)
    
    // Optional fields for advanced control (Phase 3 compatibility)
    pub gas_limit: Option<u64>, // Pre-calculated gas limit. If None, worker estimates.
    pub nonce: Option<u64>,     // Explicit nonce override. If None, worker gets next from manager.
                                // Essential for "Gas Bump" / Resubmission logic.
    
    pub priority: u8,         
    pub retry_count: u32,     
    pub created_at: i64,      
}
```

### 3.2 NonceManager 接口设计
定义于 `src/onchain/nonce_manager.rs`。
```rust
#[async_trait]
pub trait NonceProvider: Send + Sync {
    /// 获取下一个可用 Nonce，并自动递增内部计数器
    async fn get_next_nonce(&self, address: Address) -> Result<U256, MiddlewareError>;
    
    /// 强制从链上同步 Nonce (服务启动或异常恢复时调用)
    async fn sync_from_chain(&self, address: Address) -> Result<U256, MiddlewareError>;
    
    /// 重置 Nonce (人工干预)
    async fn reset_nonce(&self, address: Address, nonce: U256) -> Result<(), MiddlewareError>;
    
    /// 获取当前本地缓存的 Nonce 值 (不自增) - 用于监控
    async fn peek_current_nonce(&self, address: Address) -> Result<U256, MiddlewareError>;
}
```

### 3.3 错误处理 (MiddlewareError)
```rust
#[derive(Debug, thiserror::Error)]
pub enum MiddlewareError {
    #[error("Lock acquisition failed")]
    LockError,
    #[error("Chain provider error: {0}")]
    ChainError(String),
    #[error("Internal error: {0}")]
    InternalError(String),
}
```

---

## 4. 详细实施步骤

### Step 1: 依赖管理
无需新增 `redis` 依赖。确认 `Cargo.toml` 中已有 `tokio` 和 `async-trait`。

### Step 2: 实现 InMemoryNonceManager (`src/onchain/nonce_manager.rs`)
*   **结构体**:
    ```rust
    pub struct InMemoryNonceManager {
        // Key: Relayer Address, Value: Current Nonce (U256)
        nonces: DashMap<Address, U256>,
        provider: Arc<ProviderPool>, 
    }
    ```
*   **逻辑**:
    *   `get_next_nonce`: 
        1.  查找 Map 中是否存在该地址的 Nonce。
        2.  如果不存在，先调用 `sync_from_chain` 初始化。
        3.  如果存在，返回当前值，并将 Map 中的值 +1。
        4.  (注意并发安全：需保证 读取+更新 是原子操作)。

### Step 3: 实现任务队列与 Worker (`src/onchain/tx_worker.rs`)
*   **Channel**: 在 `main.rs` 中创建 `mpsc::channel(1000)`。
*   **Worker Loop**:
    ```rust
    pub async fn run_worker(mut rx: Receiver<RelayerTask>, nonce_manager: Arc<dyn NonceProvider>, chain_service: Arc<ChainService>) {
        while let Some(task) = rx.recv().await {
            process_task(task, &nonce_manager, &chain_service).await;
        }
    }
    ```
*   **Process Logic**:
    1.  **Nonce Selection**:
        *   If `task.nonce` is `Some(n)`, use `n`.
        *   If `task.nonce` is `None`, call `nonce_mgr.get_next_nonce(task.from)`.
    2.  **Gas Limit**:
        *   If `task.gas_limit` is `Some(g)`, use `g`.
        *   If `None`, call `provider.estimate_gas(...)`.
    3.  **Build & Sign**: Construct transaction.
    4.  **Send**: `chain_service.send_raw_transaction(...)`.
    5.  **Result Handling**: Log result, potentially update DB (async).

### Step 4: 集成到 AppState
*   修改 `src/state.rs`:
    ```rust
    pub struct AppState {
        // ... existing fields
        pub tx_sender: mpsc::Sender<RelayerTask>, 
    }
    ```
*   在 `main.rs` 启动时初始化并注入。

---

## 5. 配置与约束

### 5.1 环境变量
无新增 Redis 相关配置。

### 5.2 部署约束 (Critical)
*   **单实例部署**: 本方案依赖进程内内存状态。**严禁**部署多个后端实例，否则会导致 Nonce 冲突。
*   **优雅停机**: 必须处理 SIGTERM 信号，确保 Channel 中的任务被处理完。

---

## 6. 风险评估与应对 (MVP)

| 风险场景 | 影响程度 | 缓解策略 |
| :--- | :--- | :--- |
| **服务重启** | 内存队列中的待处理任务丢失 | 1. 客户端重试机制。<br>2. 后续升级为 DB 驱动的任务表。 |
| **Nonce 错乱** | 交易失败 | 遇到 `nonce too low/high` 错误时，Worker 自动触发 `sync_from_chain` 进行自愈。 |
| **单点故障** | 服务挂掉导致无法下单 | MVP 阶段接受单点风险；通过守护进程 (systemd/k8s) 自动重启。 |

---

## 7. 验收标准

1.  **并发测试**: 
    *   使用测试脚本并发发送 50 个下单请求。
    *   验证: 所有请求均被 Worker 逐个处理，链上 Nonce 连续递增，无报错。
2.  **Gas Bump 测试 (Phase 3 预演)**:
    *   发送一个任务，记录其 Nonce (例如 10)。
    *   发送第二个任务，强制指定 `nonce = 10`，并提高 Gas Price。
    *   验证: 第二个交易成功替换第一个交易（或至少被 RPC 接受）。
