# ZetaChain 接入与大模型 Agent 集成技术方案

本文档详细阐述了 KMarket 项目接入 ZetaChain 以及集成大模型 Agent（Chat-to-Order）的技术实现步骤和评估。

## 第一部分：ZetaChain 接入方案

### 1.1 接入评估
*   **难度等级**：⭐⭐ (低)
*   **技术背景**：ZetaChain 兼容 EVM，因此可以直接复用项目现有的 `wagmi` + `viem` 架构。无需重写合约逻辑，只需进行配置和部署。

### 1.2 详细实施步骤

#### 步骤 1: 配置链信息
在前端项目 `fronted/lib/web3.ts` 或单独的链配置文件中，添加 ZetaChain 的定义。

```typescript
// fronted/lib/chains.ts (建议新建或在 web3.ts 中添加)
import { defineChain } from 'viem';

export const zetaChain = defineChain({
  id: 7000,
  name: 'ZetaChain',
  network: 'zetachain',
  nativeCurrency: {
    decimals: 18,
    name: 'Zeta',
    symbol: 'ZETA',
  },
  rpcUrls: {
    default: {
      http: ['https://zetachain-evm.blockpi.network/v1/rpc/public'],
    },
    public: {
      http: ['https://zetachain-evm.blockpi.network/v1/rpc/public'],
    },
  },
  blockExplorers: {
    default: { name: 'ZetaScan', url: 'https://explorer.zetachain.com' },
  },
});

export const zetaChainTestnet = defineChain({
  id: 7001,
  name: 'ZetaChain Athens 3',
  network: 'zetachain-athens',
  nativeCurrency: {
    decimals: 18,
    name: 'Zeta',
    symbol: 'ZETA',
  },
  rpcUrls: {
    default: {
      http: ['https://zetachain-athens-evm.blockpi.network/v1/rpc/public'],
    },
  },
  blockExplorers: {
    default: { name: 'ZetaScan', url: 'https://athens.explorer.zetachain.com' },
  },
  testnet: true,
});
```

#### 步骤 2: 更新 Web3 Provider
在 `fronted/components/providers/AntWeb3Provider.tsx` 中注册新链。

```typescript
// 引入定义的链
import { zetaChain, zetaChainTestnet } from '@/lib/chains'; // 假设路径

// 更新 chains 数组
const chainsAssets = [
  // ... 原有链
  MainnetAsset,
  SepoliaAsset,
  // 添加 ZetaChain 资产图标配置（可选，AntDesign Web3 需要）
  {
    ...zetaChain,
    icon: 'https://github.com/zetachain.png', // 替换为有效图标
  },
];

// 在 wagmi 配置中包含该链
<WagmiWeb3ConfigProvider
  chains={[mainnet, sepolia, bsc, zetaChain]} // 确保这里包含了 zetaChain
  // ...
/>
```

#### 步骤 3: 环境变量配置
在 `.env` 文件中添加 ZetaChain 相关的合约地址。

```env
# ZetaChain Configuration
NEXT_PUBLIC_ZETA_RPC_URL=https://zetachain-evm.blockpi.network/v1/rpc/public
NEXT_PUBLIC_ZETA_MARKET_ADDR=0x... # 部署后的预测市场合约地址
NEXT_PUBLIC_ZETA_TOKEN_ADDR=0x...  # 部署后的代币合约地址
```

#### 步骤 4: 合约部署
使用 Hardhat 或 Foundry 将 Solidity 合约部署到 ZetaChain。由于兼容 EVM，部署脚本几乎无需修改，只需在 `hardhat.config.ts` 中添加网络配置即可。

---

## 第二部分：大模型 Agent (Chat-to-Order) 集成方案

### 2.1 接入评估
*   **难度等级**：⭐⭐⭐⭐ (中高)
*   **核心挑战**：
    1.  **意图识别准确性**：将自然语言（"买一百块湖人赢"）转化为结构化订单。
    2.  **实时数据上下文**：LLM 需要知道当前有哪些活跃的比赛和赔率。
    3.  **安全性**：Agent 只能**提议**交易，不能直接**执行**（需用户签名）。

### 2.2 架构设计

```mermaid
graph TD
    User[用户] -->|输入: "下注湖人100U"| ChatUI[前端聊天组件]
    ChatUI -->|API请求| AgentAPI[Next.js API Route (/api/agent)]
    AgentAPI -->|获取活跃市场数据| MarketDB[市场数据库/缓存]
    AgentAPI -->|构建Prompt + 市场上下文| LLM[大模型服务 (OpenAI/Anthropic)]
    LLM -->|返回JSON指令| AgentAPI
    AgentAPI -->|返回结构化数据| ChatUI
    ChatUI -->|解析JSON并调用合约| Wallet[MetaMask/UnifiedWallet]
    Wallet -->|签名确认| Blockchain[区块链]
```

### 2.3 详细实施步骤

#### 步骤 1: 后端 Agent API 开发 (`/api/agent/route.ts`)

我们需要创建一个能够接收用户文本，结合当前市场数据，并返回结构化操作指令的 API。

**Prompt 策略 (System Prompt):**
```text
You are KMarket AI, a sports betting assistant.
Your goal is to help users place bets by mapping their intent to available markets.

Context (Active Markets):
{active_markets_json_dump}

Rules:
1. Identify the team name (fuzzy match allowed).
2. Identify the bet amount.
3. Identify the position (Win/Loss/Draw).
4. Return JSON ONLY. Format:
{
  "intent": "BET",
  "marketId": "0x123...",
  "teamName": "Lakers",
  "selectionId": 1, // 0=Home, 1=Away, etc.
  "amount": 100,
  "confidence": 0.95,
  "reasoning": "User mentioned 'Lakers', matched with market ID 0x123..."
}
5. If unclear, ask for clarification.
```

**代码逻辑示例:**

```typescript
// fronted/app/api/agent/route.ts

export async function POST(req: Request) {
  const { message, history } = await req.json();

  // 1. 获取当前活跃市场 (简化版，实际应从数据库或缓存获取)
  const activeMarkets = await getActiveMarketsInternal(); 
  // activeMarkets 包含: team names, IDs, current odds

  // 2. 调用 LLM
  const response = await openai.chat.completions.create({
    model: "gpt-4-turbo",
    messages: [
      { role: "system", content: buildSystemPrompt(activeMarkets) },
      ...history,
      { role: "user", content: message }
    ],
    response_format: { type: "json_object" }
  });

  // 3. 解析结果
  const action = JSON.parse(response.choices[0].message.content);
  return NextResponse.json(action);
}
```

#### 步骤 2: 前端聊天组件 (`ChatWidget.tsx`)

创建一个悬浮或嵌入式的聊天窗口。

*   **状态管理**：维护 `messages` 数组。
*   **动作处理**：当 API 返回 `intent: "BET"` 时，不直接显示文本，而是渲染一个 "确认下单卡片"。

```tsx
// 伪代码示例
const handleAgentResponse = (response) => {
  if (response.intent === 'BET') {
    // 弹出一个自定义的气泡，包含“去支付”按钮
    setMessages(prev => [...prev, {
      type: 'bot-proposal',
      content: `确认下注：${response.teamName}, 金额: ${response.amount}`,
      actionData: response // 包含 marketId, selection, amount
    }]);
  } else {
    // 普通文本回复
    setMessages(prev => [...prev, { type: 'bot-text', content: response.message }]);
  }
};

// 支付按钮点击事件
const onConfirmBet = async (actionData) => {
  // 调用现有的下注 Hook
  await placeBet({
    marketId: actionData.marketId,
    amount: actionData.amount,
    option: actionData.selectionId
  });
};
```

#### 步骤 3: 团队名称模糊匹配优化 (RAG 向量检索 - 进阶)

如果市场数量巨大（例如几百场比赛），直接把所有比赛塞进 Prompt 会导致 Context 超限或费用过高。

**优化方案**：
1.  **Embedding**：预先将所有队伍名称（中文、英文、简称）存入向量数据库（如 Pinecone 或简单的内存向量库）。
2.  **检索**：用户输入 "买皇马" -> 向量搜索找到最接近的 "Real Madrid" -> 只把这场比赛的信息放入 Prompt。

### 2.4 风险与注意事项

1.  **幻觉问题**：LLM 可能会编造一个不存在的赔率。
    *   *解决*：前端在执行下单前，必须根据 `marketId` 重新从链上或可靠 API 拉取最新赔率进行校验。
2.  **多义词**：例如 "买红队"，可能有多个红队。
    *   *解决*：Agent 应返回 `intent: "CLARIFY"`，列出可能的选项让用户点击。
3.  **交易滑点**：对话过程中的赔率变化。
    *   *解决*：在生成的交易卡片上显示“实时赔率”，并设置滑点容忍度。

## 总结

| 模块 | 预估工时 | 关键路径 |
| :--- | :--- | :--- |
| **ZetaChain 接入** | 4 小时 | 配置 RPC -> 部署合约 -> 前端联调 |
| **Agent 基础对话** | 8 小时 | API 搭建 -> 简单的 Prompt 调试 |
| **意图识别与下单** | 16 小时 | 结构化输出调优 -> 前端 Action 卡片开发 |
| **整体测试** | 8 小时 | 覆盖各种模糊指令和边界情况 |

**建议优先级**：先完成 ZetaChain 接入（低成本，立竿见影的生态扩展），再进行 Agent 开发（作为提升用户体验的高级功能）。
