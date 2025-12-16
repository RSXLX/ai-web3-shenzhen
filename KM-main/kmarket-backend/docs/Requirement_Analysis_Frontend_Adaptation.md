# 需求分析：前端适配 (Phase 3 Async Order Adaptation)

## 1. 背景与目标
在 Phase 3 改造中，后端下单业务逻辑已重构为异步模式。为了支持高并发吞吐，后端接收订单后不再同步等待链上确认，而是将任务推送到异步队列 (`tx_sender`) 并立即返回。

**目标**：设计并实施前端适配方案，使现有前端 (`SportsBettingClient.tsx`) 能够兼容异步下单流程，并向用户提供准确的 "提交中" -> "确认成功/失败" 状态反馈。

## 2. 现状分析 (Current Architecture)

### 2.1 后端现状 (`kmarket-backend`)
*   **API 变更**: `POST /api/v1/orders` (及兼容接口 `POST /api/v1/compat/positions`) 将改为异步处理。
*   **响应变化**: 接口将立即返回订单信息，但 `onchain_status` 为 `PENDING` (或 `SUBMITTED`)，而非最终的 `CONFIRMED`。
*   **关键文件**: `src/routes/compat.rs`, `src/routes/orders.rs`.

### 2.2 前端现状 (`fronted`)
*   **核心组件**: `components/sports/SportsBettingClient.tsx`
*   **交互逻辑**: 用户在 `ConfirmBetModal` 点击确认 -> 调用 `onConfirm` -> 执行 `apiClient.post('/api/v1/compat/positions')` -> 等待 Promise 返回 -> 显示成功/失败弹窗。
*   **问题**: 现有逻辑假设 HTTP 返回即代表最终结果。若后端改为异步，前端会立即收到 "成功" 响应（但实际上还在处理中），若后续链上失败，用户无法感知。

## 3. 适配方案：短轮询 (Short Polling) MVP

鉴于现有架构（REST API + 无私有 WebSocket 推送），**短轮询** 是成本最低且最稳健的 MVP 方案。

### 3.1 核心策略
1.  **下单**: 前端调用下单接口，收到 `202 Accepted` (或 `200 OK` + `PENDING` 状态)。
2.  **轮询**: 前端根据返回的 `order_id`，每隔 2 秒调用查询接口。
3.  **终态判断**:
    *   `onchain_status == 'CONFIRMED'`: 视为成功，展示 Success Modal。
    *   `onchain_status == 'FAILED'`: 视为失败，展示 Error Toast。
    *   `timeout (30s)`: 视为超时，提示用户稍后查看历史。

### 3.2 交互时序图

```mermaid
sequenceDiagram
    participant User
    participant Frontend (SportsBettingClient)
    participant Backend (Compat API)
    participant Worker (Async)
    participant Blockchain

    User->>Frontend: 点击 "Confirm"
    Frontend->>Frontend: setIsBetting(true)
    Frontend->>Backend: POST /api/v1/compat/positions
    Backend->>Backend: DB Insert (PENDING)
    Backend->>Worker: Push Task (tx_sender)
    Backend-->>Frontend: 200 OK { order_id: 101, status: "PENDING" }
    
    rect rgb(245, 245, 245)
        Note right of Frontend: 进入轮询阶段
        loop Every 2s (Max 30s)
            Frontend->>Backend: GET /api/v1/orders/101
            Backend-->>Frontend: { onchain_status: "SUBMITTED" }
        end
    end

    Worker->>Blockchain: Send Transaction
    Blockchain-->>Worker: Receipt (Success)
    Worker->>Backend: Update DB (CONFIRMED)

    Frontend->>Backend: GET /api/v1/orders/101
    Backend-->>Frontend: { onchain_status: "CONFIRMED" }
    Frontend->>Frontend: setIsBetting(false)
    Frontend->>Frontend: setShowSuccessModal(true)
```

## 4. 实施细节

### 4.1 后端改造需求
1.  **修改 `src/routes/compat.rs`**:
    *   在 `create_frontend_position` 中，将订单推送到 `AppState.tx_sender` 队列。
    *   确保返回的 JSON 中包含 `order_id` 和初始状态。
2.  **新增/确认查询接口**:
    *   确保 `GET /api/v1/orders/{order_id}` 可用，且返回包含 `onchain_status` 字段。
    *   或者在 `compat.rs` 中增加 `GET /api/v1/compat/positions/{id}`。

### 4.2 前端代码改造 (`SportsBettingClient.tsx`)

**伪代码逻辑 (`onConfirm` handler):**

```typescript
onConfirm={async () => {
  setIsBetting(true);
  try {
    // ... existing payment method checks ...

    // 1. Submit Order
    const res = await apiClient.post('/api/v1/compat/positions', payload);
    if (!res.ok) throw new Error(res.error);
    
    const orderId = res.data.order.order_id; // Get generated ID
    const initialStatus = res.data.order.onchain_status;

    // 2. If already confirmed (sync path) or x402, handle immediately
    if (initialStatus === 'CONFIRMED' || paymentMethod === 'x402') {
       handleSuccess(res.data);
       return;
    }

    // 3. Start Polling
    const pollInterval = 2000;
    const maxAttempts = 15; // 30s
    let attempts = 0;

    while (attempts < maxAttempts) {
       await new Promise(r => setTimeout(r, pollInterval));
       
       // Use new endpoint or filter by ID
       const statusRes = await apiClient.get(`/api/v1/orders/${orderId}`); 
       const status = statusRes.data.onchain_status;

       if (status === 'CONFIRMED') {
          handleSuccess(statusRes.data);
          return;
       } else if (status === 'FAILED') {
          throw new Error(statusRes.data.error_msg || "Transaction failed on-chain");
       }
       
       attempts++;
    }
    
    throw new Error("Order processing timed out. Please check 'My Bets' history.");

  } catch (e) {
    // ... error handling ...
  } finally {
    setIsBetting(false);
  }
}}
```

## 5. 异常处理与边缘情况
1.  **轮询超时**: 必须有最大尝试次数（如 15 次），避免死循环消耗资源。超时后应引导用户去"我的订单"查看，而不是报错"失败"。
2.  **网络中断**: `apiClient` 应处理网络抖动，若轮询请求失败，不应立即中断流程，而是忽略该次错误继续下一次轮询。
3.  **用户离开页面**: 若用户在轮询期间关闭页面，轮询自然停止。后端 Worker 仍会完成上链，用户再次回来时在历史记录中可见。

## 6. 验证计划
*   **单元测试**: 模拟 `apiClient` 返回不同状态序列 (PENDING -> SUBMITTED -> CONFIRMED)，验证轮询逻辑能否正确终止。
*   **集成测试**: 连接真实后端，观察 Network 面板中的轮询请求序列。
