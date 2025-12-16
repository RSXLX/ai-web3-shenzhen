# 前端调用 Rust 后端接口文档（完整版）

## 接口基础信息

- **基础URL**: `NEXT_PUBLIC_API_BASE_URL` (默认: `http://localhost:8080/api/v1`)
- **请求方式**: RESTful API
- **认证方式**: JWT Token (Cookie: `jwt`, 自动通过 SIWE 签名登录)
- **超时设置**: 默认 10000ms，链上操作 30000ms
- **数据格式**: JSON

---

## 一、市场管理模块

### 1.1 获取市场列表

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 获取预测市场列表（兼容接口） |
| **路径** | `GET /compat/markets` |
| **调用位置** | `hooks/useMarkets.ts` |

**查询参数**

| 参数名 | 类型 | 必填 | 默认值 | 说明 |
|--------|------|------|--------|------|
| page | number | 否 | 1 | 页码，从1开始 |
| limit | number | 否 | 20 | 每页数量，最大100 |

**返回数据**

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

---

### 1.2 获取市场原始数据

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 通过 market_id 获取市场原始数据 |
| **路径** | `GET /markets/raw/by-market-id` |
| **调用位置** | `hooks/useSportsBetting.ts` (loadFixtureById) |

**查询参数**

| 参数名 | 类型 | 必填 | 默认值 | 说明 |
|--------|------|------|--------|------|
| market_id | number | 是 | - | 市场ID |
| latest | boolean | 否 | true | 是否只返回最新记录 |
| limit | number | 否 | 50 | 返回记录数量（1-200） |

**返回数据**

```typescript
{
  data: Array<{
    id: number;                    // 内部ID
    market_id: number;             // 市场ID
    title: string;                 // 标题
    description?: string;          // 描述
    option_a: string;              // 选项A
    option_b: string;              // 选项B
    start_time: string;            // 开始时间
    end_time: string;              // 结束时间
    status: string;                // 状态
    home_name?: string;            // 主队名称
    away_name?: string;            // 客队名称
    home_code?: number;            // 主队代码
    away_code?: number;            // 客队代码
    home_score?: number;           // 主队得分
    away_score?: number;           // 客队得分
    odds_home_bps?: number;        // 主队初始赔率（基点）
    odds_away_bps?: number;        // 客队初始赔率（基点）
    live_odds_home_bps?: number;   // 主队实时赔率（基点）
    live_odds_away_bps?: number;   // 客队实时赔率（基点）
    live_odds?: {                  // 实时赔率（十进制）
      home: number;
      away: number;
    };
    pre_odds?: {                   // 初始赔率（十进制）
      home: number;
      away: number;
    };
    period?: number;               // 当前节次
    clock_seconds?: number;        // 剩余时间（秒）
    sim_started_at?: string;       // 模拟开始时间
    sim_ends_at?: string;          // 模拟结束时间
    home_team_id?: number;         // 主队NBA ID
    away_team_id?: number;         // 客队NBA ID
    version: number;               // 版本号（乐观锁）
    updated_at: string;            // 更新时间
    created_at: string;            // 创建时间
  }>
}
```

---

### 1.3 更新市场状态

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 更新市场状态（公开接口） |
| **路径** | `PUT /markets/{internal_id}` |
| **调用位置** | Python服务内部调用 |

**路径参数**

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| internal_id | number | 是 | 市场内部ID |

**请求体**

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| expected_version | number | 是 | 预期版本号（乐观锁） |
| status | string | 是 | 新状态：pending/active/settled/cancelled |
| end_time | string | 否 | 结束时间（ISO 8601） |
| game_status_text | string | 否 | 比赛状态文本 |
| period | number | 否 | 当前节次 |
| clock_seconds | number | 否 | 剩余时间（秒） |
| home_tricode | string | 否 | 主队三字码 |
| away_tricode | string | 否 | 客队三字码 |
| is_neutral | boolean | 否 | 是否中立场地 |
| leaders | object | 否 | 球队领袖数据 |
| periods | object | 否 | 各节比分数据 |

**返回数据**

```typescript
{
  ok: boolean;
  data?: {
    id: number;
    version: number;
    status: string;
  }
}
```

---

## 二、体育数据模块

### 2.1 获取NBA球队列表

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 获取所有NBA球队信息 |
| **路径** | `GET /sports/nba/teams` |
| **调用位置** | `hooks/useSportsBetting.ts` (初始化) |

**查询参数**

无

**返回数据**

```typescript
{
  data: {
    teams: Array<{
      team_id: number;        // 球队ID
      fullName: string;       // 完整名称
      full_name: string;      // 完整名称（别名）
      abbreviation: string;   // 缩写（如 LAL）
      city: string;           // 城市
      conference?: string;    // 联盟（East/West）
      division?: string;      // 分区
    }>
  }
}
```

---

### 2.2 获取球队详情

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 获取指定球队的详细信息 |
| **路径** | `GET /sports/teams/{teamId}` |
| **调用位置** | `lib/api/sports.ts` (fetchTeamDetails) |

**路径参数**

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| teamId | string | 是 | 球队ID（必须为有效的正整数） |

**返回数据**

```typescript
{
  success: boolean;
  data: {
    info: {
      id: string;
      name: string;
      shortName: string;
      logo: string;
      founded: number;
      country: string;
      city: string;
      stadium: string;
      capacity: number;
      website: string;
      colors: string[];
      league: string;
      achievements: string[];
    };
    players: Array<{
      id: string;
      name: string;
      number: string;
      position: string;
      height: string;
      weight: string;
      age: number;
      school: string;
    }>;
  }
}
```

---

### 2.3 获取实时比赛视图

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 获取比赛实时状态（含赔率、比分） |
| **路径** | `GET /sports/live/view` |
| **调用位置** | `hooks/useSportsBetting.ts` (loadFixtureById) |

**查询参数**

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| fixture_id | string | 是 | 比赛ID（market_id） |

**返回数据**

```typescript
{
  market_id: string;
  status: string;              // pending/live/final
  home_score: number;
  away_score: number;
  live_odds: {
    home: number;              // 十进制赔率
    away: number;
  };
  pre_odds: {
    home: number;
    away: number;
  };
  period?: number;
  clock_seconds?: number;
  home_name: string;
  away_name: string;
  home_team_id?: number;
  away_team_id?: number;
}
```

---

### 2.4 获取历史赔率

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 获取比赛历史赔率序列 |
| **路径** | `GET /sports/history/odds` |
| **调用位置** | `hooks/useSportsBetting.ts` |

**查询参数**

| 参数名 | 类型 | 必填 | 默认值 | 说明 |
|--------|------|------|--------|------|
| fixture_id | string | 是 | - | 比赛ID |
| limit | number | 否 | 500 | 返回数量（最大500） |
| bucket | string | 否 | 1s | 时间桶大小（如 1s, 5s, 1m） |

**返回数据**

```typescript
{
  series: Array<{
    t: number;        // 序号
    ts: string;       // 时间戳（ISO 8601）
    home: number;     // 主队赔率
    away: number;     // 客队赔率
    period?: number;  // 节次
    clock?: number;   // 时钟（秒）
  }>
}
```

---

### 2.5 获取比赛事件历史

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 获取比赛事件记录（进球、换人等） |
| **路径** | `GET /sports/history/events` |
| **调用位置** | `hooks/useSportsBetting.ts` |

**查询参数**

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| match_id | string | 是 | 比赛ID |

**返回数据**

```typescript
{
  ok: boolean;
  events: Array<{
    ts: string;           // 时间戳
    type: string;         // 事件类型（GOAL, PERIOD_START等）
    homeScore?: number;   // 主队得分
    awayScore?: number;   // 客队得分
    details?: any;        // 事件详情
  }>
}
```

---

### 2.6 实时数据流（SSE）

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 订阅比赛实时数据流 |
| **路径** | `GET /sports/live/stream` |
| **协议** | Server-Sent Events (SSE) |
| **调用位置** | `hooks/useSportsBetting.ts`, `hooks/useLiveSSE.ts` |

**查询参数**

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| market_id | string | 是 | 比赛ID |

**推送数据格式**

```typescript
// 赔率更新
{
  kind: 'odds';
  fixture_id: string;
  ts: number;
  home: number;
  away: number;
}

// 比分更新
{
  kind: 'scores';
  fixture_id: string;
  ts: number;
  home: number;
  away: number;
}

// 事件推送
{
  kind: 'event';
  fixture_id: string;
  ts: number;
  type: string;       // 事件类型
  details?: any;
}
```

---

## 三、用户奖励模块

### 3.1 获取奖励配置

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 获取签到奖励配置 |
| **路径** | `GET /rewards/config` |
| **调用位置** | `lib/api/rewards.ts` |

**查询参数**

无

**返回数据**

```typescript
{
  dailyAmount: number;   // 每日基础奖励（KMARK）
  paused: boolean;       // 是否暂停
  network: string;       // 网络ID（如 "97"）
}
```

---

### 3.2 获取签到状态

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 获取用户当前签到状态 |
| **路径** | `GET /rewards/status` |
| **认证** | 需要JWT Token |
| **调用位置** | `lib/api/rewards.ts`, `hooks/useCheckin.ts` |

**查询参数**

无

**返回数据**

```typescript
{
  checkedToday: boolean;     // 今日是否已签到
  streak: number;            // 连续签到天数
  multiplier: number;        // 奖励倍数
  actualAmount: number;      // 实际奖励金额
}
```

---

### 3.3 执行签到

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 用户签到领取奖励 |
| **路径** | `POST /rewards/checkin` |
| **认证** | 需要JWT Token |
| **调用位置** | `lib/api/rewards.ts`, `hooks/useCheckin.ts` |

**请求头**

| 参数名 | 值 | 说明 |
|--------|-----|------|
| x-no-401-auto | true | 禁用自动重登录 |

**请求体**

```typescript
{
  challenge_signature?: string;  // 可选的挑战签名
}
```

**返回数据**

```typescript
{
  success: boolean;
  canClaim?: boolean;       // 是否可以领取
  amount?: number;          // 基础金额
  streak?: number;          // 连续天数
  multiplier?: number;      // 倍数
  actualAmount?: number;    // 实际金额
}
```

---

### 3.4 获取领取状态

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 查询奖励领取状态 |
| **路径** | `GET /rewards/claim/status` |
| **认证** | 需要JWT Token |
| **调用位置** | `hooks/useCheckin.ts` (轮询) |

**查询参数**

无

**返回数据**

```typescript
{
  claim: {
    status: 'pending' | 'processing' | 'succeeded' | 'failed';
    amount?: number;
    tx_hash?: string;
    error?: string;
  }
}
```

---

### 3.5 获取签到日历

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 获取用户签到日历记录 |
| **路径** | `GET /rewards/calendar` |
| **认证** | 需要JWT Token |
| **调用位置** | `lib/api/rewards.ts` |

**查询参数**

无

**返回数据**

```typescript
{
  calendar: Array<{
    date: string;           // 日期
    checked: boolean;       // 是否签到
    amount: number;         // 奖励金额
    multiplier: number;     // 倍数
  }>
}
```

---

## 四、钱包模块

### 4.1 获取KMARK余额

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 获取用户KMARK代币余额 |
| **路径** | `GET /wallets/{address}/kmark_balance` |
| **调用位置** | `lib/api/wallet.ts` (链上查询失败时回退) |

**路径参数**

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| address | string | 是 | 钱包地址（0x开头） |

**返回数据**

```typescript
{
  ok: boolean;
  data?: {
    amount: number;    // 余额（KMARK）
    raw: string;       // 原始余额（wei）
  }
}
```

---

### 4.2 获取钱包余额

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 获取用户钱包余额 |
| **路径** | `GET /user/balance` |
| **调用位置** | `lib/api/wallet.ts` |

**查询参数**

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| address | string | 是 | 钱包地址 |

**返回数据**

```typescript
{
  balance: string;   // 余额字符串
}
```

---

## 五、管理端模块

### 5.1 认证相关

#### 5.1.1 管理员登录

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 管理员登录获取JWT |
| **路径** | `POST /admin/auth/login` |
| **调用位置** | `lib/api/admin.ts` |

**请求体**

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| username | string | 是 | 用户名 |
| password | string | 是 | 密码 |

**返回数据**

```typescript
{
  token: string;   // JWT Token
}
```

---

### 5.2 链上合约操作

#### 5.2.1 创建链上市场

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 使用后端私钥在链上创建市场 |
| **路径** | `POST /admin/onchain/markets/create` |
| **认证** | 需要管理员JWT |
| **超时** | 30000ms |
| **调用位置** | `lib/api/admin.ts` |

**请求体**

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| title | string | 是 | 市场标题 |
| description | string | 否 | 市场描述 |
| option_a | string | 是 | 选项A名称 |
| option_b | string | 是 | 选项B名称 |
| start_time | number | 是 | 开始时间（Unix时间戳，秒） |
| end_time | number | 是 | 结束时间（Unix时间戳，秒） |

**返回数据**

```typescript
{
  txHash: string;         // 交易哈希
  marketId: number;       // 链上市场ID
  blockNumber: number;    // 区块号
  gasUsed: number;        // Gas消耗
  autoActivated: boolean; // 是否自动激活
  status: string;         // 状态：active/pending
}
```

---

#### 5.2.2 创建NBA市场并上链绑定

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 三步合一：创建本地市场 + 创建链上市场 + 绑定 |
| **路径** | `POST /admin/onchain/markets/create-market` |
| **认证** | 需要管理员JWT |
| **超时** | 60000ms |
| **调用位置** | `lib/api/admin.ts` |

**请求体**

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| home_name | string | 否 | 主队名称 |
| away_name | string | 否 | 客队名称 |
| duration_secs | number | 否 | 持续时间（秒） |
| home_team_id | number | 否 | 主队NBA ID |
| away_team_id | number | 否 | 客队NBA ID |
| title | string | 否 | 自定义标题 |

**返回数据**

```typescript
{
  localId: number;          // 本地市场ID
  marketId: number;         // 链上市场ID
  txHash: string;           // 交易哈希
  blockNumber: number;      // 区块号
  gasUsed: number;          // Gas消耗
  title: string;            // 市场标题
  optionA: string;          // 选项A
  optionB: string;          // 选项B
  contractAddress: string;  // 合约地址
}
```

---

#### 5.2.3 更新链上市场状态

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 更新链上市场状态（暂停/恢复） |
| **路径** | `PUT /admin/onchain/markets/{marketId}/status` |
| **认证** | 需要管理员JWT |
| **调用位置** | `lib/api/admin.ts` |

**路径参数**

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| marketId | number | 是 | 市场ID |

**请求体**

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| status | number | 是 | 新状态：0=Pending, 1=Active, 2=Settled, 3=Cancelled |

**返回数据**

```typescript
{
  txHash: string;
  blockNumber: number;
  gasUsed: number;
}
```

---

#### 5.2.4 结算链上市场

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 结算链上市场并分配奖励 |
| **路径** | `POST /admin/onchain/markets/{marketId}/settle` |
| **认证** | 需要管理员JWT |
| **调用位置** | `lib/api/admin.ts` |

**路径参数**

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| marketId | number | 是 | 市场ID |

**请求体**

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| result | number | 是 | 结果：1=OptionA胜, 2=OptionB胜, 3=平局 |
| contract_address | string | 是 | 合约地址 |

**返回数据**

```typescript
{
  success: boolean;
  tx_hash: string;
  block_number: number;
  gas_used: number;
}
```

---

#### 5.2.5 取消链上市场

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 取消链上市场并退款 |
| **路径** | `POST /admin/onchain/markets/{marketId}/cancel` |
| **认证** | 需要管理员JWT |
| **调用位置** | `lib/api/admin.ts` |

**路径参数**

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| marketId | number | 是 | 市场ID |

**请求体**

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| contract_address | string | 是 | 合约地址 |

**返回数据**

```typescript
{
  txHash: string;
  blockNumber: number;
  gasUsed: number;
}
```

---

#### 5.2.6 提取平台费用

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 从链上市场提取平台费用 |
| **路径** | `POST /admin/onchain/markets/{marketId}/withdraw-fee` |
| **认证** | 需要管理员JWT |
| **调用位置** | `lib/api/admin.ts` |

**路径参数**

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| marketId | number | 是 | 市场ID |

**请求体**

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| contract_address | string | 是 | 合约地址 |

**返回数据**

```typescript
{
  txHash: string;
  blockNumber: number;
  gasUsed: number;
  amount: string;   // 提取金额
}
```

---

### 5.3 市场管理（数据库）

#### 5.3.1 获取市场列表

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 分页获取市场列表 |
| **路径** | `GET /admin/markets` |
| **认证** | 需要管理员JWT |
| **调用位置** | `lib/api/admin.ts` |

**查询参数**

| 参数名 | 类型 | 必填 | 默认值 | 说明 |
|--------|------|------|--------|------|
| page | number | 否 | 1 | 页码 |
| limit | number | 否 | 20 | 每页数量（1-100） |
| status | string | 否 | - | 状态过滤 |
| q | string | 否 | - | 关键词搜索（标题/选项） |

**返回数据**

```typescript
{
  items: Array<{
    id: number;
    market_id: number;
    title: string;
    description?: string;
    option_a: string;
    option_b: string;
    start_time: string;
    end_time: string;
    status: string;
    winning_option?: number;
    odds_home_bps?: number;
    odds_away_bps?: number;
    total_bets?: number;
    total_volume?: string;
  }>;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  }
}
```

---

#### 5.3.2 创建市场（仅数据库）

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 创建市场数据库记录，不上链 |
| **路径** | `POST /admin/markets` |
| **认证** | 需要管理员JWT |
| **调用位置** | `lib/api/admin.ts` |

**请求体**

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| market_id | number | 是 | 市场ID |
| title | string | 是 | 标题 |
| description | string | 否 | 描述 |
| option_a | string | 是 | 选项A |
| option_b | string | 是 | 选项B |
| start_time | string | 是 | 开始时间（ISO 8601） |
| end_time | string | 是 | 结束时间（ISO 8601） |
| status | string | 是 | 状态：pending/active/settled/cancelled |
| odds_home_bps | number | 否 | 主队赔率（基点） |
| odds_away_bps | number | 否 | 客队赔率（基点） |
| home_code | number | 否 | 主队代码 |
| away_code | number | 否 | 客队代码 |
| home_name | string | 否 | 主队名称 |
| away_name | string | 否 | 客队名称 |
| api_match_id | string | 否 | API比赛ID |

**返回数据**

```typescript
{
  id: number;   // 创建的市场内部ID
}
```

---

#### 5.3.3 手动创建NBA市场

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 管理员手动创建NBA市场（含扩展字段） |
| **路径** | `POST /admin/markets/create-nba` |
| **认证** | 需要管理员JWT |
| **调用位置** | `lib/api/admin.ts` |

**请求体**

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| market_id | number | 否 | 市场ID（可选） |
| title | string | 是 | 标题 |
| home_name | string | 否 | 主队名称 |
| away_name | string | 否 | 客队名称 |
| home_team_id | number | 否 | 主队NBA ID |
| away_team_id | number | 否 | 客队NBA ID |
| start_time | string | 是 | 开始时间（ISO 8601） |
| end_time | string | 否 | 结束时间 |
| onchain | boolean | 否 | 是否同时上链 |
| note | string | 否 | 备注 |

**返回数据**

```typescript
{
  internal_id: number;    // 内部ID
  market_id: number;      // 市场ID
  onchain?: {             // 链上信息（如果onchain=true）
    txHash: string;
    marketId: number;
  }
}
```

---

#### 5.3.4 更新市场

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 更新市场数据库记录 |
| **路径** | `PUT /admin/markets/{marketId}` |
| **认证** | 需要管理员JWT |
| **调用位置** | `lib/api/admin.ts` |

**路径参数**

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| marketId | number | 是 | 市场ID |

**请求体**

所有字段均为可选，只更新提供的字段：

| 参数名 | 类型 | 说明 |
|--------|------|------|
| title | string | 标题 |
| description | string | 描述 |
| option_a | string | 选项A |
| option_b | string | 选项B |
| start_time | string | 开始时间 |
| end_time | string | 结束时间 |
| status | string | 状态 |
| odds_home_bps | number | 主队赔率 |
| odds_away_bps | number | 客队赔率 |

**返回数据**

```typescript
{
  id: number;
  // ... 更新后的市场数据
}
```

---

#### 5.3.5 停用市场

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 停用市场 |
| **路径** | `POST /admin/markets/{marketId}/deactivate` |
| **认证** | 需要管理员JWT |
| **调用位置** | `lib/api/admin.ts` |

**路径参数**

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| marketId | number | 是 | 市场ID |

**返回数据**

```typescript
{
  success: boolean;
}
```

---

#### 5.3.6 结算市场（数据库）

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 结算市场数据库记录 |
| **路径** | `POST /admin/markets/{marketId}/settle` |
| **认证** | 需要管理员JWT |
| **调用位置** | `lib/api/admin.ts` |

**路径参数**

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| marketId | number | 是 | 市场ID |

**请求体**

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| winning_option | number | 是 | 获胜选项：1或2 |
| resolved_at | string | 否 | 结算时间（ISO 8601） |

**返回数据**

```typescript
{
  success: boolean;
}
```

---

#### 5.3.7 结算市场和订单

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 同时结算市场和所有订单 |
| **路径** | `POST /admin/markets/{marketId}/settle-and-orders` |
| **认证** | 需要管理员JWT |
| **调用位置** | `lib/api/admin.ts` |

**路径参数**

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| marketId | number | 是 | 市场ID |

**请求体**

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| winning_option | number | 否 | 获胜选项：1或2 |
| resolved_at | string | 否 | 结算时间 |

**返回数据**

```typescript
{
  success: boolean;
  settled_orders: number;   // 结算的订单数量
}
```

---

#### 5.3.8 绑定链上市场

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 将数据库市场与链上市场ID关联 |
| **路径** | `POST /admin/markets/{marketId}/bind_onchain` |
| **认证** | 需要管理员JWT |
| **调用位置** | `lib/api/admin.ts`, Python服务 |

**路径参数**

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| marketId | number | 是 | 市场内部ID |

**请求体**

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| onchain_market_id | number | 是 | 链上市场ID |
| contract_address | string | 是 | 合约地址 |

**返回数据**

```typescript
{
  success: boolean;
}
```

---

#### 5.3.9 获取绑定建议

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 获取未绑定市场的绑定建议 |
| **路径** | `GET /admin/markets/binding-suggestions` |
| **认证** | 需要管理员JWT |
| **调用位置** | `lib/api/admin.ts` |

**返回数据**

```typescript
Array<{
  local_id: number;
  local_market_id: number;
  title: string;
  suggested_onchain_id?: number;
}>
```

---

#### 5.3.10 重试链上结算

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 重试失败的链上结算 |
| **路径** | `POST /admin/markets/{marketId}/onchain-settle-retry` |
| **认证** | 需要管理员JWT |
| **调用位置** | `lib/api/admin.ts` |

**路径参数**

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| marketId | number | 是 | 市场ID |

**请求体**

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| contract_address | string | 是 | 合约地址 |

**返回数据**

```typescript
{
  success: boolean;
}
```

---

## 六、支付模块（X-402协议）

### 6.1 创建支付意图

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 创建支付意图（402自动处理） |
| **路径** | `POST /payments/x402/intents` |
| **调用位置** | `lib/apiClient.ts` (自动触发) |

**请求体**

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| amount | number | 是 | 支付金额 |
| currency | string | 是 | 货币类型（如 KMARK） |
| network | string | 是 | 网络（如 bscTestnet） |

**返回数据**

```typescript
{
  intent_id: string;   // 支付意图ID
}
```

---

### 6.2 查询支付状态

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 查询支付意图状态 |
| **路径** | `GET /payments/x402/status` |
| **调用位置** | `lib/apiClient.ts` (轮询) |

**查询参数**

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| intent_id | string | 是 | 支付意图ID |

**返回数据**

```typescript
{
  status: 'pending' | 'processing' | 'requires_action' | 'succeeded' | 'failed' | 'canceled';
  amount?: number;
  currency?: string;
  error?: string;
}
```

---

## 七、WebSocket接口

### 7.1 Agent聊天WebSocket

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 实时AI聊天流式响应 |
| **路径** | `ws://localhost:8080/api/v1/agent/chat/ws` |
| **协议** | WebSocket |
| **调用位置** | `hooks/useWebSocketChat.ts` |

**发送消息格式**

```typescript
{
  content: string;      // 用户消息内容
  history: Array<{      // 历史消息
    role: 'user' | 'assistant' | 'system';
    content: string;
  }>;
}
```

**接收消息格式**

```typescript
// 流式内容块
{
  type: 'chunk';
  content: string;      // 内容片段
}

// 完成信号
{
  type: 'done';
}

// 错误信号
{
  type: 'error';
  content: string;      // 错误信息
}
```

---

## 八、认证模块（SIWE）

### 8.1 获取Nonce

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 获取SIWE签名用的nonce |
| **路径** | `POST /user/auth/siwe/nonce` |
| **实现位置** | `lib/siwe.ts` |

**请求体**

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| address | string | 是 | 钱包地址 |
| chain_id | number | 是 | 链ID |

**返回数据**

```typescript
{
  challenge_id: number;
  nonce: string;
  message: string;      // 待签名消息
  expires_at: string;   // 过期时间
}
```

---

### 8.2 验证签名

**接口信息**

| 项目 | 内容 |
|------|------|
| **功能** | 验证SIWE签名并获取JWT |
| **路径** | `POST /user/auth/siwe/verify` |
| **实现位置** | `lib/siwe.ts` |

**请求体**

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| challenge_id | number | 是 | 挑战ID |
| address | string | 是 | 钱包地址 |
| signature | string | 是 | 签名 |

**返回数据**

```typescript
{
  token: string;   // JWT Token（同时设置到Cookie）
}
```

---

## 特殊功能说明

### 1. 自动重登录（401处理）

当接口返回401时，`apiClient.ts`会：

1. 检查是否有连接的钱包
2. 自动调用SIWE重新登录
3. 重登录成功后自动重试原请求
4. 通过`x-no-401-auto`请求头可禁用此功能

### 2. 支付流程（402处理）

当接口返回402时，自动执行：

1. 创建支付意图（POST /payments/x402/intents）
2. 轮询支付状态（GET /payments/x402/status）
   - 默认轮询120秒，每5秒一次
   - 状态：pending → processing → succeeded/failed
3. 支付成功后携带`X-PAYMENT`头重试原请求

### 3. 请求去重

- GET请求默认启用去重，避免重复请求
- 通过`dedupKey`自定义去重键
- 使用Map存储进行中的请求

### 4. 超时控制

- 默认超时10秒
- 链上操作超时30秒
- 可通过`timeoutMs`参数自定义

---

## 环境变量配置

```env
# API配置
NEXT_PUBLIC_API_BASE_URL=http://localhost:8080/api/v1
NEXT_PUBLIC_API_DEBUG=false
NEXT_PUBLIC_API_TIMEOUT_MS=10000
NEXT_PUBLIC_API_PREFER_RELATIVE=true

# X-402支付配置
NEXT_PUBLIC_X402_POLL_MS=120000
NEXT_PUBLIC_X402_POLL_INTERVAL_MS=5000

# 合约配置
NEXT_PUBLIC_CONTRACT_ADDRESS=0x...
NEXT_PUBLIC_EVM_NETWORK=bscTestnet
NEXT_PUBLIC_BSC_MARKET_ADDR=0x...
NEXT_PUBLIC_KMARK_ADDR=0x...

# 体育数据配置
NEXT_PUBLIC_SPORTS_USE_SSE=true
NEXT_PUBLIC_POLL_VIEW_MS=5000
NEXT_PUBLIC_POLL_WAITING_MS=12000
NEXT_PUBLIC_SIMULATE_LIVE_ODDS=on
NEXT_PUBLIC_USE_ODDS_MOCK=false
```

---

## 错误码说明

| HTTP状态码 | 说明 | 处理方式 |
|-----------|------|---------|
| 200 | 成功 | 正常处理 |
| 400 | 请求参数错误 | 检查参数格式 |
| 401 | 未授权 | 自动重登录或提示用户登录 |
| 402 | 需要支付 | 自动触发支付流程 |
| 403 | 禁止访问 | 提示权限不足 |
| 404 | 资源不存在 | 提示资源未找到 |
| 409 | 冲突（如版本冲突） | 刷新数据后重试 |
| 500 | 服务器错误 | 提示稍后重试 |

---

**文档版本**: 2.0  
**更新时间**: 2025-12-15  
**维护者**: KMarket开发团队
