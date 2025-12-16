# 需求文档：Agent 基础对话功能 (Phase 1) - 架构优化版

**版本**: 1.1
**最后更新**: 2025-12-12
**状态**: 待开发

## 1. 概述
本阶段目标是建立用户与 KMarket AI 助手之间的基础通信链路。实现一个嵌入式聊天窗口，用户可以发送文本消息，系统通过接入 **Qwen (通义千问)** 模型返回自然语言回复。
此阶段重点在于跑通 **Next.js App Router + Vercel AI SDK + DashScope** 的全链路，确保流式响应 (Streaming) 的流畅性和基础 UI 交互体验。

## 2. 技术架构

### 2.1 架构概览
系统采用 BFF (Backend for Frontend) 模式，通过 Next.js API Route 转发请求，隐藏后端 API Key 并实施安全策略。

```mermaid
sequenceDiagram
    participant U as User
    participant C as Client (ChatWidget)
    participant S as Server (Next.js API)
    participant L as LLM (Qwen/DashScope)

    U->>C: 输入消息并发送
    C->>C: 乐观更新 UI (显示用户消息)
    C->>S: POST /api/agent/chat (messages)
    Note over S: 1. 鉴权 (Auth Check)<br/>2. 频控 (Rate Limit)<br/>3. 构建 Prompt
    S->>L: Chat Completion Request (Stream)
    L-->>S: Stream Chunks
    S-->>C: Stream Response
    C-->>C: 实时渲染 AI 回复
    Note over C: 自动滚动到底部
```

### 2.2 后端 API (`/api/agent/chat`)
*   **路径**: `fronted/app/api/agent/chat/route.ts`
*   **方法**: `POST`
*   **鉴权**: 建议校验 `next-auth` Session，确保仅登录用户可用（或对未登录用户实施更严格的频控）。
*   **核心依赖**:
    *   `ai`: Vercel AI SDK Core
    *   `openai`: 用于兼容 DashScope API
*   **输入规范 (Request Body)**:
    ```typescript
    interface ChatRequest {
      messages: Array<{
        role: 'system' | 'user' | 'assistant';
        content: string;
      }>;
      // 可选：当前页面上下文，方便 AI 理解用户正在看什么
      context?: {
        pageUrl: string;
        marketId?: string;
      };
    }
    ```
*   **处理逻辑**:
    1.  **环境检查**: 验证 `DASHSCOPE_API_KEY` 是否存在。
    2.  **上下文截断**: 仅保留最近 10-20 条对话记录，避免 Token 溢出。
    3.  **Prompt 构建**: 注入 System Prompt。
    4.  **流式响应**: 使用 `OpenAIStream` 和 `StreamingTextResponse` (或 `streamText`) 返回数据。

### 2.3 前端组件 (`ChatWidget`)
*   **位置**: `fronted/components/agent/ChatWidget.tsx`
*   **状态管理**: 使用 Vercel AI SDK 的 `useChat` hook。
    ```typescript
    import { useChat } from 'ai/react';
    
    const { messages, input, handleInputChange, handleSubmit, isLoading } = useChat({
      api: '/api/agent/chat',
      initialMessages: [], // 可选：加载历史记录
    });
    ```
*   **UI 规范**:
    *   **入口**: 页面右下角悬浮按钮 (FAB)，带 KMarket Logo。
    *   **Markdown 渲染**: 使用 `react-markdown` 渲染 AI 返回的格式化文本（如加粗、列表）。
    *   **交互**: 支持 `Enter` 发送，`Shift + Enter` 换行。

## 3. 详细需求

### 3.1 模型配置
*   **Provider**: Aliyun DashScope (兼容 OpenAI 协议)
*   **Model**: `qwen-plus` (平衡性能与成本，擅长意图识别)
*   **Temperature**: 0.7 (兼顾创造性与准确性)

### 3.2 角色设定 (System Prompt)
```text
你是一个专业的体育博彩助手 KMarket AI。
你的任务是帮助用户查询比赛信息、分析赔率，并协助用户进行下注。

# 核心原则
1. **专业性**: 使用准确的体育术语。
2. **简洁性**: 回答言简意赅，不要啰嗦。
3. **安全性**: 不提供具体的投资建议，只客观分析数据。
4. **格式**: 涉及金额时，明确货币单位 (USDC/ZETA)。
5. **当前时间**: {current_time}
```

### 3.3 安全与风控 (新增)
*   **Rate Limiting**:
    *   策略: 每个 IP/用户 每分钟最多 10 次请求。
    *   实现: 暂时使用内存计数或简单的 Token Bucket 算法，后续可迁移至 Redis/Upstash。
*   **API Key 保护**:
    *   严禁将 `DASHSCOPE_API_KEY` 暴露在 `NEXT_PUBLIC_` 环境变量中。

### 3.4 异常处理
*   **网络中断**: 前端需捕获 `onError` 事件，提示“网络连接不稳定，请重试”。
*   **内容审查**: 若 Qwen 返回安全拦截信息 (finish_reason='content_filter')，需友好提示用户“换个话题聊聊吧”。

## 4. 开发任务分解

1.  **依赖安装**:
    *   `npm install ai openai react-markdown`
2.  **环境变量**:
    *   配置 `.env`: `DASHSCOPE_API_KEY`, `NEXT_PUBLIC_AGENT_MODEL=qwen-plus`
3.  **后端开发**:
    *   实现 `route.ts`，集成 OpenAI SDK 适配 DashScope。
    *   添加基础的 System Prompt 注入逻辑。
4.  **前端开发**:
    *   封装 `ChatWidget` 组件。
    *   集成 `useChat` hook。
    *   实现 UI 样式与 Markdown 渲染。
5.  **验证**:
    *   测试流式输出是否正常。
    *   测试中文对话的流畅度。

## 5. 验收标准
1.  **功能**: 用户发送“你好”，能收到 Qwen 的流式回复，且速度 < 2秒 (TTFT)。
2.  **工程**: 代码无 Lint 错误，不包含硬编码的 API Key。
3.  **兼容性**: 移动端和桌面端布局正常，不遮挡关键操作区。
