# 系统架构与需求符合度评审报告

**评审对象**: `Requirement_Backend_Fund_Security.md` (v2.1)  
**评审时间**: 2025-12-11  
**评审结论**: **架构严重不符，需进行重大重构**

---

## 1. 总体评价

需求文档定义了一个高安全、高可靠的金融级交易系统（双重校对、原子扣款、Gasless Relayer），但当前的后端代码 (`kmarket-backend`) 仅为一个基础的信息管理系统（CRUD）。

**当前架构无法支撑核心需求**，主要体现在：
1.  **缺乏资金处理能力**: 当前仅记录订单数据，无任何链上交互能力（Read-only）。
2.  **基础设施缺失**: 缺少多节点 RPC 管理、Nonce 管理、密钥管理服务 (KMS)。
3.  **并发模型风险**: 需求中定义的“同步轮询回执”在 HTTP 请求中极易超时，需引入异步任务机制。

---

## 2. 详细差距分析 (Gap Analysis)

### 2.1 双重校对机制 (Dual Verification)

*   **需求**: 并发请求 RPC 节点和 Explorer API，比对余额。
*   **现状**: 
    *   `src/onchain/eth.rs` 中的 `EthConfig` 仅支持单个 `RPC_URL`。
    *   缺少 Explorer API (Etherscan/BscScan) 的客户端实现。
    *   `AppState` 中没有存储 HTTP Client 复用池。
*   **风险**: 单点故障风险高，无法满足“双重验证”的硬性要求。

### 2.2 原子性扣减流程 (Atomic Deduction)

*   **需求**: 检查余额 -> 提交交易 -> **轮询回执** -> 入库。
*   **现状**: 
    *   `src/routes/orders.rs` 是纯数据库操作。
    *   **架构缺陷**: 在 HTTP 接口中执行“轮询回执” (Loop Polling) 是极其危险的。区块链交易确认可能需要 15s 到数分钟。HTTP 接口通常有 30s-60s 超时限制。
    *   **建议**: 必须将架构调整为 **"提交即返回 Pending" + "后台 Worker 轮询状态"** 的异步模式，或者使用 WebSocket 推送结果给前端。

### 2.3 Gasless Relayer (x402 集成)

*   **需求**: 后端 Relayer 钱包代付 Gas，管理 Nonce，集成 x402 Intent。
*   **现状**: 
    *   完全缺失 Relayer 钱包管理逻辑。
    *   缺少 `NonceManager`。在并发下单场景下，若不严格管理 Nonce（如使用 Redis 原子递增），会导致大量交易因 Nonce 冲突而失败。
    *   `payments_x402.rs` 仅为基础 API 封装，未集成到下单流程中。

### 2.4 安全性 (密钥管理)

*   **需求**: 严禁明文存储私钥，使用 AWS KMS / Vault。
*   **现状**: `src/onchain/eth.rs` 第 90 行直接从环境变量读取 `ADMIN_PRIVATE_KEY`。
    ```rust
    admin_private_key: std::env::var("ADMIN_PRIVATE_KEY").context("...")?,
    ```
*   **结论**: 不符合安全审计要求。

---

## 3. 架构调整建议 (Action Items)

为满足需求，建议对系统架构进行以下调整：

### 3.1 引入 `ChainService` 模块
在 `src/onchain` 下新建服务，负责底层交互：
*   **ProviderPool**: 管理 3+ 个 RPC 节点，自动切换坏节点。
*   **Verifier**: 封装 Etherscan/RPC 的双重比对逻辑。
*   **Signer**: 抽象签名接口，支持 Local Key (开发环境) 和 KMS (生产环境)。

### 3.2 重构下单流程 (Async Flow)
鉴于链上交互的延迟性，建议修改交互时序：

1.  **API 层**: 
    *   接收 `OrderRequest` (含签名)。
    *   执行 **双重余额校对** (快速失败)。
    *   写入 DB，状态为 `PENDING_ONCHAIN`。
    *   将任务推送到内存队列 (Channel) 或 Redis 队列。
    *   **立即返回** 订单ID给前端。
2.  **Worker 层 (后台任务)**:
    *   消费队列任务。
    *   分配 Relayer Nonce。
    *   发送交易 (`transferFrom` + Gasless)。
    *   监听交易回执 (Receipt)。
    *   更新 DB 状态为 `PLACED` 或 `FAILED`。
    *   通过 WebSocket 通知前端最终结果。

### 3.3 数据库变更
*   `orders` 表需新增: `tx_hash` (varchar), `relayer_address` (varchar), `gas_fee` (decimal).
*   新增 `wallet_ledger` 表用于记录资金流水（作为对账依据）。

### 3.4 补充 EIP-712 支持
*   在 `src/models` 中定义 EIP-712 的 Rust 结构体，并实现 `ethers::types::eip712::Eip712` trait，用于后端验签。

---

## 4. 结论

该需求文档定义完善，但**现有的代码库基础过于薄弱**。若要实现文档中的功能，实际上需要**重写**整个 `create_order` 链路，并引入大量的后台基础设施代码。

**建议下一步**: 
优先实现 **3.1 `ChainService`** 和 **3.4 EIP-712 验签**，这是所有资金安全的基础。
