# Agent 逻辑后端迁移实施报告

**日期**: 2025-12-12
**执行人**: KMarket AI 助手

## 1. 概述
本报告记录了将 Agent 对话逻辑从前端 Next.js API Route 迁移至 Rust 后端的实施细节。此次变更旨在统一后端架构，提升系统稳定性，并落实风控与安全策略。

## 2. 架构变更

### 2.1 变更前 (Before)
- **架构模式**: BFF (Backend for Frontend)
- **路径**: User -> Frontend (ChatWidget) -> Next.js API (`/api/agent/chat`) -> Backend (Proxy) -> LLM Provider
- **问题**: 逻辑分散，Next.js 层主要充当代理，增加了维护成本，且流式响应在多层转发中容易受阻。

### 2.2 变更后 (After)
- **架构模式**: Direct Backend Service
- **路径**: User -> Frontend (ChatWidget) -> Nginx/Next.js Rewrite -> Rust Backend (`/api/v1/agent/chat`) -> LLM Provider
- **优势**:
    - **统一治理**: 风控、鉴权、日志统一在 Rust 后端处理。
    - **性能优化**: 减少了一层 HTTP 转发，流式响应更直接。
    - **代码收敛**: 核心业务逻辑集中。

## 3. 实施细节

### 3.1 后端实现 (`kmarket-backend`)
- **位置**: `src/routes/agent/chat.rs`
- **功能**:
    - **消息处理**: 接收用户消息，构建 System Prompt。
    - **模型调用**: 调用 Aliyun DashScope (Qwen-Plus) 接口，开启 SSE 流式输出。
    - **流式响应**: 将 DashScope SSE 转换为 Vercel AI SDK 兼容的数据流格式 (`0:"delta"\n`)。
    - **风控 (Rate Limiting)**:
        - 策略: 基于 IP 的滑动窗口限流。
        - 限制: 单 IP 每分钟 10 次请求。
        - 实现: 使用 `AppState` 中的 `rate_limiter` (In-Memory Mutex)。
    - **内容安全**:
        - 监听 `finish_reason="content_filter"`，当触发风控时返回友好提示。

### 3.2 前端调整 (`fronted`)
- **组件更新**: `components/agent/ChatWidget.tsx`
    - API 端点变更为 `/api/v1/agent/chat`。
    - 利用 Next.js `rewrites` 规则将请求转发至后端。
- **代码移除**: 删除 `app/api/agent/chat/route.ts`，彻底移除前端 BFF 层逻辑。

### 3.3 测试验证
- **单元/集成测试**: 新增 `tests/agent_rate_limit.rs`。
    - 验证限流逻辑：模拟连续发送 12 次请求，确认第 11 次起返回 429 Too Many Requests。

## 4. 后续规划
- **持久化限流**: 将内存限流迁移至 Redis，支持分布式部署。
- **鉴权升级**: 集成 JWT/Session 校验，关联用户 ID 进行更精细的频控。
- **多模型支持**: 扩展后端架构以支持 OpenAI、Claude 等其他模型。
