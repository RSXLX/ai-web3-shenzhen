---
status: 已审核
version: 1.0
last_updated: 2026-01-13
---

# KMarket 前端开发文档

> 本文档库按功能模块组织，包含完整的前端开发文档、API对接说明和组件规范。

---

## 项目概述

KMarket 是一个基于 Web3 的 NBA 赛事预测市场平台，用户可以通过钱包登录，在 NBA 比赛中进行投注、查看实时赔率、管理订单和领取奖励。

### 技术栈

| 组件 | 技术 | 版本 |
|-----|-----|-----|
| 框架 | Vue 3 | 3.x |
| 状态管理 | Pinia | 2.x |
| 路由 | Vue Router | 4.x |
| 构建 | Vite | 5.x |
| 语言 | TypeScript | 5.x |
| Web3 | ethers.js / MetaMask | - |
| 样式 | CSS | - |

---

## 模块列表

| 序号 | 模块 | 说明 | 页面 |
|-----|-----|-----|-----|
| 01 | [用户认证](./01_用户认证/开发文档.md) | SIWE钱包登录、JWT管理、会话控制 | - |
| 02 | [市场模块](./02_市场模块/开发文档.md) | 市场列表、市场详情、投注面板 | SportView, SportDetailView |
| 03 | [订单模块](./03_订单模块/开发文档.md) | 下单、持仓查询、平仓、领奖 | OrderView |
| 04 | [赔率工具](./04_赔率工具/开发文档.md) | 赔率分析、凯利公式、K线图 | OddsAnalysisPanel |
| 05 | [Stats模块](./05_Stats模块/开发文档.md) | 排行榜、统计数据展示 | StatsView |
| 06 | [Profile模块](./06_Profile模块/开发文档.md) | 个人中心、盈亏走势、交易记录 | ProfileView |
| 07 | [止盈止损](./07_止盈止损/开发文档.md) | TP/SL设置、自动平仓守护进程 | TpSlPanel |

---

## 目录结构

```
src/
├── api/                    # API 接口定义
│   ├── auth.ts            # 认证 API
│   ├── orders.ts          # 订单 API
│   ├── rewards.ts         # 奖励 API
│   ├── sportsLive.ts      # 实时数据 API
│   └── user.ts            # 用户 API
├── assets/                 # 静态资源
│   └── main.css
├── components/             # 公共组件
│   ├── CheckinButton.vue  # 签到按钮
│   ├── WalletButton.vue   # 钱包连接按钮
│   └── Web3Wallet.vue     # Web3 钱包组件
├── config/                 # 配置文件
│   └── index.ts
├── locales/                # 国际化
├── router/                 # 路由配置
│   └── index.ts
├── stores/                 # Pinia 状态管理
│   ├── user.ts            # 用户状态
│   ├── sport.ts           # 市场状态
│   ├── sportDetail.ts     # 市场详情状态
│   └── rewards.ts         # 奖励状态
├── utils/                  # 工具函数
│   └── wallet.ts          # 钱包工具
├── views/                  # 页面组件
│   ├── HomeView.vue       # 首页
│   ├── SportView.vue      # 市场列表
│   ├── CasinoView.vue     # Casino (保留)
│   ├── StatsView.vue      # 排行榜/统计
│   ├── SettingsView.vue   # 设置
│   ├── ProfileView.vue    # 个人资料
│   ├── RewardsView.vue    # 奖励中心
│   ├── sport/
│   │   └── SportDetailView.vue  # 市场详情
│   └── person/
│       └── OrderView.vue  # 订单管理
├── App.vue                 # 根组件
├── main.ts                 # 入口文件
└── style.css              # 全局样式
```

---

## 路由配置

| 路由 | 页面组件 | 说明 |
|-----|---------|-----|
| `/` | HomeView | 首页 |
| `/sports` | SportView | 市场列表 |
| `/sports/:id` | SportDetailView | 市场详情/投注 |
| `/casino` | CasinoView | Casino 页面 |
| `/stats` | StatsView | 排行榜/统计 |
| `/settings` | SettingsView | 设置页面 |
| `/profile` | ProfileView | 个人资料 |
| `/rewards` | RewardsView | 奖励中心 |
| `/orders` | OrderView | 订单管理 |

---

## API 基础配置

### Base URL

```typescript
const API_BASE = '/api/v1';
```

### 认证方式

大部分 API 需要 JWT Token 认证：

```typescript
// Header 方式
headers['Authorization'] = `Bearer ${token}`;

// Cookie 方式（默认）
credentials: 'include'
```

### 响应格式

```typescript
// 成功响应
{
  "success": true,
  "data": { ... }
}

// 错误响应
{
  "success": false,
  "code": "ERROR_CODE",
  "message": "错误描述"
}
```

---

## 快速导航

### 按角色

**前端开发者**：
1. 阅读本 README 了解项目结构
2. 查看目标模块的开发文档
3. 参考 API 接口进行对接

**后端开发者**：
1. 查看各模块的 API 接口说明
2. 确认请求/响应格式

### 按功能

- **登录功能**：查看 [用户认证模块](./01_用户认证/开发文档.md)
- **投注功能**：查看 [市场模块](./02_市场模块/开发文档.md) + [订单模块](./03_订单模块/开发文档.md)
- **实时赔率**：查看 [实时数据模块](./04_实时数据/开发文档.md)
- **签到奖励**：查看 [奖励系统模块](./05_奖励系统/开发文档.md)
- **个人信息**：查看 [用户中心模块](./06_用户中心/开发文档.md)

---

## 模块依赖关系

```
                    ┌─────────────┐
                    │  用户认证   │
                    │(WalletButton)│
                    └──────┬──────┘
                           │
         ┌─────────────────┼─────────────────┐
         │                 │                 │
         ▼                 ▼                 ▼
┌─────────────┐    ┌─────────────┐   ┌─────────────┐
│  市场模块   │    │  订单模块   │   │  奖励系统   │
│(SportView)  │    │(OrderView)  │   │(RewardsView)│
└──────┬──────┘    └──────┬──────┘   └─────────────┘
       │                  │
       │                  │
       ▼                  ▼
┌─────────────┐    ┌─────────────┐
│  实时数据   │    │  用户中心   │
│(SSE/WS)     │    │(ProfileView)│
└─────────────┘    └─────────────┘
```

---

## 文档维护

### 更新规范

1. 修改模块功能时，同步更新对应文档
2. 新增 API 接口时，在对应模块文档中追加
3. 遇到坑时，记录到经验沉淀

### 状态定义

| 状态 | 说明 |
|-----|-----|
| 草稿 | 正在编写 |
| 待审核 | 等待评审 |
| ✅ 已审核 | 可作为参考 |
