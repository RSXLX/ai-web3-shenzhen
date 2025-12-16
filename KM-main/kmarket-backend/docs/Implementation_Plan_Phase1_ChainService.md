# Phase 1 实现方案：ChainService 与双重校对基础层 (Revised)

**文档状态**: 已评审优化  
**版本**: v1.1  
**对应阶段**: Phase 1 (Foundation Layer)  
**目标**: 构建高可靠的链上数据交互层，消除单点故障，实现资金安全的双重验证机制，并满足金融级审计要求。

---

## 1. 核心目标与验收标准

### 1.1 核心目标
1.  **多节点容灾 (High Availability)**: 建立智能 RPC 连接池，支持自动健康检测与故障转移，确保 99.9% 的链上服务可用性。
2.  **双重验证 (Dual Verification)**: 实现“RPC 多节点共识 + 区块链浏览器”的多维余额交叉验证，确保资金数据绝对权威，零信任单一数据源。
3.  **可观测性 (Observability)**: 提供完整的链上交互监控指标（延迟、错误率、节点健康度），支持熔断与告警。

### 1.2 验收标准
*   **可用性**: 单一 RPC 节点宕机，系统在 <100ms 内自动切换，业务无感知。
*   **准确性**: 资金核对误差率为 0。任何数据不一致均触发“安全阻断”。
*   **性能**: 双重校对接口 P99 延迟 < 800ms (取决于外部网络，内部处理 < 10ms)。
*   **覆盖率**: 单元测试覆盖率 > 90%，包含模拟的网络超时、数据不一致、API 限流等场景。

---

## 2. 技术架构设计

### 2.1 模块结构
```rust
src/onchain/
├── mod.rs
├── chain_service.rs      // 服务入口 (Facade Pattern)
├── provider_pool.rs      // RPC 连接池 (Load Balancer & Circuit Breaker)
├── explorer_client.rs    // Etherscan/BscScan 客户端 (Rate Limiter)
├── monitor.rs            // 监控指标收集 (Metrics)
└── types.rs              // 统一错误类型与配置定义
```

### 2.2 关键组件详细设计

#### A. ProviderPool (智能连接池)
*   **设计模式**: 策略模式 (Strategy Pattern) 支持多种路由策略。
*   **核心功能**:
    *   **动态路由**: 支持 `Priority` (主备) 和 `RoundRobin` (轮询) 策略。
    *   **健康检查**: 后台任务每 15s 发送 `eth_blockNumber`，连续 3 次超时标记为 Unhealthy。
    *   **自动恢复**: 故障节点在 N 次心跳成功后自动恢复为 Healthy。
*   **配置结构**:
    ```rust
    pub struct PoolConfig {
        pub nodes: Vec<NodeConfig>, // url, weight, priority
        pub strategy: RoutingStrategy,
        pub health_check_interval: Duration,
        pub timeout: Duration,
    }
    ```

#### B. ExplorerClient (浏览器适配器)
*   **设计挑战**: 处理 API 限流 (429 Too Many Requests) 和数据滞后。
*   **增强功能**:
    *   **Token Bucket**: 本地实现令牌桶算法限流，严格遵守 Etherscan 5 req/s 限制。
    *   **指数退避**: 遇 429 错误时执行 `Exponential Backoff` 重试。
    *   **多 Key 轮询**: (可选) 支持配置多个 API Key 轮替使用以提升配额。

#### C. ChainService (验证编排层)
*   **验证逻辑 (Verification Logic)**:
    1.  **RPC 获取**: 从 ProviderPool 获取余额 `Bal_RPC` 和当前块高 `H_RPC`。
    2.  **Explorer 获取**: 从 ExplorerClient 获取余额 `Bal_EXP` 和索引块高 `H_EXP` (若支持)。
    3.  **数据清洗**: 归一化数据格式 (U256)。
    4.  **决策引擎**:
        *   若 `Bal_RPC == Bal_EXP`: **PASS**。
        *   若 `Bal_RPC != Bal_EXP`:
            *   检查 `abs(H_RPC - H_EXP)`: 若差异过大 (>5 blocks)，视为 Explorer 滞后，触发 **降级策略**。
            *   **降级策略**: 立即向 ProviderPool 请求 **另一个** 不同的 RPC 节点进行二次确认。若两个不同 RPC 节点一致，则 **PASS (RPC Consensus)** 并报警。
            *   否则: **REJECT** 并触发 `CriticalAlert`。

---

## 3. 接口与数据规范

### 3.1 统一错误定义 (`types.rs`)
```rust
#[derive(thiserror::Error, Debug)]
pub enum ChainError {
    #[error("All RPC nodes are unhealthy")]
    NoHealthyNodes,
    
    #[error("Provider error: {0}")]
    ProviderError(String),
    
    #[error("Explorer API error: {0}")]
    ExplorerError(String),
    
    #[error("Security Risk: Balance mismatch (RPC: {rpc}, Exp: {exp})")]
    BalanceMismatch { rpc: String, exp: String },
    
    #[error("Verification Timeout")]
    Timeout,
}
```

### 3.2 核心 Trait 定义
为了便于测试 (Mocking)，必须定义 Trait：

```rust
#[async_trait]
pub trait BalanceProvider: Send + Sync {
    async fn get_balance(&self, addr: Address) -> Result<U256, ChainError>;
    async fn get_block_number(&self) -> Result<u64, ChainError>;
}
```

---

## 4. 实施计划与资源分配

### 4.1 开发排期 (预计 3-4 天)

| 阶段 | 任务项 | 预估工时 | 交付物 |
| :--- | :--- | :--- | :--- |
| **Day 1** | **基础组件**<br>- 定义 `types.rs`<br>- 实现 `ProviderPool` (基础轮询 + 错误重试) | 8h | 单元测试通过的连接池 |
| **Day 2** | **Explorer & 监控**<br>- 实现 `ExplorerClient` (含限流)<br>- 集成 `metrics` 指标 | 8h | 可用的 Explorer 客户端 |
| **Day 3** | **核心服务**<br>- 实现 `ChainService` 双重验证逻辑<br>- 实现降级策略 (RPC Consensus) | 8h | 完整的验证服务 |
| **Day 4** | **集成与测试**<br>- 集成至 `AppState`<br>- 编写 Mock 测试用例<br>- 编写集成测试 | 8h | 最终 PR |

### 4.2 资源需求
*   **RPC 节点**: 至少准备 3 个端点 (1个付费如 Alchemy/Infura + 2个公共节点)。
*   **Explorer Key**: 申请 Etherscan/BscScan API Key。
*   **开发环境**: 确保本地能访问外网 RPC。

---

## 5. 安全与合规性要求

### 5.1 敏感信息管理
*   **严禁硬编码**: RPC URL 和 API Key 必须从环境变量 (`.env` 或 K8s Secrets) 读取。
*   **日志脱敏**: 在记录日志时，必须对 API Key 进行掩码处理 (e.g., `******`).
*   **最小权限**: ChainService 仅需 `read-only` 权限，配置 RPC URL 时应使用仅包含读取权限的 Key (如可能)。

### 5.2 异常处理规范
*   **Fail-Safe**: 当发生任何未预期错误（解析失败、网络中断）时，必须默认 **拒绝** 资金操作。
*   **告警**: `BalanceMismatch` 必须触发 P0 级告警 (Sentry/Slack)，通知运维介入排查。

---

## 6. 风险评估与应对

| 风险点 | 影响等级 | 应对策略 |
| :--- | :--- | :--- |
| **Explorer API 宕机** | 中 | 自动降级为 "RPC 多节点共识" 模式 (查询 2 个不同 RPC 节点比对)。 |
| **RPC 节点集体延迟** | 高 | 设置严格的超时 (Timeout)，超时后拒绝交易，提示用户网络拥堵。 |
| **API 配额耗尽** | 中 | 实现本地限流器；配置多 Key 轮换；在响应头检测剩余配额。 |
| **公链分叉 (Reorg)** | 高 | 验证余额时要求 `finalized` 或 `safe` 标签 (如果链支持)，或等待足够确认数。 |

---

## 7. 后续实施建议
1.  **Phase 1.5**: 引入 **Circuit Breaker (熔断器)**，当某个 Provider 错误率超过阈值时暂时剔除，避免拖慢整体响应。
2.  **Phase 1.5**: 增加 **Cache Layer** (Redis)，对极短时间内的重复查询进行缓存 (如 2秒内)，减轻 RPC 压力。
