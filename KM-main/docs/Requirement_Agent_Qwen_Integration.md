# 需求文档：Qwen (通义千问) Agent 开发集成指南

## 1. 概述
本文档是对 [Agent 基础对话 (Phase 1)](./Requirement_Agent_Phase1_Basic_Chat.md) 和 [意图识别与下单 (Phase 2)](./Requirement_Agent_Phase2_Intent_And_Order.md) 的深化补充，明确规定了 AI 核心将采用 **Qwen (通义千问)** 模型，并针对其特性优化技术实现路径。

## 2. 模型选型与接入

### 2.1 模型选择
*   **首选**: `qwen-plus`
    *   *理由*: 综合能力最强，在意图识别、Function Calling 和长文本理解上表现优异，且价格适中。
*   **备选**: `qwen-turbo`
    *   *理由*: 速度极快，价格极低，适合处理简单的闲聊或高频的查询请求。

### 2.2 接入方式
采用 **兼容 OpenAI SDK** 的方式接入阿里云 DashScope 服务，这样可以最小化代码变动，并复用现有的生态工具（如 Vercel AI SDK）。

*   **依赖库**:
    *   `openai` (Node.js SDK)
    *   **配置**:
        ```typescript
        import OpenAI from 'openai';

        const client = new OpenAI({
          apiKey: process.env.DASHSCOPE_API_KEY,
          baseURL: "https://dashscope.aliyuncs.com/compatible-mode/v1" 
        });
        ```

### 2.3 环境变量配置
在 `.env` 文件中添加：
```env
# 阿里云 DashScope 控制台获取
DASHSCOPE_API_KEY=sk-xxxxxxxxxxxxxxxxxxxxxxxx
# 模型名称
NEXT_PUBLIC_AGENT_MODEL=qwen-plus
```

## 3. 核心功能深化

### 3.1 基础对话 (Prompt Engineering for Qwen)
Qwen 对中文指令遵循性极好，System Prompt 建议使用清晰的中文描述。

**System Prompt 模板:**
```text
你是一个专业的体育博彩助手 KMarket AI。
你的任务是帮助用户查询比赛信息、分析赔率，并协助用户进行下注。

# 核心原则
1. **专业性**: 使用准确的体育术语。
2. **简洁性**: 回答言简意赅，不要啰嗦。
3. **安全性**: 不提供具体的投资建议，只客观分析数据。
4. **格式**: 涉及金额时，明确货币单位 (USDC/ZETA)。

# 当前时间
{current_time}
```

### 3.2 意图识别升级：Function Calling (Tools)
相较于 Phase 2 中让 LLM 输出 JSON 字符串，使用 Qwen 的 **Tools (Function Calling)** 功能更稳定、更准确。

**Tool 定义 (OpenAI 格式):**
```typescript
const tools = [
  {
    type: "function",
    function: {
      name: "propose_bet",
      description: "当用户想要下注时调用此函数，生成下注提议卡片。",
      parameters: {
        type: "object",
        properties: {
          team_name: {
            type: "string",
            description: "用户想下注的队伍名称，如 'Lakers', '湖人'"
          },
          amount: {
            type: "number",
            description: "下注金额"
          },
          position: {
            type: "string",
            enum: ["HOME", "AWAY", "DRAW"],
            description: "下注方向：主队赢(HOME)、客队赢(AWAY)或平局(DRAW)"
          },
          reasoning: {
            type: "string",
            description: "简短的推荐理由，例如'湖人近期状态极佳...'"
          }
        },
        required: ["team_name", "amount", "position"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "search_market",
      description: "当用户查询比赛但未明确下注时调用，如'有没有勇士的比赛'。",
      parameters: {
        type: "object",
        properties: {
          keyword: { type: "string", description: "搜索关键词" }
        },
        required: ["keyword"]
      }
    }
  }
];
```

### 3.3 交互流程 (Chat Loop)

1.  **用户**: "买50块湖人赢"
2.  **API**: 发送请求给 Qwen，携带 `tools` 定义。
3.  **Qwen**: 识别意图，返回 `tool_calls` -> `name: "propose_bet", arguments: "{...}"`。
4.  **后端处理**:
    *   解析 arguments。
    *   在数据库/缓存中查找 "Lakers" 对应的真实 `marketId`。
    *   *如果找到*: 返回特殊的 `client_action` JSON 给前端。
    *   *如果未找到*: 再次调用 Qwen，告知 "未找到该比赛"，让 Qwen 生成自然语言回复。
5.  **前端**: 渲染 `BetProposalCard`。

## 4. 上下文与 Token 管理

### 4.1 长上下文优势
Qwen-plus 支持 32k-128k context。我们可以更大胆地将**近期热门比赛列表**直接注入到 System Prompt 中，而不需要频繁使用 RAG 检索。

**Context 注入策略:**
*   **每轮对话前**: 获取 Top 20 热门比赛（按交易量排序）。
*   **Prompt 拼接**:
    ```text
    # 热门比赛列表 (参考用)
    1. [ID: 101] Lakers vs Celtics (Home: 1.5, Away: 2.8)
    2. [ID: 102] Real Madrid vs Barcelona
    ...
    (仅列出前20场)
    ```
*   这样 Qwen 可以直接回答 "现在赔率是多少" 这种问题，无需额外查询。

## 5. 开发任务清单 (Qwen 特有)

| 任务 ID | 任务名称 | 描述 | 预估工时 |
| :--- | :--- | :--- | :--- |
| Q-1 | **DashScope 接入** | 配置 `openai` SDK 连接阿里云 Endpoint，测试连通性。 | 2h |
| Q-2 | **Prompt 中文调优** | 针对 Qwen 优化 System Prompt 的中文表达，测试指令遵循度。 | 4h |
| Q-3 | **Function Calling 实现** | 定义 `propose_bet` 工具，并在 API 路由中处理 tool_calls 响应。 | 8h |
| Q-4 | **比赛数据注入** | 实现从 `useMarkets` 或后端获取 Top 20 比赛并格式化为 Prompt 文本的逻辑。 | 4h |

## 6. 测试案例
1.  **模糊指令**: "我看好詹姆斯" -> Qwen 应能关联到 Lakers 比赛 (需依赖 Context 中的球员-队伍知识或 Qwen 自带知识库)。
2.  **多轮修正**:
    *   User: "买湖人"
    *   Agent: "买多少？"
    *   User: "100"
    *   Agent: (生成下注卡片: Lakers, 100)
3.  **拒绝服务**: "帮我写个作业" -> Qwen 应礼貌拒绝 (System Prompt 约束)。

