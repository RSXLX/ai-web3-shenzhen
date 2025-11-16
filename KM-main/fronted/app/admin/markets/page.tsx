'use client';
import React from 'react';
import { useEffect, useState } from 'react';
import { Table } from 'antd';
import PageHeader from '@/components/admin/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

type MarketItem = {
  id: number;
  market_id: number;
  title: string;
  status: string;
  option_a: string;
  option_b: string;
  start_time?: string;
  end_time?: string;
  odds_home_bps?: number | null;
  odds_away_bps?: number | null;
};

export default function AdminMarketsPage() {
  const [items, setItems] = useState<MarketItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [statusFilter, setStatusFilter] = useState<string | undefined>(undefined);
  const [qFilter, setQFilter] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({
    market_id: '',
    title: '',
    option_a: '',
    option_b: '',
    start_time: '',
    end_time: '',
    status: 'pending',
    odds_home_bps: '',
    odds_away_bps: '',
  });

  const [chainCreateForm, setChainCreateForm] = useState({
    title: '',
    optionA: '',
    optionB: '',
    start_time: '',
    end_time: ''
  });
  const [chainOps, setChainOps] = useState({
    market_id: '',
    new_status: 'active',
    settle_result: 'A',
    withdraw_market_id: '',
    bind_local_id: '',
    bind_onchain_market_id: '',
    bind_contract_address: ''
  });
  const [chainBusy, setChainBusy] = useState(false);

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

  useEffect(() => { load(); }, [page, pageSize, statusFilter, qFilter]);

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
      if (!resp.ok || !data?.success) { throw new Error(data?.error?.message || '创建失败'); }
      setShowCreate(false);
      await load();
    } catch (e: any) {
      setError(String(e?.message || e));
    }
  };

  const onDeactivate = async (id: number) => {
    setError(null);
    const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null;
    const resp = await fetch(`/api/admin/markets/${id}/deactivate`, { method: 'POST', headers: token ? { authorization: `Bearer ${token}` } : undefined });
    const data = await resp.json();
    if (!resp.ok || !data?.success) { setError(data?.error?.message || '下架失败'); return; }
    await load();
  };

  const onSettle = async (id: number, winningOption: number) => {
    setError(null);
    const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null;
    const resp = await fetch(`/api/admin/markets/${id}/settle`, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ winning_option: winningOption }) });
    const data = await resp.json();
    if (!resp.ok || !data?.success) { setError(data?.error?.message || '结算失败'); return; }
    await load();
  };

  const onChainCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setChainBusy(true);
    setError(null);
    try {
      const startSec = Math.floor(new Date(chainCreateForm.start_time).getTime() / 1000);
      const endSec = Math.floor(new Date(chainCreateForm.end_time).getTime() / 1000);
      const { createMarketOnChain } = await import('@/lib/evm');
      await createMarketOnChain({ title: chainCreateForm.title, description: '', optionA: chainCreateForm.optionA, optionB: chainCreateForm.optionB, startTime: startSec, endTime: endSec });
      setChainCreateForm({ title: '', optionA: '', optionB: '', start_time: '', end_time: '' });
    } catch (e: any) {
      setError(String(e?.message || e));
    } finally {
      setChainBusy(false);
    }
  };

  const onChainUpdateStatus = async () => {
    setChainBusy(true);
    setError(null);
    try {
      const marketId = BigInt(chainOps.market_id || '0');
      const statusMap: Record<string, number> = { pending: 0, active: 1, settled: 2, cancelled: 3 };
      const { updateMarketStatusOnChain } = await import('@/lib/evm');
      await updateMarketStatusOnChain(marketId, statusMap[chainOps.new_status]);
    } catch (e: any) {
      setError(String(e?.message || e));
    } finally {
      setChainBusy(false);
    }
  };

  const onChainSettle = async () => {
    setChainBusy(true);
    setError(null);
    try {
      const marketId = BigInt(chainOps.market_id || '0');
      const resultMap: Record<string, number> = { A: 1, B: 2, draw: 3 };
      const { settleMarketOnChain } = await import('@/lib/evm');
      await settleMarketOnChain(marketId, resultMap[chainOps.settle_result]);
    } catch (e: any) {
      setError(String(e?.message || e));
    } finally {
      setChainBusy(false);
    }
  };

  const onChainWithdrawFee = async () => {
    setChainBusy(true);
    setError(null);
    try {
      const marketId = BigInt(chainOps.withdraw_market_id || '0');
      const { withdrawPlatformFeeOnChain } = await import('@/lib/evm');
      await withdrawPlatformFeeOnChain(marketId);
    } catch (e: any) {
      setError(String(e?.message || e));
    } finally {
      setChainBusy(false);
    }
  };

  const onBindOnchain = async () => {
    setChainBusy(true);
    setError(null);
    try {
      const localId = Number(chainOps.bind_local_id || '0');
      const onchainId = Number(chainOps.bind_onchain_market_id || '0');
      const address = chainOps.bind_contract_address || (getEnvAddresses().market as any);
      if (!localId || !onchainId || !address) throw new Error('绑定参数不完整');
      const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null;
      const resp = await fetch(`/api/admin/markets/${localId}/bind_onchain`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ onchain_market_id: onchainId, contract_address: address, state: 1 })
      });
      const data = await resp.json();
      if (!resp.ok || !data?.success) throw new Error(data?.error?.message || '绑定失败');
      await load();
    } catch (e: any) {
      setError(String(e?.message || e));
    } finally {
      setChainBusy(false);
    }
  };

  return (
    <div className="p-6">
      <PageHeader title="市场管理" description="创建、上下架、结算" actions={
        <div className="flex gap-2">
          <Button variant="secondary" onClick={async () => {
            setError(null)
            try {
              const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null
              const resp = await fetch('/api/admin/nba/simulate-market', {
                method: 'POST',
                headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
                body: JSON.stringify({ duration_secs: 60, tick_ms: 1000, step_min: 1, step_max: 2 })
              })
              const data = await resp.json()
              if (!resp.ok || !data?.success) throw new Error(data?.error?.message || '生成失败')
              console.log('模拟已启动', data?.data)
              await load()
            } catch (e: any) {
              setError(String(e?.message || e))
            }
          }}>生成 NBA 模拟比赛</Button>
          <Button onClick={() => setShowCreate(true)}>新建市场</Button>
        </div>
      } />
      {error && <div className="mb-3 text-red-500 text-sm">{error}</div>}
      <div className="mb-3 flex flex-wrap gap-2 items-end">
        <div className="space-y-1">
          <Label className="text-xs">关键词</Label>
          <Input placeholder="标题/选项模糊搜索" value={qFilter} onChange={e => { setQFilter(e.target.value); setPage(1); }} className="w-64" />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">状态</Label>
          <Select value={statusFilter || 'all'} onValueChange={(v) => { setStatusFilter(v === 'all' ? undefined : v); setPage(1); }}>
            <SelectTrigger className="w-40">
              <SelectValue placeholder="全部状态" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部</SelectItem>
              <SelectItem value="pending">pending</SelectItem>
              <SelectItem value="active">active</SelectItem>
              <SelectItem value="settled">settled</SelectItem>
              <SelectItem value="cancelled">cancelled</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Button variant="secondary" onClick={() => { setQFilter(''); setStatusFilter(undefined); setPage(1); }}>清空</Button>
      </div>

      <Table
        rowKey="id"
        loading={loading}
        dataSource={items}
        size="small"
        pagination={{ current: page, pageSize, onChange: (p, ps) => { setPage(p); setPageSize(ps); } }}
        columns={[
          { title: 'ID', dataIndex: 'id', width: 80 },
          { title: '业务ID', dataIndex: 'market_id', width: 100 },
          { title: '标题', dataIndex: 'title', ellipsis: true },
          { title: '状态', dataIndex: 'status', width: 100 },
          { title: '选项', key: 'options', render: (_, it: MarketItem) => `${it.option_a} / ${it.option_b}` },
          { title: '赔率(bps)', key: 'odds', render: (_, it: MarketItem) => `${it.odds_home_bps ?? '-'} / ${it.odds_away_bps ?? '-'}` },
          { title: '操作', key: 'actions', width: 200, render: (_, it: MarketItem) => (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => onDeactivate(it.id)}>下架</Button>
              <Button variant="outline" size="sm" onClick={() => onSettle(it.id, 0)}>结算A胜</Button>
              <Button variant="outline" size="sm" onClick={() => onSettle(it.id, 1)}>结算B胜</Button>
            </div>
          ) },
        ]}
      />

      {showCreate && (
        <div className="fixed inset-0 bg-black/30 flex items-center justify-center">
          <form onSubmit={onCreate} className="bg-card text-card-foreground p-6 rounded-md w-full max-w-lg shadow">
            <h2 className="text-lg font-semibold mb-4">新建市场</h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="market_id" className="text-sm">业务ID</Label>
                <Input id="market_id" placeholder="业务ID" value={createForm.market_id} onChange={e => setCreateForm({ ...createForm, market_id: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="title" className="text-sm">标题</Label>
                <Input id="title" placeholder="标题" value={createForm.title} onChange={e => setCreateForm({ ...createForm, title: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="option_a" className="text-sm">选项A</Label>
                <Input id="option_a" placeholder="选项A" value={createForm.option_a} onChange={e => setCreateForm({ ...createForm, option_a: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="option_b" className="text-sm">选项B</Label>
                <Input id="option_b" placeholder="选项B" value={createForm.option_b} onChange={e => setCreateForm({ ...createForm, option_b: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="start_time" className="text-sm">开始时间</Label>
                <Input id="start_time" type="datetime-local" placeholder="开始时间" value={createForm.start_time} onChange={e => setCreateForm({ ...createForm, start_time: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="end_time" className="text-sm">结束时间</Label>
                <Input id="end_time" type="datetime-local" placeholder="结束时间" value={createForm.end_time} onChange={e => setCreateForm({ ...createForm, end_time: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label className="text-sm">状态</Label>
                <Select value={createForm.status} onValueChange={(v) => setCreateForm({ ...createForm, status: v })}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="选择状态" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pending">pending</SelectItem>
                    <SelectItem value="active">active</SelectItem>
                    <SelectItem value="settled">settled</SelectItem>
                    <SelectItem value="cancelled">cancelled</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="odds_home_bps" className="text-sm">主队赔率bps</Label>
                <Input id="odds_home_bps" placeholder="主队赔率bps" value={createForm.odds_home_bps} onChange={e => setCreateForm({ ...createForm, odds_home_bps: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="odds_away_bps" className="text-sm">客队赔率bps</Label>
                <Input id="odds_away_bps" placeholder="客队赔率bps" value={createForm.odds_away_bps} onChange={e => setCreateForm({ ...createForm, odds_away_bps: e.target.value })} />
              </div>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setShowCreate(false)}>取消</Button>
              <Button type="submit">创建</Button>
            </div>
          </form>
        </div>
      )}

      <div className="mt-6 p-4 border rounded">
        <h3 className="text-base font-semibold mb-3">链上管理</h3>
        <div className="grid grid-cols-2 gap-4">
          <form onSubmit={onChainCreate} className="space-y-2">
            <div className="text-sm font-medium">创建链上市场</div>
            <Input placeholder="标题" value={chainCreateForm.title} onChange={e => setChainCreateForm({ ...chainCreateForm, title: e.target.value })} />
            <div className="grid grid-cols-2 gap-2">
              <Input placeholder="选项A" value={chainCreateForm.optionA} onChange={e => setChainCreateForm({ ...chainCreateForm, optionA: e.target.value })} />
              <Input placeholder="选项B" value={chainCreateForm.optionB} onChange={e => setChainCreateForm({ ...chainCreateForm, optionB: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Input type="datetime-local" placeholder="开始时间" value={chainCreateForm.start_time} onChange={e => setChainCreateForm({ ...chainCreateForm, start_time: e.target.value })} />
              <Input type="datetime-local" placeholder="结束时间" value={chainCreateForm.end_time} onChange={e => setChainCreateForm({ ...chainCreateForm, end_time: e.target.value })} />
            </div>
            <Button type="submit" disabled={chainBusy}>创建链上市场</Button>
          </form>

          <div className="space-y-2">
            <div className="text-sm font-medium">更新状态 / 结算 / 提取费用</div>
            <Input placeholder="链上市场ID" value={chainOps.market_id} onChange={e => setChainOps({ ...chainOps, market_id: e.target.value })} />
            <div className="grid grid-cols-3 gap-2">
              <Select value={chainOps.new_status} onValueChange={v => setChainOps({ ...chainOps, new_status: v })}>
                <SelectTrigger><SelectValue placeholder="状态" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="pending">pending</SelectItem>
                  <SelectItem value="active">active</SelectItem>
                  <SelectItem value="settled">settled</SelectItem>
                  <SelectItem value="cancelled">cancelled</SelectItem>
                </SelectContent>
              </Select>
              <Select value={chainOps.settle_result} onValueChange={v => setChainOps({ ...chainOps, settle_result: v })}>
                <SelectTrigger><SelectValue placeholder="结算" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="A">A胜</SelectItem>
                  <SelectItem value="B">B胜</SelectItem>
                  <SelectItem value="draw">平局</SelectItem>
                </SelectContent>
              </Select>
              <Button variant="outline" onClick={onChainUpdateStatus} disabled={chainBusy}>更新状态</Button>
              <Button variant="outline" onClick={onChainSettle} disabled={chainBusy}>结算</Button>
            </div>
            <div className="grid grid-cols-3 gap-2 items-center">
              <Input placeholder="提取费用的市场ID" value={chainOps.withdraw_market_id} onChange={e => setChainOps({ ...chainOps, withdraw_market_id: e.target.value })} />
              <Button variant="outline" onClick={onChainWithdrawFee} disabled={chainBusy}>提取平台费用</Button>
            </div>
            <Separator className="my-3" />
            <div className="text-sm font-medium">手动绑定链上市场</div>
            <div className="grid grid-cols-3 gap-2 items-center">
              <Input placeholder="本地市场ID" value={chainOps.bind_local_id} onChange={e => setChainOps({ ...chainOps, bind_local_id: e.target.value })} />
              <Input placeholder="链上 marketId" value={chainOps.bind_onchain_market_id} onChange={e => setChainOps({ ...chainOps, bind_onchain_market_id: e.target.value })} />
              <Input placeholder="合约地址(可留空使用默认)" value={chainOps.bind_contract_address} onChange={e => setChainOps({ ...chainOps, bind_contract_address: e.target.value })} />
              <Button variant="outline" onClick={onBindOnchain} disabled={chainBusy}>绑定</Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}