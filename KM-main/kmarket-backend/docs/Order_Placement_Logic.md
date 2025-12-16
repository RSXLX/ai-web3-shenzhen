# KMarket 下单逻辑说明

本文档详细说明了 KMarket 后端系统的下单逻辑，涵盖了从 API 请求接收到链上交易确认的全过程。

## 1. 概述

下单流程采用 **异步处理** 模式，旨在提供高并发支持和更好的用户体验。
1. **API 层**：负责快速校验（余额检查）和持久化（写入 DB），立即返回响应。
2. **Relayer 层**：后台 Worker 异步消费任务，负责构建交易、签名并上链。
3. **确认层**：独立协程轮询链上回执，更新最终状态。

## 2. 详细流程

### 2.1 API 请求处理 (`src/routes/orders.rs`)

入口函数：`create_order`

1.  **接收参数**：接收 `CreateOrderBody`，包含 `order_id`, `user_id`, `market_id`, `amount`, `odds`, `option`, `signature`。
2.  **资金预检 (Fast Fail)**：
    *   查询数据库获取用户钱包地址。
    *   调用 `ChainService::verify_user_funds` 检查用户链上余额是否充足。
    *   *注：`ChainService` 支持 RPC 和 Explorer 双重校验机制，确保余额准确。*
    *   如果余额不足，直接返回 `400 BadRequest`。
3.  **持久化 (Database)**：
    *   使用 `OrderRepository::create_with_audit` 将订单写入数据库。
    *   初始状态：`status = 'placed'`, `onchain_status` 默认为 `PENDING`（隐含）。
    *   同时记录审计日志。
4.  **构建任务 (RelayerTask)**：
    *   将订单参数编码为合约调用数据 `placeOrder(marketId, option, amount, odds, signature)`。
    *   创建 `RelayerTask` 对象，包含目标合约地址、CallData 等信息。
5.  **推送到队列**：
    *   将 `RelayerTask` 发送到内存 Channel (`state.tx_sender`)。
    *   如果发送失败（极少情况），返回 `500 InternalServerError`。
6.  **返回响应**：
    *   返回 `202 Accepted`，包含 `order_id` 和状态 `pending_submission`。

### 2.2 异步上链 (`src/onchain/tx_worker.rs`)

Worker 函数：`run_worker` -> `process_task`

1.  **消费任务**：从 Channel 中读取 `RelayerTask`。
2.  **准备 Relayer 钱包**：从配置的钱包集合中选择一个 Relayer 账户。
3.  **Nonce 管理**：通过 `NonceManager` 获取下一个可用的 Nonce。
4.  **交易构建**：
    *   解析 CallData 和 Value。
    *   获取当前 Gas Price。
    *   估算 Gas Limit (如果任务未指定)。
    *   构建 EIP-1559 交易对象。
5.  **签名与广播**：
    *   使用 Relayer 私钥对交易进行签名。
    *   调用 `ChainService::send_raw_transaction` 广播交易到区块链网络。
6.  **更新状态**：
    *   更新数据库：设置 `onchain_status = 'SUBMITTED'`，记录 `tx_hash` 和 `relayer_address`。
7.  **启动确认监听**：
    *   Spawn 一个新的异步任务 `wait_for_confirmation` 专门负责等待该交易的结果。

### 2.3 交易确认 (`wait_for_confirmation`)

1.  **轮询回执**：每隔 2 秒查询一次交易回执 (`TransactionReceipt`)。
2.  **超时处理**：
    *   如果 120 秒内未获得确认，视为超时。
    *   更新 DB：`status = 'cancelled'`, `onchain_status = 'FAILED'`, 记录错误信息。
3.  **确认成功**：
    *   交易状态为 1 (Success)：更新 DB `onchain_status = 'CONFIRMED'`, 记录 `gas_used`。
    *   交易状态为 0 (Revert)：更新 DB `status = 'cancelled'`, `onchain_status = 'FAILED'`, 记录 `gas_used`。

## 3. 容灾与恢复 (`recover_pending_orders`)

为了防止服务重启导致内存 Channel 中的任务丢失，系统在启动时执行恢复逻辑：

1.  **扫描挂起订单**：查询数据库中所有 `onchain_status = 'PENDING'` 的订单。
2.  **重新入队**：
    *   根据数据库记录重新构建 `RelayerTask`。
    *   重新发送到 `tx_sender` Channel。
3.  **效果**：确保所有已存入数据库但未上链的订单在服务重启后能继续处理。

## 4. 核心组件交互图

```mermaid
sequenceDiagram
    participant User
    participant API
    participant DB
    participant Channel
    participant Worker
    participant Chain

    User->>API: POST /create_order
    API->>DB: Get User Address
    API->>Chain: Verify Funds (RPC/Explorer)
    alt Insufficient Funds
        Chain-->>API: Error
        API-->>User: 400 Bad Request
    else Sufficient Funds
        API->>DB: Insert Order (PENDING)
        API->>Channel: Push RelayerTask
        API-->>User: 202 Accepted
    end

    loop Background Process
        Worker->>Channel: Pop Task
        Worker->>Chain: Get Gas/Nonce
        Worker->>Worker: Sign Transaction
        Worker->>Chain: Send Raw Tx
        Worker->>DB: Update status = SUBMITTED
        
        par Wait Confirmation
            Worker->>Chain: Poll Receipt
            alt Confirmed
                Worker->>DB: Update status = CONFIRMED
            else Failed/Revert
                Worker->>DB: Update status = CANCELLED
            end
        end
    end
```

## 5. 数据模型摘要

### CreateOrderBody
- `user_id`: 用户标识
- `market_id`: 市场标识
- `amount`: 下注金额
- `odds`: 赔率
- `option`: 选项 (Yes/No 等)
- `signature`: 用户对订单的签名 (EIP-712 或类似)

### RelayerTask
- `task_id`: 内部任务 UUID
- `to`: 合约地址
- `data`: 编码后的 CallData
- `retry_count`: 重试次数
