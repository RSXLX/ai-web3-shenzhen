# 后端资金安全与余额管理需求文档

**版本**: v2.1  
**状态**: 待评审  
**最后更新**: 2025-12-11  

## 1. 问题背景与现状分析

### 1.1 核心漏洞
目前的 `create_order` 接口 (`src/routes/orders.rs`) 存在严重的安全逻辑缺陷。该接口仅作为一个“记账”功能，接收前端传递的订单参数（用户ID、市场ID、金额、赔率等）并直接存入数据库，缺乏最关键的资金验证步骤。

**风险点**:
1.  **凭空下注**: 恶意用户可以绕过前端，直接调用 API 发送虚假订单，后端照单全收，导致数据库中产生大量未实际支付的“有效订单”。
2.  **余额透支**: 即使是正常用户，如果并发请求或网络延迟，也可能导致超出其账户余额的下注。
3.  **数据不一致**: 数据库中的订单状态与链上或内部钱包的资金状态完全脱节。

---

## 2. 核心原则：链上权威数据源 (On-chain Authority)

为彻底解决资金安全问题，本系统必须遵循以下原则：

1.  **唯一数据源**: 必须严格使用区块链上的原始数据（RPC节点）作为唯一的余额和状态来源。
2.  **零信任本地缓存**: 禁止使用任何本地数据库（如 `wallet_balances` 表）中的数据作为扣款或验证的依据。本地数据仅可用于展示加速或历史记录，不可用于鉴权。
3.  **双重校对**: 关键资金操作必须经过“主节点 + 第三方浏览器”的双重验证。

---

## 3. 详细需求定义

### 3.1 双重校对机制 (Dual Verification)

在执行任何扣款或下单操作前，必须通过两个独立的通道验证用户余额。

*   **通道 A (主校对)**: 后端连接的高性能 RPC 节点 (如 Infura/Alchemy/QuickNode)。
*   **通道 B (次校对)**: 区块链浏览器 API (如 Etherscan/BscScan/Solscan)。

**验证逻辑**:
1.  并发请求通道 A 和通道 B 获取目标地址余额。
2.  比对两者返回的数值。
3.  **判定规则**:
    *   若 `|Balance_A - Balance_B| == 0`: 验证通过。
    *   若不一致: 触发告警，暂停该用户的交易操作，返回 `System Error: Balance Mismatch`。

### 3.2 后端原子性扣减流程 (Atomic Deduction)

后端作为执行主体（Agent），在接收到用户下单请求后，需执行以下原子流程：

```mermaid
sequenceDiagram
    participant User
    participant Backend
    participant RPC as RPC Node
    participant Explorer as Block Explorer
    participant Contract as Smart Contract
    participant DB

    User->>Backend: 发起下单请求 (MarketID, Amount)
    
    rect rgb(240, 248, 255)
        Note right of Backend: 步骤 1: 双重余额校对
        par 并行查询
            Backend->>RPC: getBalance(User)
            Backend->>Explorer: getBalance(User)
        end
        Backend->>Backend: 比对余额 & 检查 >= Amount
    end
    
    rect rgb(255, 240, 245)
        Note right of Backend: 步骤 2: 执行扣减 (On-Chain)
        Backend->>Contract: transferFrom(User, Vault, Amount)
        Note right of Contract: 前提: 用户已 Approve 额度给后端/合约
        Contract-->>Backend: TxHash
    end

    rect rgb(240, 255, 240)
        Note right of Backend: 步骤 3: 确认与入库
        loop 轮询回执
            Backend->>RPC: getTransactionReceipt(TxHash)
        end
        Backend->>DB: 记录订单 (Status: Placed, TxHash)
        Backend->>DB: 记录流水 (WalletLedger)
    end
    
    Backend-->>User: 下单成功
```

### 3.3 链上交互规范

#### 3.3.1 连接与通信
*   **协议**: 优先使用 **WebSocket (WSS)** 订阅事件，同时保持 **HTTP (RPC)** 用于主动查询和发送交易。
*   **节点池**: 配置至少 3 个 RPC 端点，实现自动故障转移 (Failover)。

#### 3.3.2 智能合约调用
*   **方法**: 使用 `transferFrom` (ERC20) 或 `deposit` (Native Token 封装)。
*   **前提**: 用户需在前端先执行 `Approve` 操作，授权后端控制的合约或中间人钱包进行扣款。
*   **Gas 策略**:
    *   获取当前网络 `baseFee`。
    *   设置 `priorityFee` 为当前网络的 `SafeLow` + 10% 以确保打包但不浪费。
    *   若交易 pending 超过 60秒，触发 **Gas Bump** (加速) 机制，增加 20% Gas Price 重发。

#### 3.3.3 签名机制
*   后端需安全管理 `Operator Private Key` (操作员私钥)。
*   使用 AWS KMS 或 HashiCorp Vault 管理私钥，严禁明文存储在代码或环境变量中。
*   所有交易必须在内存中签名，签名后立即清除私钥残留。

#### 3.3.4 错误处理与重试
*   **RPC 超时**: 立即切换备用节点重试 (最多 3 次)。
*   **Gas 不足 (Out of Gas)**: 标记订单失败，不自动重试，需人工/系统退款逻辑介入。
*   **执行回滚 (Revert)**: 解析 Revert Reason (如 `Insufficient allowance`)，明确反馈给用户。

---

## 4. 异常场景处理方案

| 场景 | 现象 | 处理方案 | 补偿机制 |
| :--- | :--- | :--- | :--- |
| **余额不一致** | RPC显示有钱，浏览器显示无钱 | 拒绝交易，锁定账户 5 分钟后重试 | 记录安全日志，通知运维 |
| **交易卡死** | TxHash 生成后 5分钟无回执 | 发起 `cancel` 交易 (相同 Nonce 转给自己 0 ETH) 或 Gas 加速 | 若最终失败，释放用户订单锁 |
| **扣款成功但入库失败** | 链上已扣款，DB 宕机 | 服务重启后扫描 `Pending` 交易，通过链上 Logs 补录订单 | 启动后台补单 Worker |
| **重放攻击** | 恶意重发历史请求 | 校验 `idempotency_key` (幂等键) 和 Nonce | 数据库唯一索引约束 |

---

## 5. 安全审计点

1.  **私钥管理**: 检查操作员私钥是否隔离存储，是否有轮换机制。
2.  **额度管控**: 后端调用的 `transferFrom` 必须严格校验 `Amount`，防止恶意掏空用户授权额度。
3.  **双重验证**: 确保 RPC 和 Explorer 的 API Key 独立管理，防止单点被黑。
4.  **日志脱敏**: 所有的日志记录中，必须对用户私钥（如有）、API Key 进行掩码处理。

---

## 6. 技术实现伪代码 (Rust)

### 6.1 双重校对服务

```rust
async fn dual_verify_balance(user: Address, required: U256) -> Result<(), Error> {
    // 1. 并行发起查询
    let (rpc_bal, exp_bal) = tokio::join!(
        eth_provider.get_balance(user),
        etherscan_api.get_balance(user)
    );

    let rpc_val = rpc_bal?;
    let exp_val = exp_bal?;

    // 2. 严格比对
    if rpc_val != exp_val {
        error!("Security Alert: Balance mismatch for {:?}. RPC: {}, Explorer: {}", user, rpc_val, exp_val);
        return Err(Error::SecurityRisk("Balance verification failed"));
    }

    // 3. 额度检查
    if rpc_val < required {
        return Err(Error::InsufficientFunds);
    }

    Ok(())
}
```

### 6.2 原子化扣减

```rust
async fn execute_atomic_deduction(order_req: OrderRequest) -> Result<TxReceipt, Error> {
    // 1. 双重验证
    dual_verify_balance(order_req.user, order_req.amount).await?;

    // 2. 构建交易 (TransferFrom)
    let tx = contract.transfer_from(order_req.user, vault_address, order_req.amount);
    
    // 3. 估算 Gas & 发送
    let pending_tx = tx.send().await?;
    
    // 4. 等待回执 (带超时)
    let receipt = pending_tx.await?.ok_or(Error::TxDropped)?;

    if receipt.status != Some(U64::from(1)) {
        return Err(Error::TxReverted);
    }

    // 5. 更新 DB (在调用此函数的外层进行)
    Ok(receipt)
}
```

---

## 7. Gasless Transaction (Relayer) 需求分析

为提升用户体验，系统需支持 "Gasless" (无 Gas) 交易模式。用户无需持有原生代币 (ETH/SOL) 支付 Gas 费，而是由后端 Relayer 钱包代付。

### 7.1 核心架构：Relayer 模式

*   **角色定义**:
    *   **User (Signer)**: 仅负责对交易内容进行签名 (EIP-712)，不直接与区块链交互。
    *   **Relayer (Payer)**: 后端服务，持有含 Gas 代币的钱包，负责将用户签名包装并提交上链，支付 Gas 费。
    *   **x402 Service**: 集成 x402 支付协议，用于管理 Gas 资金流或作为代付通道。

### 7.2 x402 集成流程

根据 `payments_x402` 模块的定义，我们将利用 x402 的 Intent 机制来管理代付行为。

1.  **创建代付意图 (Create Intent)**:
    *   用户发起下单请求时，后端首先调用 x402 API 创建一个 `Gas Payment Intent`。
    *   该 Intent 用于追踪本次代付的成本和状态。
2.  **代付执行**:
    *   后端使用配置的 **Relayer Wallet** (在 x402 配置或本地配置中) 对交易进行签名和广播。
3.  **状态同步**:
    *   交易上链后，更新 x402 Intent 的状态为 `Completed`。

### 7.3 详细交互时序 (Gasless Flow)

```mermaid
sequenceDiagram
    participant User
    participant Backend
    participant x402 as x402 API
    participant Chain as Blockchain

    User->>User: 构建订单数据 (EIP-712)
    User->>User: 签名 (Signature)
    User->>Backend: 提交订单 (OrderParams + Signature)

    rect rgb(230, 240, 255)
        Note right of Backend: 阶段 1: 验证与准备
        Backend->>Backend: 验证签名 (ecrecover)
        Backend->>Backend: 验证业务逻辑 (余额/赔率)
        Backend->>x402: POST /intents (Type: GasPay)
        x402-->>Backend: IntentID (Created)
    end

    rect rgb(255, 240, 245)
        Note right of Backend: 阶段 2: 交易中继 (Relay)
        Backend->>Backend: 估算 Gas (EstimateGas)
        Backend->>Backend: Relayer 钱包签名 (Paying Gas)
        Backend->>Chain: 发送交易 (Submit Transaction)
        Chain-->>Backend: TxHash
    end

    Backend-->>User: 订单提交成功 (TxHash)
```

### 7.4 关键功能点

#### 7.4.1 EIP-712 签名验证
*   **Domain Separator**: 定义明确的 `name`, `version`, `chainId`, `verifyingContract` 防止跨链重放。
*   **TypeHash**: 严格定义 `Order(uint256 amount, uint256 nonce, ...)` 结构。
*   **Nonce 管理**: 后端需维护用户的 `RelayerNonce`，防止同一签名被多次提交。

#### 7.4.2 Relayer 钱包管理
*   **资金监控**: 设置监控脚本，当 Relayer 钱包余额低于阈值 (如 0.5 ETH) 时报警。
*   **并发控制**: 由于以太坊/EVM 链的 Nonce 顺序性，Relayer 需使用 `Mutex` 或 `Queue` 确保交易按序发送，或使用多个 Relayer 钱包轮询。

#### 7.4.3 风险控制
*   **Gas 限制**: 单笔交易 Gas 上限 (如 500,000 gas)。
*   **Gas Price 熔断**: 若当前网络 BaseFee 超过阈值 (如 100 Gwei)，暂停 Gasless 服务，提示用户稍后重试。
*   **白名单/限频**: 每个用户每分钟最多 N 笔 Gasless 交易。

### 7.5 异常处理
*   **Relayer 交易失败**: 若 Relayer 发送失败 (如 Nonce 冲突)，需在后端队列中重试，用户端无感知。
*   **用户签名无效**: 直接返回 400 错误。
