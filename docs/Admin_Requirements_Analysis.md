# KMarket 管理端需求分析与开发文档

> 版本：1.0  
> 更新日期：2026-01-08  
> 目标：对管理端现有功能进行详细需求分析，检查代码问题，提出完善建议

---

## 目录

1. [项目概览](#1-项目概览)
2. [技术栈](#2-技术栈)
3. [项目结构](#3-项目结构)
4. [功能模块分析](#4-功能模块分析)
5. [代码问题清单](#5-代码问题清单)
6. [功能完善建议](#6-功能完善建议)
7. [API 接口文档](#7-api-接口文档)
8. [数据类型定义](#8-数据类型定义)
9. [安全性分析](#9-安全性分析)
10. [优化建议](#10-优化建议)

---

## 1. 项目概览

KMarket 管理端 (web-admin) 是一个基于 Vue 3 的后台管理系统，用于管理 KMarket 预测市场平台的核心业务数据，包括用户管理、订单管理、市场管理、链上操作等功能。

### 1.1 核心功能

| 模块 | 功能描述 | 路由 |
|------|----------|------|
| 仪表盘 | 数据概览、统计图表、快捷入口 | `/dashboard` |
| 用户管理 | 用户列表、详情、状态控制、黑白名单 | `/users`, `/users/:id` |
| 订单管理 | 订单列表、详情、取消操作 | `/orders`, `/orders/:id` |
| 市场管理 | 市场列表、创建、编辑、结算 | `/markets`, `/markets/create`, `/markets/:id`, `/markets/:id/edit` |
| 轮播图管理 | 轮播图 CRUD | `/carousel` |
| 链上操作 | 链上市场创建、NBA 市场绑定 | `/onchain` |
| NBA 数据 | 球队/球员导入、市场模拟 | `/nba` |
| 系统维护 | 市场去重、检查 | `/maintenance` |
| 审计日志 | 操作日志查询 | `/audit` |

---

## 2. 技术栈

| 类别 | 技术 | 版本 |
|------|------|------|
| 框架 | Vue.js | 3.5.24 |
| 状态管理 | Pinia | 3.0.4 |
| 路由 | Vue Router | 4.6.4 |
| UI 组件库 | Element Plus | 2.13.0 |
| 图标 | @element-plus/icons-vue | 2.3.2 |
| HTTP 客户端 | Axios | 1.13.2 |
| 图表 | ECharts | 6.0.0 |
| 构建工具 | Vite | 7.2.4 |
| 语言 | TypeScript | 5.9.3 |

---

## 3. 项目结构

```
web-admin/
├── src/
│   ├── api/                    # API 请求层
│   │   ├── index.ts            # Axios 实例与通用响应类型
│   │   ├── auth.ts             # 认证 API
│   │   ├── users.ts            # 用户管理 API
│   │   ├── orders.ts           # 订单管理 API
│   │   ├── markets.ts          # 市场管理 API
│   │   ├── carousel.ts         # 轮播图管理 API
│   │   ├── onchain.ts          # 链上操作 API
│   │   ├── nba.ts              # NBA 数据 API
│   │   ├── maintenance.ts      # 系统维护 API
│   │   └── audit.ts            # 审计日志 API
│   ├── assets/                 # 静态资源
│   │   ├── logo.svg
│   │   ├── vue.svg
│   │   └── styles/main.css
│   ├── components/             # 公共组件
│   │   └── layout/
│   │       └── AppLayout.vue   # 应用布局
│   ├── router/
│   │   └── index.ts            # 路由配置
│   ├── stores/                 # Pinia 状态管理
│   │   ├── index.ts
│   │   ├── auth.ts             # 认证状态
│   │   └── app.ts              # 应用状态
│   ├── types/                  # TypeScript 类型定义
│   │   ├── index.ts
│   │   ├── market.ts
│   │   ├── order.ts
│   │   └── user.ts
│   ├── views/                  # 页面视图
│   │   ├── audit/
│   │   ├── carousel/
│   │   ├── dashboard/
│   │   ├── login/
│   │   ├── maintenance/
│   │   ├── markets/
│   │   ├── nba/
│   │   ├── onchain/
│   │   ├── orders/
│   │   └── users/
│   ├── App.vue
│   └── main.ts
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## 4. 功能模块分析

### 4.1 登录模块 (`/login`)

**文件**: `views/login/LoginView.vue`

**功能**:
- 邮箱/密码表单验证
- 调用 `/admin/auth/login` 接口
- Token 存储到 localStorage
- 登录重定向支持

**业务流程**:
```mermaid
flowchart LR
    A[输入邮箱密码] --> B{表单验证}
    B -->|通过| C[调用登录 API]
    C -->|成功| D[存储 Token]
    D --> E[跳转 Dashboard]
    C -->|失败| F[显示错误]
    B -->|失败| G[显示验证错误]
```

---

### 4.2 仪表盘模块 (`/dashboard`)

**文件**: `views/dashboard/DashboardView.vue`

**功能**:
- 统计卡片：总用户数、总订单数、活跃市场、总交易量
- 订单趋势折线图（支持 7 天/30 天切换）
- 市场分布饼图
- 待处理订单列表
- 待结算市场列表

**数据展示**:
| 统计项 | 数据来源 | 当前状态 |
|--------|----------|----------|
| 总用户数 | 模拟数据 | ⚠️ 未连接 API |
| 总订单数 | 模拟数据 | ⚠️ 未连接 API |
| 活跃市场 | 模拟数据 | ⚠️ 未连接 API |
| 总交易量 | 模拟数据 | ⚠️ 未连接 API |

---

### 4.3 用户管理模块 (`/users`)

**文件**: 
- `views/users/UserListView.vue` - 用户列表
- `views/users/UserDetailView.vue` - 用户详情

**功能列表**:

| 功能 | 描述 | API 端点 |
|------|------|----------|
| 用户列表 | 分页、搜索、状态筛选 | `GET /admin/users` |
| 用户详情 | 基本信息、统计数据 | `GET /admin/users/:id` |
| 状态切换 | 启用/禁用用户 | `PUT /admin/users/:id/status` |
| 黑名单 | 加入/移除黑名单 | `PUT /admin/users/:id/blacklist` |
| 白名单 | 加入/移除白名单 | `PUT /admin/users/:id/whitelist` |
| 用户统计 | 订单数、交易量、胜率 | `GET /admin/users/:id/stats` |

**用户列表字段**:
- ID、钱包地址（截断显示）、余额、状态、标记（黑/白名单）、注册时间

---

### 4.4 订单管理模块 (`/orders`)

**文件**:
- `views/orders/OrderListView.vue` - 订单列表
- `views/orders/OrderDetailView.vue` - 订单详情

**功能列表**:

| 功能 | 描述 | API 端点 |
|------|------|----------|
| 订单列表 | 分页、状态/市场 ID 筛选 | `GET /admin/orders` |
| 订单详情 | 完整订单信息 | `GET /admin/orders/:id` |
| 取消订单 | 需输入原因 | `POST /admin/orders/:id/cancel` |

**订单状态**:
- `pending` - 待处理
- `matched` - 已匹配
- `settled` - 已结算
- `cancelled` - 已取消

**订单结果**:
- `win` - 赢
- `lose` - 输

---

### 4.5 市场管理模块 (`/markets`)

**文件**:
- `views/markets/MarketListView.vue` - 市场列表
- `views/markets/MarketDetailView.vue` - 市场详情
- `views/markets/MarketFormView.vue` - 创建/编辑市场

**功能列表**:

| 功能 | 描述 | API 端点 |
|------|------|----------|
| 市场列表 | 分页、关键字/状态筛选 | `GET /admin/markets` |
| 市场详情 | 完整市场信息 | `GET /admin/markets/:id` |
| 创建市场 | 运动类型、球队、赔率等 | `POST /admin/markets` |
| 编辑市场 | 修改市场信息 | `PUT /admin/markets/:id` |
| 停用市场 | 将市场设为 cancelled | `POST /admin/markets/:id/deactivate` |
| 结算市场 | 设置获胜方 | `POST /admin/markets/:id/settle` |
| 绑定链上 | 关联链上市场 ID | `POST /admin/markets/:id/bind-onchain` |

**市场状态**:
- `pending` - 待开始
- `active` - 进行中
- `settled` - 已结算
- `cancelled` - 已取消

---

### 4.6 轮播图管理模块 (`/carousel`)

**文件**: `views/carousel/CarouselManageView.vue`

**功能列表**:

| 功能 | 描述 | API 端点 |
|------|------|----------|
| 轮播图列表 | 查看所有轮播图 | `GET /admin/carousel` |
| 添加轮播图 | 标题、图片 URL、链接、排序、状态 | `POST /admin/carousel` |
| 编辑轮播图 | 修改轮播图信息 | `PUT /admin/carousel/:id` |
| 删除轮播图 | 删除指定轮播图 | `DELETE /admin/carousel/:id` |

---

### 4.7 链上操作模块 (`/onchain`)

**文件**: `views/onchain/OnchainView.vue`

**功能列表**:

| 功能 | 描述 | API 端点 |
|------|------|----------|
| 创建链上市场 | 市场 ID + 下注金额 | `POST /admin/onchain/markets` |
| NBA 市场创建并绑定 | Fixture ID、球队、时间、赔率 | `POST /admin/onchain/nba/create-bind` |

---

### 4.8 NBA 数据管理模块 (`/nba`)

**文件**: `views/nba/NbaManageView.vue`

**功能列表**:

| 功能 | 描述 | API 端点 |
|------|------|----------|
| 导入球队 | 批量导入球队数据 | `POST /admin/nba/teams/import` |
| 导入球员 | 批量导入球员数据 | `POST /admin/nba/players/import` |
| 导入统计 | 导入统计数据 | `POST /admin/nba/stats/import` |
| 模拟市场 | 生成模拟市场数据 | `POST /admin/nba/simulate` |

---

### 4.9 系统维护模块 (`/maintenance`)

**文件**: `views/maintenance/MaintenanceView.vue`

**功能列表**:

| 功能 | 描述 | API 端点 |
|------|------|----------|
| 市场去重 | 删除重复市场记录 | `POST /admin/maintenance/dedupe` |
| 市场检查 | 检查市场数据一致性 | `GET /admin/markets/inspect` |

---

### 4.10 审计日志模块 (`/audit`)

**文件**: `views/audit/AuditLogView.vue`

**功能列表**:

| 功能 | 描述 | API 端点 |
|------|------|----------|
| 日志列表 | 分页、操作者/资源类型筛选 | `GET /admin/audit` |
| 日志详情 | 查看操作 payload | 弹窗展示 |

**日志字段**:
- ID、操作者 ID、操作类型、资源类型、资源 ID、详情、时间

---

## 5. 代码问题清单

### 5.1 语法错误 🔴 严重

#### 5.1.1 MarketListView.vue - 重复变量声明

**文件**: `views/markets/MarketListView.vue`  
**行号**: 93-94, 104-105  
**问题**: 变量 `markets` 重复声明，`try` 块重复

```typescript
// 错误代码 (行 93-94)
const markets = ref<Market[]>([])
const markets = ref<Market[]>([])  // 重复!

// 错误代码 (行 104-105)
try {
try {  // 重复!
```

**修复方案**:
```typescript
// 删除重复的声明，保留单个
const markets = ref<Market[]>([])

// 删除重复的 try
try {
```

---

#### 5.1.2 MarketDetailView.vue - 多余标签和不存在的组件

**文件**: `views/markets/MarketDetailView.vue`  
**行号**: 45, 53-54  
**问题**: 
1. 行 45 有多余的 `</el-row>` 闭合标签
2. 使用了不存在的组件 `el-course-radio`（应为 `el-radio`）

```html
<!-- 错误代码 (行 45) -->
    </el-row>
    </el-row>  <!-- 多余! -->

<!-- 错误代码 (行 53-54) -->
<el-course-radio :label="0" border>{{ market.home_team }} (主) 胜</el-course-radio>
<el-course-radio :label="1" border>{{ market.away_team }} (客) 胜</el-course-radio>
```

**修复方案**:
```html
<!-- 删除多余的 </el-row> -->
    </el-row>

<!-- 使用正确的组件名 -->
<el-radio :value="0" border>{{ market.home_team }} (主) 胜</el-radio>
<el-radio :value="1" border>{{ market.away_team }} (客) 胜</el-radio>
```

---

#### 5.1.3 LoginView.vue - 括号不匹配和缺失导入

**文件**: `views/login/LoginView.vue`  
**行号**: 99-100, 102  
**问题**: 
1. 行 99-100 存在多余的 `}` 和 `}`
2. 使用了 `onMounted` 但未导入

```typescript
// 错误代码 (行 98-100)
  } finally {
    loading.value = false
  }
  }  // 多余!
}    // 多余!

// 错误代码 (行 102) - 使用未导入的 onMounted
onMounted(() => {
```

**修复方案**:
```typescript
// 修复函数结构
const handleLogin = async () => {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return

  loading.value = true
  try {
    await authStore.login(form.email, form.password)
    ElMessage.success('登录成功')
    const redirect = route.query.redirect as string
    router.push(redirect || '/dashboard')
  } catch (e: unknown) {
    ElMessage.error((e as Error).message || '登录失败')
  } finally {
    loading.value = false
  }
}

// 添加 onMounted 导入
import { ref, reactive, onMounted } from 'vue'
```

---

### 5.2 潜在问题 🟡 中等

#### 5.2.1 MarketFormView.vue - 未使用的验证函数

**文件**: `views/markets/MarketFormView.vue`  
**行号**: 66-73  
**问题**: `checkEndTime` 函数已定义但未在 `rules` 中使用

```typescript
// 定义了但未使用
const checkEndTime = (rule: unknown, value: string, callback: any) => {
  if (!value) return callback()
  if (form.game_time && new Date(value) <= new Date(form.game_time)) {
    callback(new Error('结束时间必须晚于比赛时间'))
  } else {
    callback()
  }
}
```

**建议**: 删除未使用的代码或补充 `end_time` 字段的表单验证

---

#### 5.2.2 DashboardView.vue - 使用模拟数据

**文件**: `views/dashboard/DashboardView.vue`  
**行号**: 139-154  
**问题**: 统计数据、待处理订单、待结算市场均为硬编码模拟数据

```typescript
// 模拟数据
const stats = reactive({
  totalUsers: 1234,         // 硬编码
  totalOrders: 5678,        // 硬编码
  activeMarkets: 42,        // 硬编码
  totalVolume: 1234567.89,  // 硬编码
})

const pendingOrders = ref([
  { id: 1001, user_id: 'user_001', amount: 100 },  // 硬编码
  { id: 1002, user_id: 'user_002', amount: 250 },
])
```

**建议**: 实现 Dashboard 统计 API 并替换模拟数据

---

#### 5.2.3 错误处理不一致

**问题**: 部分组件捕获异常后仅打印 `console.error`，未向用户反馈

```typescript
// UserListView.vue
} catch (e) {
  console.error(e)  // 用户无感知
}

// UserDetailView.vue
} catch (e) {
  ElMessage.error('加载用户信息失败')  // 正确做法
}
```

**建议**: 统一使用 `ElMessage.error()` 进行错误提示

---

#### 5.2.4 chartRange 监听无实际逻辑

**文件**: `views/dashboard/DashboardView.vue`  
**行号**: 227-229

```typescript
watch(chartRange, () => {
  // 重新加载数据
})
```

**建议**: 实现图表数据按时间范围切换的逻辑

---

### 5.3 类型安全问题 🟢 轻微

#### 5.3.1 User 类型中 status 为 string

**文件**: `types/user.ts`

```typescript
export interface User {
  status: string  // 应使用联合类型
}
```

**建议**:
```typescript
export interface User {
  status: 'active' | 'disabled'
}
```

---

## 6. 功能完善建议

### 6.1 高优先级 (P0)

| 编号 | 模块 | 建议 | 理由 |
|------|------|------|------|
| P0-1 | 仪表盘 | 实现统计 API 接口 | 当前使用模拟数据，无法反映真实业务数据 |
| P0-2 | 市场管理 | 修复语法错误 | 影响编译和运行 |
| P0-3 | 登录 | 修复 onMounted 缺失导入 | 影响自动跳转逻辑 |
| P0-4 | 市场详情 | 修复结算弹窗组件 | `el-course-radio` 不存在导致渲染失败 |

### 6.2 中优先级 (P1)

| 编号 | 模块 | 建议 | 理由 |
|------|------|------|------|
| P1-1 | 全局 | 统一错误处理 | 提升用户体验，避免静默失败 |
| P1-2 | 仪表盘 | 实现图表时间范围切换 | 完善数据分析功能 |
| P1-3 | 订单管理 | 增加日期范围筛选 | API 已支持，前端未实现 |
| P1-4 | 用户管理 | 增加用户订单历史 | 完善用户详情页功能 |
| P1-5 | 市场管理 | 增加批量操作 | 提升运营效率 |

### 6.3 低优先级 (P2)

| 编号 | 模块 | 建议 | 理由 |
|------|------|------|------|
| P2-1 | 全局 | 添加暗色主题 | 提升用户体验 |
| P2-2 | 全局 | 添加国际化支持 | 扩展性 |
| P2-3 | 审计日志 | 增加日期范围筛选 | API 已支持，前端未实现 |
| P2-4 | 市场管理 | 增加运动类型筛选 | API 已支持，前端未实现 |
| P2-5 | NBA 数据 | 添加文件上传导入 | 当前为空数组调用 |

---

## 7. API 接口文档

### 7.1 基础配置

```typescript
// 基础 URL
baseURL: '/api/v1'

// 超时时间
timeout: 30000

// 认证方式
Authorization: Bearer <token>
```

### 7.2 通用响应格式

```typescript
interface ApiResponse<T> {
  success: boolean
  data?: T
  error?: {
    code: string
    message: string
  }
}

interface PaginatedData<T> {
  items: T[]
  pagination: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
}
```

### 7.3 接口列表

#### 认证

| 方法 | 端点 | 描述 |
|------|------|------|
| POST | `/admin/auth/login` | 管理员登录 |

#### 用户管理

| 方法 | 端点 | 描述 |
|------|------|------|
| GET | `/admin/users` | 获取用户列表 |
| GET | `/admin/users/:id` | 获取用户详情 |
| PUT | `/admin/users/:id/status` | 更新用户状态 |
| PUT | `/admin/users/:id/blacklist` | 设置黑名单 |
| PUT | `/admin/users/:id/whitelist` | 设置白名单 |
| GET | `/admin/users/:id/stats` | 获取用户统计 |

#### 订单管理

| 方法 | 端点 | 描述 |
|------|------|------|
| GET | `/admin/orders` | 获取订单列表 |
| GET | `/admin/orders/:id` | 获取订单详情 |
| POST | `/admin/orders/:id/cancel` | 取消订单 |
| POST | `/admin/orders/:id/settle` | 结算订单 |

#### 市场管理

| 方法 | 端点 | 描述 |
|------|------|------|
| GET | `/admin/markets` | 获取市场列表 |
| GET | `/admin/markets/:id` | 获取市场详情 |
| POST | `/admin/markets` | 创建市场 |
| PUT | `/admin/markets/:id` | 更新市场 |
| POST | `/admin/markets/:id/deactivate` | 停用市场 |
| POST | `/admin/markets/:id/settle` | 结算市场 |
| POST | `/admin/markets/:id/settle-orders` | 结算市场及订单 |
| POST | `/admin/markets/:id/onchain-settle-retry` | 重试链上结算 |
| POST | `/admin/markets/:id/bind-onchain` | 绑定链上市场 |
| GET | `/admin/markets/binding-suggestions` | 获取绑定建议 |
| GET | `/admin/markets/inspect` | 检查市场 |

#### 轮播图

| 方法 | 端点 | 描述 |
|------|------|------|
| GET | `/admin/carousel` | 获取轮播图列表 |
| POST | `/admin/carousel` | 创建轮播图 |
| PUT | `/admin/carousel/:id` | 更新轮播图 |
| DELETE | `/admin/carousel/:id` | 删除轮播图 |

#### 链上操作

| 方法 | 端点 | 描述 |
|------|------|------|
| POST | `/admin/onchain/markets` | 创建链上市场 |
| PUT | `/admin/onchain/markets/:id/status` | 更新链上市场状态 |
| POST | `/admin/onchain/markets/:id/cancel` | 取消链上市场 |
| POST | `/admin/onchain/markets/:id/settle` | 结算链上市场 |
| POST | `/admin/onchain/markets/:id/withdraw-fee` | 提取平台费用 |
| POST | `/admin/onchain/nba/create-bind` | 创建并绑定 NBA 市场 |

#### NBA 数据

| 方法 | 端点 | 描述 |
|------|------|------|
| POST | `/admin/nba/teams/import` | 导入球队 |
| POST | `/admin/nba/players/import` | 导入球员 |
| POST | `/admin/nba/stats/import` | 导入统计 |
| POST | `/admin/nba/simulate` | 模拟市场 |
| GET | `/admin/nba/resolve-teams` | 解析球队 |

#### 系统维护

| 方法 | 端点 | 描述 |
|------|------|------|
| POST | `/admin/maintenance/dedupe` | 市场去重 |

#### 审计日志

| 方法 | 端点 | 描述 |
|------|------|------|
| GET | `/admin/audit` | 获取审计日志 |

---

## 8. 数据类型定义

### 8.1 User

```typescript
interface User {
  id: number
  address: string                    // 钱包地址
  status: 'active' | 'disabled'
  is_blacklisted: boolean
  is_whitelisted: boolean
  balance: number
  created_at: string
  updated_at: string
}
```

### 8.2 Order

```typescript
interface Order {
  id: number
  user_id: number
  market_id: number
  side: 'home' | 'away'
  amount: number
  odds: number                       // 基点 (bps)
  status: 'pending' | 'matched' | 'settled' | 'cancelled'
  result: 'win' | 'lose' | null
  payout: number | null
  created_at: string
  updated_at: string
}
```

### 8.3 Market

```typescript
interface Market {
  id: number
  market_id: number
  sport: string
  home_team: string
  away_team: string
  home_score: number
  away_score: number
  odds_home_bps: number              // 主队初始赔率 (基点)
  odds_away_bps: number              // 客队初始赔率 (基点)
  live_odds_home_bps: number         // 主队实时赔率 (基点)
  live_odds_away_bps: number         // 客队实时赔率 (基点)
  status: 'pending' | 'active' | 'settled' | 'cancelled'
  game_time: string
  onchain_market_id: string | null   // 链上市场 ID
  created_at: string
  updated_at: string
}
```

### 8.4 CarouselItem

```typescript
interface CarouselItem {
  id: string
  title: string
  image_url: string
  link_url: string
  sort_order: number
  is_active: boolean
  created_at: string
  updated_at: string
}
```

### 8.5 AuditLog

```typescript
interface AuditLog {
  id: number
  actor_id: number                   // 操作者 ID
  action: string                     // 操作类型
  resource: string                   // 资源类型
  resource_id: number | null         // 资源 ID
  payload: unknown                   // 操作详情
  created_at: string
}
```

---

## 9. 安全性分析

### 9.1 当前安全机制

| 机制 | 实现 | 状态 |
|------|------|------|
| 路由守卫 | `router.beforeEach` | ✅ 已实现 |
| Token 存储 | localStorage | ⚠️ 存在 XSS 风险 |
| 请求拦截 | Axios interceptor | ✅ 已实现 |
| 401 处理 | 自动登出并跳转 | ✅ 已实现 |
| 403 处理 | 显示权限错误 | ✅ 已实现 |

### 9.2 安全建议

1. **Token 存储改进**: 考虑使用 HttpOnly Cookie 替代 localStorage
2. **刷新 Token**: 实现 Token 刷新机制，避免长时间会话
3. **CSRF 防护**: 添加 CSRF Token
4. **输入验证**: 前端表单验证已实现，后端需确保二次验证
5. **敏感操作确认**: 删除、结算等操作已有 ElMessageBox 确认

---

## 10. 优化建议

### 10.1 性能优化

1. **路由懒加载**: ✅ 已实现动态 import
2. **图表延迟加载**: 考虑首屏不加载图表，滚动到可视区域再加载
3. **分页数据缓存**: 使用 Vue Query 或 Pinia 缓存列表数据

### 10.2 代码质量

1. **统一 API 调用格式**: 部分文件使用 `get/post`，部分直接使用 `api`
2. **抽取公共 Composables**: 
   - `usePagination` - 分页逻辑
   - `useSearch` - 搜索表单逻辑
   - `useConfirm` - 确认弹窗逻辑
3. **统一日期格式化**: 多处重复定义 `formatDate`，应抽取为工具函数

### 10.3 用户体验

1. **加载状态优化**: 表格加载时显示骨架屏
2. **空状态优化**: 统一空数据展示组件
3. **操作反馈**: 所有异步操作添加 loading 状态
4. **快捷键支持**: 表格支持键盘导航

---

## 附录 A：文件修复清单

| 文件 | 问题类型 | 修复内容 |
|------|----------|----------|
| `MarketListView.vue` | 语法错误 | 删除行 93 重复的 `markets` 声明，删除行 105 重复的 `try` |
| `MarketDetailView.vue` | 语法错误 | 删除行 45 多余的 `</el-row>`，将 `el-course-radio` 改为 `el-radio` |
| `LoginView.vue` | 语法错误 | 删除行 99-100 多余的括号，添加 `onMounted` 导入 |
| `MarketFormView.vue` | 代码清理 | 删除未使用的 `checkEndTime` 函数 |

---

## 附录 B：后端 API 路由映射

后端 Rust 服务（基于 Actix-web）提供以下管理端路由：

| 前端路径 | 后端文件 | 主要函数 |
|----------|----------|----------|
| `/admin/auth/*` | `admin_auth.rs` | login |
| `/admin/users/*` | `admin_users.rs` | list_users, get_user_detail, update_user_status, set_blacklist, set_whitelist, get_user_stats |
| `/admin/orders/*` | `admin_orders.rs` | list_orders, get_order_detail, cancel_order, settle_order |
| `/admin/markets/*` | `admin_markets.rs` | list_markets, get_market_detail, create_market, update_market, deactivate_market, settle_market, bind_onchain |
| `/admin/carousel/*` | `admin_carousel.rs` | CRUD 操作 |
| `/admin/onchain/*` | `admin_onchain.rs` | 链上操作 |
| `/admin/nba/*` | `admin_nba.rs` | 数据导入、模拟 |
| `/admin/maintenance/*` | `admin_maintenance.rs` | dedupe |
| `/admin/audit/*` | `admin_audit.rs` | get_audit_logs |

---

*文档完结*
