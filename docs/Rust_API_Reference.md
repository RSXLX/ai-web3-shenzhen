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

**返回数据**

```typescript
{
  txHash: string;
  blockNumber: number;
  gasUsed: number;
  payouts: Array<{
    player: string;
    amount: number;
    option: number;
  }>
}
```
