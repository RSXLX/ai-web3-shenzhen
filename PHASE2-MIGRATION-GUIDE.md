# Phase 2: 前端API清理 - 迁移指南

> **目标**: 删除前端的API Routes,改用后端API直接调用
> **状态**: 🔄 进行中
> **分支**: `refactor/frontend-backend-separation`

---

## 📋 迁移总览

### 已完成
- ✅ 创建统一API客户端 (`lib/api/client.ts`)
- ✅ 创建TypeScript类型定义 (`lib/api/types.ts`)
- ✅ 创建管理端API封装 (`lib/api/admin.ts`)
- ✅ 创建模块入口 (`lib/api/index.ts`)

### 待完成
- ⏳ 替换前端页面的API调用
- ⏳ 删除23+个API Routes
- ⏳ 验收测试

---

## 🔄 API调用迁移

### 新API使用方式

**导入新的API模块**:
```typescript
// 方式1: 使用adminApi对象
import { adminApi } from '@/lib/api';

// 方式2: 直接导入函数
import { createMarketOnchain, updateMarketStatusOnchain } from '@/lib/api/admin';

// 方式3: 导入类型
import type { CreateMarketOnchainRequest, MarketStatus } from '@/lib/api/types';
```

---

## 📝 具体迁移示例

### 1. 创建链上市场

**旧代码** (`app/admin/markets/page.tsx:160`):
```typescript
const resp = await fetch('/api/admin/markets/create_onchain', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({
    title: chainCreateForm.title,
    optionA: chainCreateForm.optionA,
    optionB: chainCreateForm.optionB,
    startTime: startSec,
    endTime: endSec
  })
});
const data = await resp.json();
if (!resp.ok || !data?.success) throw new Error(data?.error?.message);
```

**新代码**:
```typescript
import { adminApi } from '@/lib/api';
import { getEnvAddresses } from '@/lib/evm';

const response = await adminApi.onchain.createMarket({
  title: chainCreateForm.title,
  option_a: chainCreateForm.optionA,
  option_b: chainCreateForm.optionB,
  start_time: startSec,
  end_time: endSec,
  contract_address: getEnvAddresses().market // 需要添加合约地址
});

// response 已经是解析后的对象,包含:
// { success: boolean, tx_hash: string, market_id: number, ... }
```

---

### 2. 更新市场状态

**旧代码** (`app/admin/markets/page.tsx:177`):
```typescript
const statusMap: Record<string, number> = { pending: 0, active: 1, settled: 2, cancelled: 3 };
const resp = await fetch('/api/admin/markets/update_status_onchain', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({
    marketId: Number(marketId),
    newStatus: statusMap[chainOps.new_status]
  })
});
```

**新代码**:
```typescript
import { adminApi, MarketStatus } from '@/lib/api';
import { getEnvAddresses } from '@/lib/evm';

// 使用枚举代替statusMap
const statusMap: Record<string, MarketStatus> = {
  pending: MarketStatus.Pending,
  active: MarketStatus.Active,
  cancelled: MarketStatus.Cancelled,
  settled: MarketStatus.Settled
};

const response = await adminApi.onchain.updateMarketStatus(
  Number(marketId),
  {
    new_status: statusMap[chainOps.new_status],
    contract_address: getEnvAddresses().market
  }
);
```

---

### 3. 结算市场

**旧代码** (`app/admin/markets/page.tsx:193`):
```typescript
const resultMap: Record<string, number> = { A: 1, B: 2, draw: 3 };
const resp = await fetch('/api/admin/markets/settle_onchain', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({
    marketId: Number(marketId),
    result: resultMap[chainOps.settle_result]
  })
});
```

**新代码**:
```typescript
import { adminApi, SettlementResult } from '@/lib/api';
import { getEnvAddresses } from '@/lib/evm';

// 使用枚举代替resultMap
const resultMap: Record<string, SettlementResult> = {
  A: SettlementResult.OptionA,
  B: SettlementResult.OptionB,
  draw: SettlementResult.Draw
};

// 注意: 后端settle端点名称是cancelMarket,实际应该调用结算API
// 这里需要检查后端是否有独立的settle端点
const response = await adminApi.markets.settle(
  Number(marketId),
  { result: resultMap[chainOps.settle_result] }
);
```

---

### 4. 提取平台费用

**旧代码** (`app/admin/markets/page.tsx:208`):
```typescript
const resp = await fetch('/api/admin/markets/withdraw_fee_onchain', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ marketId: Number(marketId) })
});
```

**新代码**:
```typescript
import { adminApi } from '@/lib/api';
import { getEnvAddresses } from '@/lib/evm';

const response = await adminApi.onchain.withdrawPlatformFee(
  Number(marketId),
  { contract_address: getEnvAddresses().market }
);
```

---

### 5. 绑定链上市场

**旧代码** (`app/admin/markets/page.tsx:227`):
```typescript
const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null;
const resp = await fetch(`/api/admin/markets/${localId}/bind_onchain`, {
  method: 'POST',
  headers: {
    'content-type': 'application/json',
    ...(token ? { authorization: `Bearer ${token}` } : {})
  },
  body: JSON.stringify({
    onchain_market_id: onchainId,
    contract_address: address,
    state: 1
  })
});
```

**新代码**:
```typescript
import { adminApi } from '@/lib/api';

// client.ts自动处理JWT token,无需手动添加
const response = await adminApi.markets.bindOnchain(
  localId,
  {
    onchain_market_id: onchainId,
    contract_address: address
  }
);
```

---

### 6. 获取市场列表

**旧代码** (`app/admin/markets/page.tsx:85`):
```typescript
const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null;
const params = new URLSearchParams();
params.set('page', String(page));
params.set('limit', String(pageSize));
if (statusFilter) params.set('status', statusFilter);
if (qFilter.trim()) params.set('q', qFilter.trim());
const resp = await fetch(`/api/admin/markets?${params.toString()}`, {
  headers: token ? { authorization: `Bearer ${token}` } : undefined
});
const data = await resp.json();
const list = (data?.data?.items || []) as any[];
```

**新代码**:
```typescript
import { adminApi } from '@/lib/api';

const response = await adminApi.markets.list({
  page: page,
  page_size: pageSize,
  status: statusFilter,
  search: qFilter.trim() || undefined
});

const list = response.data || [];
```

---

### 7. 创建市场(数据库)

**旧代码** (`app/admin/markets/page.tsx:125`):
```typescript
const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null;
const resp = await fetch('/api/admin/markets', {
  method: 'POST',
  headers: {
    'content-type': 'application/json',
    ...(token ? { authorization: `Bearer ${token}` } : {})
  },
  body: JSON.stringify(payload)
});
const data = await resp.json();
if (!resp.ok || !data?.success) throw new Error(data?.error?.message);
```

**新代码**:
```typescript
import { adminApi } from '@/lib/api';

const market = await adminApi.markets.create(payload);
// 自动错误处理,失败会抛出异常
```

---

### 8. 停用市场

**旧代码** (`app/admin/markets/page.tsx:138`):
```typescript
const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null;
const resp = await fetch(`/api/admin/markets/${id}/deactivate`, {
  method: 'POST',
  headers: token ? { authorization: `Bearer ${token}` } : undefined
});
const data = await resp.json();
if (!resp.ok || !data?.success) {
  setError(data?.error?.message);
  return;
}
```

**新代码**:
```typescript
import { adminApi } from '@/lib/api';

try {
  await adminApi.markets.deactivate(id);
  await load(); // 成功后刷新列表
} catch (error: any) {
  setError(error.message);
}
```

---

## 🗑️ 需要删除的API Routes

### 链上操作相关 (5个目录)
```
fronted/app/api/admin/markets/create_onchain/
fronted/app/api/admin/markets/update_status_onchain/
fronted/app/api/admin/markets/settle_onchain/
fronted/app/api/admin/markets/withdraw_fee_onchain/
fronted/app/api/admin/markets/[id]/bind_onchain/
```

### 删除命令
```bash
cd KM-main/fronted/app/api/admin/markets

# 删除链上操作API Routes
rm -rf create_onchain
rm -rf update_status_onchain
rm -rf settle_onchain
rm -rf withdraw_fee_onchain
rm -rf [id]/bind_onchain

# 如果[id]目录下没有其他文件,可以考虑删除整个[id]目录
# 需要先检查: ls -la [id]/
```

---

## ⚠️ 关键注意事项

### 1. 合约地址配置
所有链上操作都需要提供`contract_address`参数。建议统一从环境配置获取:

```typescript
import { getEnvAddresses } from '@/lib/evm';

const contractAddress = getEnvAddresses().market;
```

### 2. JWT Token自动处理
新的API客户端会自动处理JWT token:
- 优先从cookie获取(后端设置)
- 其次从localStorage/sessionStorage获取
- 自动添加到Authorization header

**无需手动处理token**,删除所有手动获取token的代码:
```typescript
// ❌ 删除这种代码
const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null;
headers: token ? { authorization: `Bearer ${token}` } : undefined
```

### 3. 错误处理
新API客户端统一错误处理:
- 401错误: 自动清除无效token,抛出"未授权访问"
- 403错误: 抛出"无权限执行此操作"
- 404错误: 抛出"请求的资源不存在"
- 500+错误: 抛出"服务器错误"

使用try-catch捕获错误:
```typescript
try {
  const response = await adminApi.onchain.createMarket(data);
  // 成功处理
} catch (error: any) {
  setError(error.message); // 已经是友好的错误消息
}
```

### 4. 响应格式
旧API Routes返回格式:
```json
{
  "success": true,
  "data": { ... },
  "error": { "message": "..." }
}
```

新后端API直接返回数据或错误:
```json
// 成功
{
  "success": true,
  "tx_hash": "0x...",
  "market_id": 123
}

// 失败(HTTP状态码4xx/5xx + 错误消息)
{
  "error": "错误描述"
}
```

---

## 📂 需要修改的前端文件

### 主要文件
1. `app/admin/markets/page.tsx` - 市场管理页面
   - 创建链上市场
   - 更新市场状态
   - 结算市场
   - 提取平台费用
   - 绑定链上市场
   - 获取市场列表
   - 停用市场

2. `app/admin/orders/page.tsx` - 订单管理页面(如有链上操作)

3. `app/admin/users/page.tsx` - 用户管理页面(如有)

### 检查步骤
```bash
# 搜索所有调用旧API Routes的地方
cd KM-main/fronted
grep -r "/api/admin/markets/.*onchain" app/admin/ --include="*.tsx" --include="*.ts"
grep -r "/api/admin/markets/.*bind_onchain" app/admin/ --include="*.tsx" --include="*.ts"
```

---

## ✅ 验收标准

### 代码层面
- [ ] 所有前端页面改用新的adminApi
- [ ] 删除所有链上操作相关的API Routes(5个目录)
- [ ] 删除所有手动处理JWT token的代码
- [ ] 前端编译通过: `npm run build`
- [ ] 无TypeScript类型错误
- [ ] ESLint检查通过: `npm run lint`

### 功能层面
- [ ] 管理员登录正常
- [ ] 创建链上市场功能正常
- [ ] 更新市场状态功能正常
- [ ] 结算市场功能正常
- [ ] 提取平台费用功能正常
- [ ] 绑定链上市场功能正常
- [ ] 市场列表获取正常
- [ ] 所有管理端功能无回归问题

### 网络层面
- [ ] 浏览器DevTools Network面板检查:
  - 所有管理端API请求直达后端 `http://localhost:8080/api/v1/admin/...`
  - 无404错误(旧API Routes已删除)
  - 无CORS错误
  - JWT token正确传递

---

## 🚀 下一步

Phase 2完成后:
- **Phase 3**: 环境变量迁移
  - 前端删除所有私钥配置
  - 后端确认ADMIN_PRIVATE_KEY配置
  - 更新部署文档

---

**创建时间**: 2025-11-20
**状态**: 🔄 迁移进行中
