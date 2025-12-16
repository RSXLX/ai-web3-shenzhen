# 架构评审报告：Agent 基础对话功能 (Phase 1)

**日期**: 2025-12-12
**评审对象**: `docs/Requirement_Agent_Phase1_Basic_Chat.md`
**评审人**: KMarket AI 架构助手

## 1. 架构一致性评审

### 1.1 系统架构契合度
- **前端架构**: 文档提议使用 Next.js API Routes (`app/api/agent/chat/route.ts`) 作为 BFF 层，符合当前项目的 App Router 架构。
- **依赖管理**: 项目当前 `package.json` 中缺少 `ai` (Vercel AI SDK) 和 `openai` SDK，需在开发任务中明确添加。
- **身份认证**: 项目已集成 `next-auth`，但原文档未提及对 Chat API 的访问控制。建议结合 `next-auth` Session 进行鉴权，防止未登录用户消耗 API 额度。

### 1.2 接口与模块兼容性
- **LLM 模型**: 原文档提及 "OpenAI 或 Anthropic"，但根据 `Requirement_Agent_Qwen_Integration.md`，项目已确定使用 Qwen (通义千问)。需统一技术选型，避免开发时的歧义。
- **数据流**: 采用流式响应 (Streaming) 是正确的选择，能显著降低用户感知的延迟。

### 1.3 性能与扩展性
- **状态管理**: 原文档建议手动管理前端 State (`append` message)，这容易导致状态同步问题。建议使用 Vercel AI SDK 的 `useChat` hook，它内置了状态管理、流式处理和 UI 更新逻辑。
- **上下文限制**: 文档未定义发送给 LLM 的历史消息长度限制。若无限制，随着对话进行，Token 消耗将呈指数级增长且可能超出模型窗口。建议限制为最近 10-20 轮对话。

### 1.4 风险识别
- **安全风险**: 缺乏速率限制 (Rate Limiting)。恶意用户或脚本可能短时间内耗尽 API Quota。
- **成本风险**: 无 Token 消耗监控。
- **网络风险**: 依赖外部 API (DashScope)，需考虑超时重试和降级策略。

## 2. 优化建议与改进计划

### 2.1 技术规范升级
- **SDK 选型**: 明确使用 Vercel AI SDK (`ai`) + `openai` (兼容 DashScope)。
- **模型指定**: 明确使用 `qwen-plus`。
- **Prompt 优化**: 统一使用中文 System Prompt，适配中文用户群体和 Qwen 模型特性。

### 2.2 架构增强
- **引入 Rate Limiting**: 建议在 API Route 中增加简单的 IP 或 User ID 频控（如使用 Upstash 或内存缓存）。
- **鉴权集成**: 确保 API 仅对通过 `next-auth` 验证的用户开放（可选，视产品策略而定，建议 Phase 1 至少做基础防护）。

### 2.3 文档完善
- 补充 Mermaid 时序图，清晰展示 User -> Client -> Next.js API -> LLM 的数据流。
- 明确输入输出的 TypeScript 接口定义。

---

*注：本报告建议已整合至更新后的需求文档中。*
