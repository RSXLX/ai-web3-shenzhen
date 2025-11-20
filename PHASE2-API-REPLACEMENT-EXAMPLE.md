# Phase 2.4: API调用替换示例

本文档展示如何在`app/admin/markets/page.tsx`中替换API调用。

---

## 步骤1: 添加导入

在文件顶部添加新的API导入:

```typescript
// 在现有导入后添加
import { adminApi, MarketStatus, SettlementResult } from '@/lib/api';
```

完整的导入部分应该是:

```typescript
'use client';
import React from 'react';
import { useEffect, useState } from 'react';
import { Table } from 'antd';
import PageHeader from '@/components/admin/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { useSimpleTranslation } from '@/lib/i18n-simple';
import { getActivePublicClient, getPredictionMarketContract, predictionMarketAbi, getWalletClient } from '@/lib/web3';
import { getEnvAddresses } from '@/lib/evm';
import { decodeEventLog, decodeErrorResult } from 'viem';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
// ✅ 新增导入
import { adminApi, MarketStatus, SettlementResult } from '@/lib/api';
```

---

## 步骤2: 替换load()函数 (行75-105)

**旧代码**:
```typescript
const load = async () => {
  setLoading(true);
  setError(null);
  try {
    const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null;
    const params = new URLSearchParams();
    params.set('page', String(page));
    params.set('limit', String(pageSize));
    if (statusFilter) params.set('status', statusFilter);
    if (qFilter.trim()) params.set('q', qFilter.trim());
    const resp = await fetch(`/api/admin/markets${params.toString() ? `?${params.toString()}` : ''}`, { headers: token ? { authorization: `Bearer ${token}` } : undefined });
    const data = await resp.json();
    const list = (data?.data?.items || []) as any[];
    setItems(list.map((x) => ({
      id: Number(x.id),
      market_id: Number(x.market_id),
      title: String(x.title || ''),
      status: String(x.status || ''),
      option_a: String(x.option_a || ''),
      option_b: String(x.option_b || ''),
      start_time: x.start_time,
      end_time: x.end_time,
      odds_home_bps: x.odds_home_bps ?? null,
      odds_away_bps: x.odds_away_bps ?? null,
    })));
  } catch (e: any) {
    setError(String(e?.message || e));
  } finally {
    setLoading(false);
  }
};
```

**新代码**:
```typescript
const load = async () => {
  setLoading(true);
  setError(null);
  try {
    // ✅ 使用新的API客户端
    const response = await adminApi.markets.list({
      page: page,
      page_size: pageSize,
      status: statusFilter,
      search: qFilter.trim() || undefined,
    });

    const list = (response?.data?.items || response?.data || []) as any[];
    setItems(list.map((x) => ({
      id: Number(x.id),
      market_id: Number(x.market_id),
      title: String(x.title || ''),
      status: String(x.status || ''),
      option_a: String(x.option_a || ''),
      option_b: String(x.option_b || ''),
      start_time: x.start_time,
      end_time: x.end_time,
      odds_home_bps: x.odds_home_bps ?? null,
      odds_away_bps: x.odds_away_bps ?? null,
    })));
  } catch (e: any) {
    setError(String(e?.message || e));
  } finally {
    setLoading(false);
  }
};
```

---

## 步骤3: 替换onCreate()函数 (行109-133)

**旧代码**:
```typescript
const onCreate = async (e: React.FormEvent) => {
  e.preventDefault();
  setError(null);
  try {
    const payload = {
      market_id: Number(createForm.market_id),
      title: createForm.title,
      option_a: createForm.option_a,
      option_b: createForm.option_b,
      start_time: new Date(createForm.start_time).toISOString(),
      end_time: new Date(createForm.end_time).toISOString(),
      status: createForm.status,
      odds_home_bps: createForm.odds_home_bps ? Number(createForm.odds_home_bps) : undefined,
      odds_away_bps: createForm.odds_away_bps ? Number(createForm.odds_away_bps) : undefined,
    };
    const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null;
    const resp = await fetch('/api/admin/markets', { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(payload) });
    const data = await resp.json();
    if (!resp.ok || !data?.success) { throw new Error(data?.error?.message || t('admin.markets.create_failed')); }
    setShowCreate(false);
    await load();
  } catch (e: any) {
    setError(String(e?.message || e));
  }
};
```

**新代码**:
```typescript
const onCreate = async (e: React.FormEvent) => {
  e.preventDefault();
  setError(null);
  try {
    const payload = {
      market_id: Number(createForm.market_id),
      title: createForm.title,
      option_a: createForm.option_a,
      option_b: createForm.option_b,
      start_time: new Date(createForm.start_time).toISOString(),
      end_time: new Date(createForm.end_time).toISOString(),
      status: createForm.status,
      odds_home_bps: createForm.odds_home_bps ? Number(createForm.odds_home_bps) : undefined,
      odds_away_bps: createForm.odds_away_bps ? Number(createForm.odds_away_bps) : undefined,
    };

    // ✅ 使用新的API客户端
    await adminApi.markets.create(payload);
    setShowCreate(false);
    await load();
  } catch (e: any) {
    setError(String(e?.message || e));
  }
};
```

---

## 步骤4: 替换onDeactivate()函数 (行135-142)

**旧代码**:
```typescript
const onDeactivate = async (id: number) => {
  setError(null);
  const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null;
  const resp = await fetch(`/api/admin/markets/${id}/deactivate`, { method: 'POST', headers: token ? { authorization: `Bearer ${token}` } : undefined });
  const data = await resp.json();
  if (!resp.ok || !data?.success) { setError(data?.error?.message || t('admin.markets.deactivate_failed')); return; }
  await load();
};
```

**新代码**:
```typescript
const onDeactivate = async (id: number) => {
  setError(null);
  try {
    // ✅ 使用新的API客户端
    await adminApi.markets.deactivate(id);
    await load();
  } catch (e: any) {
    setError(String(e?.message || e) || t('admin.markets.deactivate_failed'));
  }
};
```

---

## 步骤5: 替换onSettle()函数 (行144-151)

**旧代码**:
```typescript
const onSettle = async (id: number, winningOption: number) => {
  setError(null);
  const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null;
  const resp = await fetch(`/api/admin/markets/${id}/settle`, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ winning_option: winningOption }) });
  const data = await resp.json();
  if (!resp.ok || !data?.success) { setError(data?.error?.message || t('admin.markets.settle_failed')); return; }
  await load();
};
```

**新代码**:
```typescript
const onSettle = async (id: number, winningOption: number) => {
  setError(null);
  try {
    // ✅ 使用新的API客户端
    await adminApi.markets.settle(id, { result: winningOption });
    await load();
  } catch (e: any) {
    setError(String(e?.message || e) || t('admin.markets.settle_failed'));
  }
};
```

---

## 步骤6: 替换onChainCreate()函数 (行153-169)

**旧代码**:
```typescript
const onChainCreate = async (e: React.FormEvent) => {
  e.preventDefault();
  setChainBusy(true);
  setError(null);
  try {
    const startSec = Math.floor(new Date(chainCreateForm.start_time).getTime() / 1000);
    const endSec = Math.floor(new Date(chainCreateForm.end_time).getTime() / 1000);
    const resp = await fetch('/api/admin/markets/create_onchain', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: chainCreateForm.title, optionA: chainCreateForm.optionA, optionB: chainCreateForm.optionB, startTime: startSec, endTime: endSec }) });
    const data = await resp.json();
    if (!resp.ok || !data?.success) throw new Error(data?.error?.message || t('admin.markets.onchain_create_failed'));
    setChainCreateForm({ title: '', optionA: '', optionB: '', start_time: '', end_time: '' });
  } catch (e: any) {
    setError(String(e?.message || e));
  } finally {
    setChainBusy(false);
  }
};
```

**新代码**:
```typescript
const onChainCreate = async (e: React.FormEvent) => {
  e.preventDefault();
  setChainBusy(true);
  setError(null);
  try {
    const startSec = Math.floor(new Date(chainCreateForm.start_time).getTime() / 1000);
    const endSec = Math.floor(new Date(chainCreateForm.end_time).getTime() / 1000);

    // ✅ 使用新的API客户端,传入合约地址
    await adminApi.onchain.createMarket({
      title: chainCreateForm.title,
      option_a: chainCreateForm.optionA,
      option_b: chainCreateForm.optionB,
      start_time: startSec,
      end_time: endSec,
      contract_address: getEnvAddresses().market as string,
    });

    setChainCreateForm({ title: '', optionA: '', optionB: '', start_time: '', end_time: '' });
  } catch (e: any) {
    setError(String(e?.message || e));
  } finally {
    setChainBusy(false);
  }
};
```

---

## 步骤7: 替换onChainUpdateStatus()函数 (行171-185)

**旧代码**:
```typescript
const onChainUpdateStatus = async () => {
  setChainBusy(true);
  setError(null);
  try {
    const marketId = BigInt(chainOps.market_id || '0');
    const statusMap: Record<string, number> = { pending: 0, active: 1, settled: 2, cancelled: 3 };
    const resp = await fetch('/api/admin/markets/update_status_onchain', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ marketId: Number(marketId), newStatus: statusMap[chainOps.new_status] }) });
    const data = await resp.json();
    if (!resp.ok || !data?.success) throw new Error(data?.error?.message || t('admin.markets.onchain_update_failed'));
  } catch (e: any) {
    setError(String(e?.message || e));
  } finally {
    setChainBusy(false);
  }
};
```

**新代码**:
```typescript
const onChainUpdateStatus = async () => {
  setChainBusy(true);
  setError(null);
  try {
    const marketId = Number(chainOps.market_id || '0');

    // ✅ 使用枚举代替statusMap
    const statusMap: Record<string, MarketStatus> = {
      pending: MarketStatus.Pending,
      active: MarketStatus.Active,
      settled: MarketStatus.Settled,
      cancelled: MarketStatus.Cancelled,
    };

    // ✅ 使用新的API客户端
    await adminApi.onchain.updateMarketStatus(marketId, {
      new_status: statusMap[chainOps.new_status],
      contract_address: getEnvAddresses().market as string,
    });
  } catch (e: any) {
    setError(String(e?.message || e));
  } finally {
    setChainBusy(false);
  }
};
```

---

## 步骤8: 替换onChainSettle()函数 (行187-201)

**注意**: 后端目前没有独立的settle链上API,使用的是`settle_market`数据库操作。
需要确认后端是否有对应的链上settle端点。

**旧代码**:
```typescript
const onChainSettle = async () => {
  setChainBusy(true);
  setError(null);
  try {
    const marketId = BigInt(chainOps.market_id || '0');
    const resultMap: Record<string, number> = { A: 1, B: 2, draw: 3 };
    const resp = await fetch('/api/admin/markets/settle_onchain', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ marketId: Number(marketId), result: resultMap[chainOps.settle_result] }) });
    const data = await resp.json();
    if (!resp.ok || !data?.success) throw new Error(data?.error?.message || t('admin.markets.onchain_settle_failed'));
  } catch (e: any) {
    setError(String(e?.message || e));
  } finally {
    setChainBusy(false);
  }
};
```

**新代码** (假设后端有settle端点,否则需要后端补充):
```typescript
const onChainSettle = async () => {
  setChainBusy(true);
  setError(null);
  try {
    const marketId = Number(chainOps.market_id || '0');

    // ✅ 使用枚举代替resultMap
    const resultMap: Record<string, SettlementResult> = {
      A: SettlementResult.OptionA,
      B: SettlementResult.OptionB,
      draw: SettlementResult.Draw,
    };

    // ⚠️ 注意: 这里需要后端提供settle链上API
    // 当前后端admin_onchain.rs没有settle端点,可能需要添加
    // 或者使用现有的settle端点(数据库操作)
    await adminApi.markets.settle(marketId, { result: resultMap[chainOps.settle_result] });
  } catch (e: any) {
    setError(String(e?.message || e));
  } finally {
    setChainBusy(false);
  }
};
```

---

## 步骤9: 替换onChainWithdrawFee()函数 (行203-216)

**旧代码**:
```typescript
const onChainWithdrawFee = async () => {
  setChainBusy(true);
  setError(null);
  try {
    const marketId = BigInt(chainOps.withdraw_market_id || '0');
    const resp = await fetch('/api/admin/markets/withdraw_fee_onchain', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ marketId: Number(marketId) }) });
    const data = await resp.json();
    if (!resp.ok || !data?.success) throw new Error(data?.error?.message || t('admin.markets.withdraw_fee_failed'));
  } catch (e: any) {
    setError(String(e?.message || e));
  } finally {
    setChainBusy(false);
  }
};
```

**新代码**:
```typescript
const onChainWithdrawFee = async () => {
  setChainBusy(true);
  setError(null);
  try {
    const marketId = Number(chainOps.withdraw_market_id || '0');

    // ✅ 使用新的API客户端
    await adminApi.onchain.withdrawPlatformFee(marketId, {
      contract_address: getEnvAddresses().market as string,
    });
  } catch (e: any) {
    setError(String(e?.message || e));
  } finally {
    setChainBusy(false);
  }
};
```

---

## 步骤10: 替换onBindOnchain()函数 (行218-240)

**旧代码**:
```typescript
const onBindOnchain = async () => {
  setChainBusy(true);
  setError(null);
  try {
    const localId = Number(chainOps.bind_local_id || '0');
    const onchainId = Number(chainOps.bind_onchain_market_id || '0');
    const address = chainOps.bind_contract_address || (getEnvAddresses().market as any);
    if (!localId || !onchainId || !address) throw new Error(t('admin.markets.bind_params_incomplete'));
    const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null;
    const resp = await fetch(`/api/admin/markets/${localId}/bind_onchain`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ onchain_market_id: onchainId, contract_address: address, state: 1 })
    });
    const data = await resp.json();
    if (!resp.ok || !data?.success) throw new Error(data?.error?.message || t('admin.markets.bind_failed'));
    await load();
  } catch (e: any) {
    setError(String(e?.message || e));
  } finally {
    setChainBusy(false);
  }
};
```

**新代码**:
```typescript
const onBindOnchain = async () => {
  setChainBusy(true);
  setError(null);
  try {
    const localId = Number(chainOps.bind_local_id || '0');
    const onchainId = Number(chainOps.bind_onchain_market_id || '0');
    const address = chainOps.bind_contract_address || (getEnvAddresses().market as string);

    if (!localId || !onchainId || !address) {
      throw new Error(t('admin.markets.bind_params_incomplete'));
    }

    // ✅ 使用新的API客户端
    await adminApi.markets.bindOnchain(localId, {
      onchain_market_id: onchainId,
      contract_address: address,
    });

    await load();
  } catch (e: any) {
    setError(String(e?.message || e));
  } finally {
    setChainBusy(false);
  }
};
```

---

## 总结

### 主要变化

1. **添加导入**: `import { adminApi, MarketStatus, SettlementResult } from '@/lib/api';`

2. **删除token处理**: 所有手动获取和传递token的代码都可以删除

3. **简化API调用**:
   - 旧: `fetch(url, { method, headers, body }) → resp.json() → 检查success`
   - 新: `adminApi.xxx.yyy(params)` - 自动处理一切

4. **使用枚举**: 用`MarketStatus`和`SettlementResult`枚举代替数字映射

5. **统一错误处理**: 所有API调用都自动抛出友好错误消息

### 需要注意

1. **合约地址**: 所有链上操作都需要传入`contract_address: getEnvAddresses().market`

2. **Settle端点**: 当前后端可能缺少链上settle端点,需要确认或补充

3. **响应格式**: 新API直接返回数据,不需要检查`success`字段

---

**下一步**: 应用这些修改到实际文件中
