# 需求分析：部署验证 (Phase 3 Deployment Verification)

## 1. 目标
验证 Phase 3 的异步下单架构在实际/模拟环境中的正确性、稳定性和数据一致性。确保从 API 接收请求到链上确认的整个链路畅通无阻。

## 2. 验证环境
*   **Backend**: 本地运行 (`cargo run`)。
*   **Database**: 本地 Postgres (`kmarket` DB)。
*   **Blockchain**: 本地 Anvil/Hardhat 节点 (RPC: `http://localhost:8545`) 或测试网。
*   **Simulation Tool**: `scripts/sim_start.ps1` (用于生成比赛数据) + `curl`/Postman (用于触发下单)。

## 3. 验证场景与步骤

### 场景 A: 正常下单流程 (Happy Path)

**预置条件**:
1.  启动本地链节点 (Anvil)。
2.  部署合约并更新 `.env` 中的 `CONTRACT_ADDRESS`。
3.  启动后端服务。
4.  确保 Relayer 钱包有 ETH (用于 Gas)。

**执行步骤**:
1.  **创建市场**: 使用 `sim_start.ps1` 创建一个活跃的比赛市场。
    ```powershell
    ./scripts/sim_start.ps1 -FixtureId "999001" -DurationSec 300
    ```
2.  **构造下单请求**:
    *   需要生成有效的 EIP-712 签名（可以使用 `cast` 工具或编写简单的 Rust/JS 脚本生成）。
    *   发送 `POST /api/v1/orders`。
    ```bash
    curl -X POST http://localhost:8080/api/v1/orders \
      -H "Content-Type: application/json" \
      -d '{
        "order_id": 1700000001,
        "user_id": 1,
        "market_id": 999001,
        "amount": 10.0,
        "odds": 2.0,
        "option": 0,
        "signature": "0x..." 
      }'
    ```
3.  **观察日志**:
    *   API 层: `Order accepted and queued`。
    *   Worker 层: `Tx Sent: 0x...` -> `Order 1700000001 confirmed: CONFIRMED`。
4.  **检查数据库**:
    ```sql
    SELECT id, status, onchain_status, tx_hash, gas_used FROM orders WHERE order_id = 1700000001;
    ```
    *   期待结果: `status='placed'`, `onchain_status='CONFIRMED'`, `tx_hash` 不为空, `gas_used` > 0。

### 场景 B: 余额不足 (Insufficient Funds)

**执行步骤**:
1.  修改请求 `amount` 为一个巨大的数值 (e.g., 1000000.0)。
2.  发送请求。
3.  **预期结果**: 接口直接返回 `400 Bad Request`，错误信息包含 `Insufficient funds`。
4.  **检查数据库**: 不应产生新订单记录。

### 场景 C: 链上失败/Revert (Onchain Failure)

**执行步骤**:
1.  构造一个会导致合约 Revert 的请求（例如：市场 ID 不存在，或已结束，如果合约有校验）。或者简单地，手动在模拟节点让该交易失败（较难控制）。
2.  更容易的方式：关闭本地节点（模拟网络中断）或修改代码注入错误 Nonce。
    *   *注：真正的 Revert 需要合约逻辑配合。如果只是网络不通，Worker 会重试或超时。*
3.  **验证超时逻辑**:
    *   在 Worker 发送交易后，暂停链节点出块（Anvil 支持 `evm_mine` 手动模式）。
    *   等待 Worker 超时（默认 120s）。
    *   **预期结果**: 数据库 `onchain_status` 变为 `FAILED`，`error_msg` 提示超时。

### 场景 D: 服务重启恢复 (Recovery)

**执行步骤**:
1.  在代码中暂时注释掉 `process_task` 的实际执行逻辑，让任务堆积在 Channel 中（或者在 Worker 收到任务前杀掉进程，这比较难捕捉）。
2.  更好的方法：手动向数据库插入一条 `PENDING` 状态的订单，且不触发 API。
    ```sql
    INSERT INTO orders (order_id, user_id, market_id, amount, odds, option, signature, status, onchain_status)
    VALUES (1700000002, 1, 999001, 10, 2.0, 0, '0xvalid_sig...', 'placed', 'PENDING');
    ```
3.  重启后端服务。
4.  **观察日志**: 应看到 `Recovered pending order 1700000002`。
5.  **验证结果**: Worker 随后应处理该订单，最终状态变为 `CONFIRMED`。

## 4. 验证清单 (Checklist)

| 检查项 | 预期 | 结果 |
| :--- | :--- | :--- |
| **API 响应** | 202 Accepted, 包含 order_id | [ ] |
| **DB 初始状态** | onchain_status = 'PENDING' | [ ] |
| **Worker 日志** | "Tx Sent: 0x..." | [ ] |
| **DB 中间状态** | onchain_status = 'SUBMITTED', tx_hash 有值 | [ ] |
| **Worker 确认** | "Order ... confirmed: CONFIRMED" | [ ] |
| **DB 最终状态** | onchain_status = 'CONFIRMED', gas_used 填充 | [ ] |
| **资金预检** | 余额不足时立即拒绝 (400) | [ ] |
| **重启恢复** | 启动时自动重发 PENDING 订单 | [ ] |

## 5. 故障排查指南

*   **问题**: 订单一直卡在 `PENDING`。
    *   *排查*: 检查 Worker 是否 panic？检查 Relayer 钱包是否有 ETH？检查 Channel 是否已满？
*   **问题**: 订单卡在 `SUBMITTED`。
    *   *排查*: 检查链节点是否在出块？交易是否因为 Gas 过低被卡在 Mempool？
*   **问题**: 链上成功但 DB 显示 `FAILED`。
    *   *排查*: 检查 `get_transaction_receipt` 逻辑，确认 RPC 节点是否返回了正确状态码。

