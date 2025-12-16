# 需求文档：意图识别与下单 (Phase 2)

## 1. 概述
本阶段目标是赋予 Agent “行动”的能力。系统需要能够理解用户的自然语言下注意图（如“买100块湖人赢”），将其转化为结构化的交易参数，并在前端呈现一个可视化的“交易确认卡片”，用户点击后可直接唤起钱包签名。

## 2. 核心逻辑

### 2.1 意图识别 (RAG & Context Injection)
为了让 LLM 知道当前有哪些比赛，我们需要在 Prompt 中注入**实时市场数据**。

*   **数据源**: `fronted/hooks/useMarkets.ts` 或后端 API。
*   **Context 策略**:
    *   **Full List (初期方案)**: 如果活跃比赛少于 20 场，直接将简化后的列表（ID, TeamA, TeamB）放入 System Prompt。
    *   **Search-First (进阶方案)**: 如果比赛较多，先让 LLM 输出搜索关键词（如 "Lakers"），系统在本地过滤出相关比赛，再进行二次 Prompt。
*   **Prompt 增强**:
    ```text
    Available Markets:
    [ID: 101] Lakers vs Celtics
    [ID: 102] Warriors vs Kings
    ...
    
    Instruction:
    If user wants to bet, output JSON with market_id, team, amount.
    ```

### 2.2 结构化输出 (Structured Output)
强制 LLM 返回 JSON 格式，以便前端解析。

*   **JSON Schema**:
    ```typescript
    interface AgentAction {
      type: 'PROPOSAL' | 'MESSAGE';
      payload?: {
        marketId: string;
        marketTitle: string; // 用于UI显示
        selectedTeam: 'HOME' | 'AWAY' | 'DRAW';
        selectedTeamName: string;
        amount: number;
        currency: 'USDC' | 'SOL' | 'ZETA';
        reasoning: string; // AI的分析，如“已为您找到湖人队的比赛...”
      };
      message?: string; // 普通文本回复
    }
    ```

### 2.3 前端 Action 卡片 (`BetProposalCard`)
当 API 返回 `type: 'PROPOSAL'` 时，聊天窗口不显示普通文本，而是渲染此组件。

*   **UI 元素**:
    *   **比赛标题**: "Lakers vs Celtics"
    *   **选择**: 高亮显示 "Lakers" (HOME)
    *   **金额输入框**: 默认填入识别到的金额（如 100），允许用户手动修改。
    *   **实时赔率**: 需调用 `useSportsBetting` 或相关 Hook 获取当前赔率并显示。
    *   **操作按钮**:
        *   "确认下单" (Primary): 点击触发 `placeBet`。
        *   "取消" (Ghost): 点击移除卡片或显示“已取消”。

## 3. 详细流程

1.  **用户输入**: "帮我下注 50 U 买勇士队赢。"
2.  **API 处理**:
    *   获取当前 Active Markets 列表。
    *   组装 Prompt: `User says: "...". Markets: [...]`.
    *   LLM 分析: 匹配到 "Warriors" 对应 Market ID `102` (Home Team).
    *   LLM 输出 JSON: 
        ```json
        {
          "type": "PROPOSAL",
          "payload": {
            "marketId": "102",
            "marketTitle": "Warriors vs Kings",
            "selectedTeam": "HOME",
            "selectedTeamName": "Warriors",
            "amount": 50,
            "currency": "USDC"
          }
        }
        ```
3.  **前端处理**:
    *   解析 JSON。
    *   在消息列表中插入 `<BetProposalCard data={payload} />`。
4.  **用户确认**:
    *   用户查看卡片，确认无误。
    *   点击 "Place Bet"。
    *   前端调用 `useSportsBetting().placeBet(...)`。
    *   MetaMask 弹出签名请求。
5.  **后续状态**:
    *   签名成功 -> 卡片状态变为 "Success" (绿色打勾)。
    *   签名失败 -> 卡片状态变为 "Failed" (红色感叹号)。

## 4. 异常边界
*   **模糊匹配失败**: 用户说“买红队”，但有多个红队。
    *   *处理*: LLM 应返回 `type: 'MESSAGE'`，内容为“找到了多场相关比赛，请问是指...？”
*   **金额未指定**: 用户只说“买湖人”。
    *   *处理*: 返回 Proposal，但金额默认为 0 或 10，提示用户输入。
*   **余额不足**: 点击下单时，前端需校验 Wallet Balance。

## 5. 开发任务分解
1.  **后端逻辑**:
    *   在 `api/agent/chat` 中集成 `getAvailableMarkets` 逻辑。
    *   调试 Prompt 以确保 JSON 格式稳定。
2.  **前端组件**:
    *   开发 `BetProposalCard.tsx`。
    *   在 `ChatWidget` 中支持多种消息类型渲染 (Text vs Component)。
3.  **交易联调**:
    *   将 Card 的“下单”按钮与 `useSportsBetting` Hook 绑定。

## 6. 验收标准
*   输入 "Bet 100 on [Team]" 能准确弹出对应比赛的卡片。
*   卡片上的金额、队伍与输入一致。
*   点击卡片按钮能成功唤起钱包并完成上链交易。
