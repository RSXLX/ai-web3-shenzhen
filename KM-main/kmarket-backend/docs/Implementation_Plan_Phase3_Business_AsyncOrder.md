# Phase 3 实现方案：业务层重构 (Async Order)

**文档状态**: 已评审 & 优化  
**对应阶段**: Phase 3 (Business Layer)  
**依赖项**: Phase 2 (NonceManager & In-Memory Channel) 已完成  
**目标**: 将下单流程重构为“异步提交 + 后台处理”模式，利用 Phase 2 构建的 `RelayerTask` 通道实现高吞吐下单，并完善订单全生命周期管理。

---

## 1. 核心目标与架构调整

### 1.1 核心目标
1.  **接口解耦**: `POST /orders` 仅负责校验和入库，响应时间从 ~2000ms 降至 <100ms。
2.  **异步上链**: 利用 `AppState.tx_sender` (Tokio Channel) 将交易任务异步化，消除前端等待。
3.  **闭环管理**: 完善 Worker 对数据库的回写机制 (`PENDING` -> `SUBMITTED` -> `CONFIRMED`/`FAILED`)。

### 1.2 架构调整 (Based on Phase 2)
*   **当前队列**: In-Memory `mpsc::channel` (Phase 2 MVP 实现)。
*   **未来升级**: Redis List (当需要跨进程共享或持久化队列时引入)。
*   **核心组件**:
    *   **API Layer**: 生产者，构建 `RelayerTask` 并推送至 Channel。
    *   **Worker Layer**: 消费者，持有 `NonceManager` 和 `PgPool`，负责上链和状态更新。

---

## 2. 业务流程重构详情

### 2.1 数据库 Schema 变更
`orders` 表需新增字段以支持异步状态流转：
*   `tx_hash` (VARCHAR): 链上交易哈希 (Nullable)。
*   `relayer_address` (VARCHAR): 使用的 Relayer 地址。
*   `onchain_status` (VARCHAR): 
    *   `PENDING`: 已入库，待发送。
    *   `SUBMITTED`: 已发送至链上节点 (MemPool)。
    *   `CONFIRMED`: 链上已确认 (Receipt Status = 1)。
    *   `FAILED`: 上链失败或执行 Revert。
*   `error_msg` (TEXT): 错误详情。
*   `gas_used` (DECIMAL): 实际 Gas 消耗。

**新增表** `wallet_ledger` (可选，资金流水):
*   记录每次余额变动的流水，用于对账。

### 2.2 API 层逻辑 (`POST /orders`)
1.  **参数接收**: 解析用户请求与 EIP-712 签名。
2.  **同步校验**:
    *   参数合法性。
    *   市场状态 (Active)。
    *   **余额预检**: 调用 `ChainService` 确认用户余额充足 (快速失败)。
3.  **持久化**: 插入 `orders` 表，状态 `PENDING`。
4.  **生产任务**:
    *   构建 `RelayerTask` (含 `order_id`, `to`, `data` 等)。
    *   调用 `state.tx_sender.send(task).await`。
5.  **快速响应**: 返回 `202 Accepted` + `order_id`。

### 2.3 Worker 层逻辑升级 (`src/onchain/tx_worker.rs`)
Phase 2 仅实现了发送逻辑，Phase 3 需注入 `PgPool` 实现状态闭环：

1.  **任务获取**: `rx.recv()` 获取 `RelayerTask`。
2.  **发送交易**:
    *   调用 `NonceManager` 获取 Nonce。
    *   签名并广播交易。
3.  **状态更新 (SUBMITTED)**:
    *   更新 `orders` 表：`tx_hash = hash`, `status = 'SUBMITTED'`, `relayer_address = ...`。
4.  **确认追踪 (Confirmation Loop)**:
    *   Worker 内部或独立线程轮询 `get_transaction_receipt(hash)`。
    *   **成功**: 更新 `status = 'CONFIRMED'`, 记录 `gas_used`。
    *   **失败/Revert**: 更新 `status = 'FAILED'`, 记录 `error_msg`。

---

## 3. 详细实施步骤 (Step-by-Step)

### Step 1: 数据库迁移 (DB)
*   创建 `migrations/xxxx_add_async_order_cols.sql`。
*   执行 `sqlx migrate run`。

### Step 2: 注入 DB 依赖 (State Integration)
*   修改 `src/onchain/tx_worker.rs`:
    *   `run_worker` 函数签名增加 `db_pool: PgPool`。
    *   `process_task` 函数签名增加 `db_pool: &PgPool`。
*   修改 `src/state.rs`:
    *   在 `tokio::spawn` 调用 `run_worker` 时传入 `pool.clone()`。

### Step 3: 实现 Worker 状态回写 (Worker Logic)
*   在 `process_task` 中：
    *   发送交易成功后，立即执行 SQL `UPDATE orders SET status='SUBMITTED', tx_hash=$1 ...`。
    *   实现简单的 `wait_for_confirmation` 逻辑 (或由独立 Poller 处理，MVP 建议在 Worker 内异步 `spawn` 等待，避免阻塞消费)。

### Step 4: 重构 API Handler (API Logic)
*   修改 `src/routes/orders.rs`:
    *   移除 `chain_service.send_transaction` 的同步等待。
    *   改为 `state.tx_sender.send(task)`。
    *   确保 `orders` 表插入与 Channel 推送的原子性 (先 DB 后 Channel)。

### Step 5: 客户端适配 (API Contract)
*   更新 Swagger/OpenAPI 文档。
*   告知前端：下单接口不再返回结果，需轮询 `GET /orders/{id}`。

---

## 4. 优化与风险评估 (Optimization & Risks)

### 4.1 性能优化
*   **Channel 容量**: 目前设置为 1000。需监控 `len()`，若积压严重需报警。
*   **并发控制**: `run_worker` 目前是单线程消费。若 TPS 瓶颈，可增加 `run_worker` 实例数 (需确保 NonceManager 线程安全，Phase 2 已实现)。

### 4.2 异常处理与容错
*   **内存丢失风险**: `mpsc` 通道是内存级的。若服务重启，通道内任务丢失。
    *   **对策**: 服务启动时，扫描 DB 中 `status='PENDING'` 且 `created_at < now - 1min` 的订单，重新构建 Task 推入通道 (Recovery 机制)。
*   **Nonce 冲突**:
    *   **对策**: Phase 2 的 `InMemoryNonceManager` 已具备 `sync_from_chain` 重试机制。

### 4.3 安全合规
*   **防重放**: 确保 `order_id` 唯一索引。
*   **资金风控**: 在 `process_task` 发送前再次检查 `gas_price`，若过高则暂缓或拒绝。

---

## 5. 交付标准
1.  **代码**: 通过 `cargo test`，涵盖 Worker 状态更新逻辑。
2.  **功能**: 使用 Postman 连续发送 10 笔订单，全部快速返回 202，且最终在 DB 中状态流转为 CONFIRMED。
3.  **文档**: 更新 API 文档和部署文档。
