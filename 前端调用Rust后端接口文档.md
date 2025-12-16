# 前端调用 Rust 后端接口文档

## 接口基础信息

- **基础URL**: `NEXT_PUBLIC_API_BASE_URL` (默认: `http://localhost:8080/api/v1`)
- **请求方式**: RESTful API
- **认证方式**: JWT Token (Cookie: `jwt`, 自动通过 SIWE 签名登录)
- **超时设置**: 默认 10000ms，链上操作 30000ms

---

## 一、市场管理模块

### 1.1 获取市场列表

| 项目 | 内容 |
|------|------|
| **功能** | 获取预测市场列表（兼容接口） |
| **路径** | `GET /compat/markets` |
| **查询参数** | `page`: 页码（可选，默认1）<br>`limit`: 每页数量（可选，默认20，最大100） |
| **调用位置** | `hooks/useMarkets.ts` |
| **返回数据** | `{ data: Market[] }` |

#### 查询参数详情

| 参数名 | 类型 | 必填 | 默认值 | 说明 |
|--------|------|------|--------|------|
| page | number | 否 | 1 | 页码，从1开始 |
| limit | number | 否 | 20 | 每页数量，最大100 |

#### 返回数据结构

```typescript
{
  data: Array<{
    id: number;              // 内部ID
    market_id: number;       // 市场ID
    title: string;           // 标题
    description?: string;    // 描述
    option_a: string;        // 选项A
    option_b: string;        // 选项B
    start_time: string;      // 开始时间（ISO 8601）
    end_time: string;        // 结束时间（ISO 8601）
    status: string;          // 状态：pending/active/settled/cancelled
    odds_home_bps?: number;  // 主队赔率（基点，10000=1.0）
    odds_away_bps?: number;  // 客队赔率（基点）
    total_bets?: number;     // 总下注数
    total_volume?: string;   // 总交易量
  }>
}
```

### 1.2 获取市场原始数据

| 项目 | 内容 |
|------|------|
| **功能** | 通过 market_id 获取市场原始数据 |
| **路径** | `GET /markets/raw/by-market-id` |
| **查询参数** | `market_id`: 市场ID<br>`latest`: 是否最新<br>`limit`: 限制数量 |
| **调用位置** | `hooks/useSportsBetting.ts` (loadFixtureById) |
| **返回数据** | `{ data: RawMarket[] }` 包含赔率、比分、状态等 |

### 1.3 更新市场状态

| 项目 | 内容 |
|------|------|
| **功能** | 更新市场状态（公开接口） |
| **路径** | `PUT /markets/{internal_id}` |
| **请求体** | `{ expected_version: number, status: string, end_time?: string }` |
| **调用位置** | Python服务内部调用 |
| **返回数据** | `{ ok: boolean }` |

---

## 二、体育数据模块

### 2.1 获取NBA球队列表

| 项目 | 内容 |
|------|------|
| **功能** | 获取所有NBA球队信息 |
| **路径** | `GET /sports/nba/teams` |
| **调用位置** | `hooks/useSportsBetting.ts` (初始化) |
| **返回数据** | `{ data: { teams: Team[] } }` 包含 team_id, fullName, abbreviation 等 |

### 2.2 获取球队详情

| 项目 | 内容 |
|------|------|
| **功能** | 获取指定球队的详细信息 |
| **路径** | `GET /sports/teams/{teamId}` |
| **调用位置** | `lib/api/sports.ts` (fetchTeamDetails) |
| **返回数据** | `{ success: boolean, data: TeamDetails }` |

### 2.3 获取实时比赛视图

| 项目 | 内容 |
|------|------|
| **功能** | 获取比赛实时状态（含赔率、比分） |
| **路径** | `GET /sports/live/view` |
| **查询参数** | `fixture_id`: 比赛ID |
| **调用位置** | `hooks/useSportsBetting.ts` (loadFixtureById) |
| **返回数据** | 单个对象，包含 market_id, live_odds, home_score, away_score 等 |

### 2.4 获取历史赔率

| 项目 | 内容 |
|------|------|
| **功能** | 获取比赛历史赔率序列 |
| **路径** | `GET /sports/history/odds` |
| **查询参数** | `fixture_id`: 比赛ID<br>`limit`: 限制数量<br>`bucket`: 时间桶 |
| **调用位置** | `hooks/useSportsBetting.ts` |
| **返回数据** | `{ series: OddsPoint[] }` 包含时间戳、主客队赔率 |

### 2.5 获取比赛事件历史

| 项目 | 内容 |
|------|------|
| **功能** | 获取比赛事件记录（进球、换人等） |
| **路径** | `GET /sports/history/events` |
| **查询参数** | `match_id`: 比赛ID |
| **调用位置** | `hooks/useSportsBetting.ts` |
| **返回数据** | `{ ok: boolean, events: Event[] }` |

### 2.6 实时数据流（SSE）

| 项目 | 内容 |
|------|------|
| **功能** | 订阅比赛实时数据流 |
| **路径** | `GET /sports/live/stream` |
| **查询参数** | `market_id`: 比赛ID |
| **协议** | Server-Sent Events (SSE) |
| **调用位置** | `hooks/useSportsBetting.ts`, `hooks/useLiveSSE.ts` |
| **推送数据** | `{ kind: 'odds'/'scores'/'event', home, away, ts, type }` |

---

## 三、用户奖励模块

### 3.1 获取奖励配置

| 项目 | 内容 |
|------|------|
| **功能** | 获取签到奖励配置 |
| **路径** | `GET /rewards/config` |
| **调用位置** | `lib/api/rewards.ts` |
| **返回数据** | `{ dailyAmount: number, paused: boolean, network: string }` |

### 3.2 获取签到状态

| 项目 | 内容 |
|------|------|
| **功能** | 获取用户当前签到状态 |
| **路径** | `GET /rewards/status` |
| **调用位置** | `lib/api/rewards.ts`, `hooks/useCheckin.ts` |
| **返回数据** | `{ checkedToday: boolean, streak: number, multiplier: number }` |

### 3.3 执行签到

| 项目 | 内容 |
|------|------|
| **功能** | 用户签到领取奖励 |
| **路径** | `POST /rewards/checkin` |
| **请求头** | `x-no-401-auto: true` (禁用自动重登录) |
| **调用位置** | `lib/api/rewards.ts`, `hooks/useCheckin.ts` |
| **返回数据** | `{ success: boolean }` |

### 3.4 获取领取状态

| 项目 | 内容 |
|------|------|
| **功能** | 查询奖励领取状态 |
| **路径** | `GET /rewards/claim/status` |
| **调用位置** | `hooks/useCheckin.ts` (轮询) |
| **返回数据** | `{ claim: { status: 'pending'/'succeeded'/'failed' } }` |

### 3.5 获取签到日历

| 项目 | 内容 |
|------|------|
| **功能** | 获取用户签到日历记录 |
| **路径** | `GET /rewards/calendar` |
| **调用位置** | `lib/api/rewards.ts` |
| **返回数据** | 签到日历数据 |

---

## 四、钱包模块

### 4.1 获取KMARK余额

| 项目 | 内容 |
|------|------|
| **功能** | 获取用户KMARK代币余额 |
| **路径** | `GET /wallets/{address}/kmark_balance` |
| **调用位置** | `lib/api/wallet.ts` (链上查询失败时回退) |
| **返回数据** | `{ ok: boolean, data: { amount: number, raw: string } }` |

### 4.2 获取钱包余额

| 项目 | 内容 |
|------|------|
| **功能** | 获取用户钱包余额 |
| **路径** | `GET /user/balance` |
| **查询参数** | `address`: 钱包地址 |
| **调用位置** | `lib/api/wallet.ts` |
| **返回数据** | `{ balance: string }` |

---

## 五、管理端模块

### 5.1 认证相关

#### 5.1.1 管理员登录

| 项目 | 内容 |
|------|------|
| **功能** | 管理员登录获取JWT |
| **路径** | `POST /admin/auth/login` |
| **请求体** | `{ username: string, password: string }` |
| **调用位置** | `lib/api/admin.ts` |
| **返回数据** | `{ token: string }` |

### 5.2 链上合约操作

#### 5.2.1 创建链上市场

| 项目 | 内容 |
|------|------|
| **功能** | 使用后端私钥在链上创建市场 |
| **路径** | `POST /admin/onchain/markets/create` |
| **请求体** | `{ title, description, option_a, option_b, start_time, end_time }` |
| **超时** | 30000ms |
| **调用位置** | `lib/api/admin.ts` |
| **返回数据** | `{ txHash, marketId, blockNumber, gasUsed }` |

#### 5.2.2 创建NBA市场并上链绑定

| 项目 | 内容 |
|------|------|
| **功能** | 三步合一：创建本地市场 + 创建链上市场 + 绑定 |
| **路径** | `POST /admin/onchain/markets/create-market` |
| **请求体** | `{ home_name, away_name, duration_secs, home_team_id, away_team_id, title }` |
| **超时** | 60000ms |
| **调用位置** | `lib/api/admin.ts` |
| **返回数据** | `{ localId, marketId, txHash, blockNumber, contractAddress }` |

#### 5.2.3 更新链上市场状态

| 项目 | 内容 |
|------|------|
| **功能** | 更新链上市场状态（暂停/恢复） |
| **路径** | `PUT /admin/onchain/markets/{marketId}/status` |
| **请求体** | `{ status: number }` |
| **调用位置** | `lib/api/admin.ts` |
| **返回数据** | `{ txHash, blockNumber, gasUsed }` |

#### 5.2.4 结算链上市场

| 项目 | 内容 |
|------|------|
| **功能** | 结算链上市场并分配奖励 |
| **路径** | `POST /admin/onchain/markets/{marketId}/settle` |
| **请求体** | `{ result: 1/2/3, contract_address }` |
| **调用位置** | `lib/api/admin.ts` |
| **返回数据** | `{ success: boolean, tx_hash, block_number, gas_used }` |

#### 5.2.5 取消链上市场

| 项目 | 内容 |
|------|------|
| **功能** | 取消链上市场并退款 |
| **路径** | `POST /admin/onchain/markets/{marketId}/cancel` |
| **请求体** | `{ contract_address }` |
| **调用位置** | `lib/api/admin.ts` |
| **返回数据** | `{ txHash, blockNumber, gasUsed }` |

#### 5.2.6 提取平台费用

| 项目 | 内容 |
|------|------|
| **功能** | 从链上市场提取平台费用 |
| **路径** | `POST /admin/onchain/markets/{marketId}/withdraw-fee` |
| **请求体** | `{ contract_address }` |
| **调用位置** | `lib/api/admin.ts` |
| **返回数据** | `{ txHash, blockNumber, gasUsed, amount }` |

### 5.3 市场管理（数据库）

#### 5.3.1 获取市场列表

| 项目 | 内容 |
|------|------|
| **功能** | 分页获取市场列表 |
| **路径** | `GET /admin/markets` |
| **查询参数** | 分页、过滤、排序参数 |
| **调用位置** | `lib/api/admin.ts` |
| **返回数据** | `{ data: Market[], total, page, limit }` |

#### 5.3.2 创建市场（仅数据库）

| 项目 | 内容 |
|------|------|
| **功能** | 创建市场数据库记录，不上链 |
| **路径** | `POST /admin/markets` |
| **请求体** | `Partial<Market>` |
| **调用位置** | `lib/api/admin.ts` |
| **返回数据** | `Market` |

#### 5.3.3 手动创建NBA市场

| 项目 | 内容 |
|------|------|
| **功能** | 管理员手动创建NBA市场（含扩展字段） |
| **路径** | `POST /admin/markets/create-nba` |
| **请求体** | `{ market_id, title, home_name, away_name, home_team_id, away_team_id, start_time, onchain, ... }` |
| **调用位置** | `lib/api/admin.ts` |
| **返回数据** | `{ internal_id, market_id, onchain? }` |

#### 5.3.4 更新市场

| 项目 | 内容 |
|------|------|
| **功能** | 更新市场数据库记录 |
| **路径** | `PUT /admin/markets/{marketId}` |
| **请求体** | `Partial<Market>` |
| **调用位置** | `lib/api/admin.ts` |
| **返回数据** | `Market` |

#### 5.3.5 停用市场

| 项目 | 内容 |
|------|------|
| **功能** | 停用市场 |
| **路径** | `POST /admin/markets/{marketId}/deactivate` |
| **调用位置** | `lib/api/admin.ts` |
| **返回数据** | `{ success: boolean }` |

#### 5.3.6 结算市场（数据库）

| 项目 | 内容 |
|------|------|
| **功能** | 结算市场数据库记录 |
| **路径** | `POST /admin/markets/{marketId}/settle` |
| **请求体** | `{ winning_option: number, resolved_at?: string }` |
| **调用位置** | `lib/api/admin.ts` |
| **返回数据** | `{ success: boolean }` |

#### 5.3.7 结算市场和订单

| 项目 | 内容 |
|------|------|
| **功能** | 同时结算市场和所有订单 |
| **路径** | `POST /admin/markets/{marketId}/settle-and-orders` |
| **请求体** | `{ winning_option?: number, resolved_at?: string }` |
| **调用位置** | `lib/api/admin.ts` |
| **返回数据** | `{ success: boolean, settled_orders: number }` |

#### 5.3.8 绑定链上市场

| 项目 | 内容 |
|------|------|
| **功能** | 将数据库市场与链上市场ID关联 |
| **路径** | `POST /admin/markets/{marketId}/bind_onchain` |
| **请求体** | `{ onchain_market_id: number, contract_address: string }` |
| **调用位置** | `lib/api/admin.ts`, Python服务 |
| **返回数据** | `{ success: boolean }` |

#### 5.3.9 获取绑定建议

| 项目 | 内容 |
|------|------|
| **功能** | 获取未绑定市场的绑定建议 |
| **路径** | `GET /admin/markets/binding-suggestions` |
| **调用位置** | `lib/api/admin.ts` |
| **返回数据** | `Array<BindingSuggestion>` |

#### 5.3.10 重试链上结算

| 项目 | 内容 |
|------|------|
| **功能** | 重试失败的链上结算 |
| **路径** | `POST /admin/markets/{marketId}/onchain-settle-retry` |
| **请求体** | `{ contract_address: string }` |
| **调用位置** | `lib/api/admin.ts` |
| **返回数据** | `{ success: boolean }` |

### 5.4 订单管理

#### 5.4.1 获取订单列表

| 项目 | 内容 |
|------|------|
| **功能** | 分页获取订单列表 |
| **路径** | `GET /admin/orders` |
| **查询参数** | 分页、过滤参数 |
| **调用位置** | `lib/api/admin.ts` |
| **返回数据** | `{ data: Order[], total, page, limit }` |

#### 5.4.2 获取订单详情

| 项目 | 内容 |
|------|------|
| **功能** | 获取单个订单详情 |
| **路径** | `GET /admin/orders/{orderId}` |
| **调用位置** | `lib/api/admin.ts` |
| **返回数据** | `Order` |

#### 5.4.3 取消订单

| 项目 | 内容 |
|------|------|
| **功能** | 取消订单 |
| **路径** | `POST /admin/orders/{orderId}/cancel` |
| **调用位置** | `lib/api/admin.ts` |
| **返回数据** | `{ success: boolean }` |

#### 5.4.4 结算订单

| 项目 | 内容 |
|------|------|
| **功能** | 结算单个订单 |
| **路径** | `POST /admin/orders/{orderId}/settle` |
| **请求体** | 结算数据 |
| **调用位置** | `lib/api/admin.ts` |
| **返回数据** | `{ success: boolean }` |

### 5.5 用户管理

#### 5.5.1 获取用户列表

| 项目 | 内容 |
|------|------|
| **功能** | 分页获取用户列表 |
| **路径** | `GET /admin/users` |
| **查询参数** | 分页、过滤参数 |
| **调用位置** | `lib/api/admin.ts` |
| **返回数据** | `{ data: User[], total, page, limit }` |

#### 5.5.2 获取用户详情

| 项目 | 内容 |
|------|------|
| **功能** | 获取单个用户详情 |
| **路径** | `GET /admin/users/{userId}` |
| **调用位置** | `lib/api/admin.ts` |
| **返回数据** | `User` |

#### 5.5.3 更新用户状态

| 项目 | 内容 |
|------|------|
| **功能** | 更新用户状态 |
| **路径** | `PUT /admin/users/{userId}/status` |
| **请求体** | `{ status: string }` |
| **调用位置** | `lib/api/admin.ts` |
| **返回数据** | `{ success: boolean }` |

#### 5.5.4 设置黑名单

| 项目 | 内容 |
|------|------|
| **功能** | 添加/移除用户黑名单 |
| **路径** | `POST /admin/users/{userId}/blacklist` |
| **请求体** | `{ blacklisted: boolean, reason?: string }` |
| **调用位置** | `lib/api/admin.ts` |
| **返回数据** | `{ success: boolean }` |

#### 5.5.5 设置白名单

| 项目 | 内容 |
|------|------|
| **功能** | 添加/移除用户白名单 |
| **路径** | `POST /admin/users/{userId}/whitelist` |
| **请求体** | `{ whitelisted: boolean }` |
| **调用位置** | `lib/api/admin.ts` |
| **返回数据** | `{ success: boolean }` |

#### 5.5.6 获取用户统计

| 项目 | 内容 |
|------|------|
| **功能** | 获取用户统计数据 |
| **路径** | `GET /admin/users/{userId}/stats` |
| **调用位置** | `lib/api/admin.ts` |
| **返回数据** | 用户统计数据 |

### 5.6 审计日志

#### 5.6.1 获取审计日志

| 项目 | 内容 |
|------|------|
| **功能** | 分页获取审计日志 |
| **路径** | `GET /admin/audit` |
| **查询参数** | 分页参数 |
| **调用位置** | `lib/api/admin.ts` |
| **返回数据** | `{ data: AuditLog[], total, page, limit }` |

### 5.7 轮播图管理

#### 5.7.1 获取轮播图列表

| 项目 | 内容 |
|------|------|
| **功能** | 获取所有轮播图 |
| **路径** | `GET /admin/carousel` |
| **调用位置** | `lib/api/admin.ts` |
| **返回数据** | `CarouselItem[]` |

#### 5.7.2 创建轮播图

| 项目 | 内容 |
|------|------|
| **功能** | 创建新轮播图 |
| **路径** | `POST /admin/carousel` |
| **请求体** | 轮播图数据 |
| **调用位置** | `lib/api/admin.ts` |
| **返回数据** | `{ success: boolean, id: number }` |

#### 5.7.3 更新轮播图

| 项目 | 内容 |
|------|------|
| **功能** | 更新轮播图 |
| **路径** | `PUT /admin/carousel/{itemId}` |
| **请求体** | 轮播图数据 |
| **调用位置** | `lib/api/admin.ts` |
| **返回数据** | `{ success: boolean }` |

#### 5.7.4 删除轮播图

| 项目 | 内容 |
|------|------|
| **功能** | 删除轮播图 |
| **路径** | `DELETE /admin/carousel/{itemId}` |
| **调用位置** | `lib/api/admin.ts` |
| **返回数据** | `{ success: boolean }` |

---

## 六、支付模块（X-402协议）

### 6.1 创建支付意图

| 项目 | 内容 |
|------|------|
| **功能** | 创建支付意图（402自动处理） |
| **路径** | `POST /payments/x402/intents` |
| **请求体** | `{ amount: number, currency: string, network: string }` |
| **调用位置** | `lib/apiClient.ts` (自动触发) |
| **返回数据** | `{ intent_id: string }` |

### 6.2 查询支付状态

| 项目 | 内容 |
|------|------|
| **功能** | 查询支付意图状态 |
| **路径** | `GET /payments/x402/status` |
| **查询参数** | `intent_id`: 支付意图ID |
| **调用位置** | `lib/apiClient.ts` (轮询) |
| **返回数据** | `{ status: 'pending'/'succeeded'/'failed' }` |

---

## 七、WebSocket接口

### 7.1 Agent聊天WebSocket

| 项目 | 内容 |
|------|------|
| **功能** | 实时AI聊天流式响应 |
| **路径** | `ws://localhost:8080/api/v1/agent/chat/ws` |
| **协议** | WebSocket |
| **调用位置** | `hooks/useWebSocketChat.ts` |
| **发送消息** | `{ content: string, history: Message[] }` |
| **接收消息** | `{ type: 'chunk'/'done'/'error', content: string }` |

---

## 八、认证模块（SIWE）

### 8.1 SIWE登录流程

| 项目 | 内容 |
|------|------|
| **功能** | 使用以太坊签名登录 |
| **实现位置** | `lib/siwe.ts` |
| **流程** | 1. 获取nonce<br>2. 签名消息<br>3. 验证签名<br>4. 设置JWT Cookie |
| **自动触发** | 401响应时自动重登录 |

---

## 特殊功能说明

### 1. 自动重登录（401处理）
- 当接口返回401时，`apiClient.ts`会自动调用SIWE重新登录
- 重登录成功后自动重试原请求
- 通过`x-no-401-auto`请求头可禁用此功能

### 2. 支付流程（402处理）
- 当接口返回402时，自动创建支付意图
- 轮询支付状态直到成功或超时
- 支付成功后携带`X-PAYMENT`头重试原请求

### 3. 请求去重
- GET请求默认启用去重，避免重复请求
- 通过`dedupKey`自定义去重键

### 4. 超时控制
- 默认超时10秒
- 链上操作超时30秒
- 可通过`timeoutMs`参数自定义

---

## 环境变量配置

```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:8080/api/v1
NEXT_PUBLIC_API_DEBUG=false
NEXT_PUBLIC_API_TIMEOUT_MS=10000
NEXT_PUBLIC_API_PREFER_RELATIVE=true
NEXT_PUBLIC_X402_POLL_MS=120000
NEXT_PUBLIC_X402_POLL_INTERVAL_MS=5000
```

---

**文档版本**: 1.0  
**更新时间**: 2025-12-15  
**维护者**: KMarket开发团队
