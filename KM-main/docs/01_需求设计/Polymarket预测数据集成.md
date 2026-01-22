---
status: 草稿
version: 1.0
last_updated: 2026-01-20
reviewer: User
---

# Polymarket 预测数据集成需求设计

## 1. 背景与目标
目前 KMarket 下注详情页（OddsAnalysisPanel）中的 Polymarket 数据为前端 Mock 数据。为了提供更真实的参考信息，需要接入 Polymarket 真实数据。
目标是利用 `nba-service` 已有的 `PolymarketClient` 能力，暴露 API 供前端调用，并在前端展示真实的预测概率/赔率。

## 2. 用户场景
- **场景1**：用户进入 KMarket 的 NBA 比赛详情页，在"赔率分析"面板中可以看到 Polymarket 上对应比赛的预测胜率。
- **场景2**：用户可以看到 Polymarket 提供的不同结果（如胜平负或胜负）的概率和折算赔率。
- **场景3**：数据带有 "Beta" 标记，提示用户仅供参考。

## 3. 功能需求
### 3.1 后端 (nba-service)
- **API 接口**：新增 `/api/polymarket/events` 接口。
- **参数支持**：支持通过 `query` (球队名) 搜索 Polymarket 事件。
- **数据处理**：调用 `PolymarketClient` 获取数据，并格式化为前端所需结构（包含 Title, Question, Outcomes, Probabilities）。

### 3.2 前端 (Web)
- **API 接入**：修改 `api/polymarket.ts`，从 `nba-service` 获取数据。
- **匹配逻辑**：在前端或后端实现简单的球队名称匹配，确保展示的 Polymarket 事件与当前比赛相关。
- **UI 优化**：
    - 确保 "Polymarket Prediction Beta" 区域正常显示。
    - 修复多语言文案缺失问题 (`common.prediction`)。

## 4. 假设与约束
- **假设1**：`nba-service` 服务可被前端直接访问（或通过网关转发）。
- **假设2**：Polymarket 的搜索 API (`gamma-api`) 足够稳定，无需复杂的本地缓存即可满足 Beta 阶段需求。
- **约束**：Polymarket 事件名称可能与 KMarket 不完全一致，需要模糊匹配。

## 5. 验收标准
1.  启动 `nba-service` 后，访问 `/api/polymarket/events?q=Lakers` 能返回 JSON 数据。
2.  前端详情页能显示非 Mock 的 Polymarket 数据。
3.  无报错，界面显示正常。
