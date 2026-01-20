'use client';
import React from 'react';
import toast from 'react-hot-toast';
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
import { adminApi } from '@/lib/api';
import CreateNbaMarketModal from '@/components/admin/CreateNbaMarketModal';
import { getNetwork, getExplorerTxUrl } from '@/lib/explorer';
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
  const { t } = useSimpleTranslation();
  const adminMode = process.env.NEXT_PUBLIC_ADMIN_ONCHAIN_MODE || 'wallet';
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
    home_name: '',
    away_name: '',
    home_code: '',
    away_code: '',
    home_tricode: '',
    away_tricode: '',
    league: 'NBA',
    start_time: '',
    end_time: '',
    status: 'pending',
    game_status_text: '',
    period: '',
    clock_seconds: '',
    is_neutral: false,
    leaders: '',
    periods: '',
    pre_odds_home: '',
    pre_odds_away: '',
    live_odds_home: '',
    live_odds_away: '',
    onchain: true,
    note: '',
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
  const [lastTx, setLastTx] = useState<{ hash?: string; blockNumber?: string; confirmed?: boolean } | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await adminApi.markets.list({
        page,
        limit: pageSize,
        status: statusFilter,
        q: qFilter.trim() || undefined,
      });
      // 🔧 修复：API返回 {success: true, data: {items: [], pagination: {}}}
      const list = (response?.data?.items || []) as any[];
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
      let leadersJson: any | undefined = undefined;
      let periodsJson: any | undefined = undefined;
      if (createForm.leaders) { try { leadersJson = JSON.parse(createForm.leaders); } catch { setError('leaders JSON 解析失败'); return; } }
      if (createForm.periods) { try { periodsJson = JSON.parse(createForm.periods); } catch { setError('periods JSON 解析失败'); return; } }
      await adminApi.markets.createNbaMarketManual({
        market_id: createForm.market_id ? Number(createForm.market_id) : undefined,
        title: createForm.title,
        description: '',
        option_a: createForm.option_a,
        option_b: createForm.option_b,
        home_name: createForm.home_name || undefined,
        away_name: createForm.away_name || undefined,
        home_code: createForm.home_code ? Number(createForm.home_code) : undefined,
        away_code: createForm.away_code ? Number(createForm.away_code) : undefined,
        home_tricode: createForm.home_tricode || undefined,
        away_tricode: createForm.away_tricode || undefined,
        league: createForm.league,
        start_time: new Date(createForm.start_time).toISOString(),
        end_time: createForm.end_time ? new Date(createForm.end_time).toISOString() : undefined,
        status: createForm.status,
        game_status_text: createForm.game_status_text || undefined,
        period: createForm.period ? Number(createForm.period) : undefined,
        clock_seconds: createForm.clock_seconds ? Number(createForm.clock_seconds) : undefined,
        is_neutral: !!createForm.is_neutral,
        leaders: leadersJson,
        periods: periodsJson,
        pre_odds_home: createForm.pre_odds_home ? Number(createForm.pre_odds_home) : undefined,
        pre_odds_away: createForm.pre_odds_away ? Number(createForm.pre_odds_away) : undefined,
        live_odds_home: createForm.live_odds_home ? Number(createForm.live_odds_home) : undefined,
        live_odds_away: createForm.live_odds_away ? Number(createForm.live_odds_away) : undefined,
        onchain: createForm.onchain,
        note: createForm.note || undefined,
      });
      setShowCreate(false);
      await load();
    } catch (e: any) {
      setError(String(e?.message || e));
    }
  };

  const onDeactivate = async (id: number) => {
    setError(null);
    try {
      await adminApi.markets.deactivate(id);
      await load();
    } catch (e: any) {
      setError(String(e?.message || e));
    }
  };

  const onSettle = async (id: number, winningOption: number) => {
    setError(null);
    try {
      const resp = await adminApi.markets.settle(id, { winning_option: winningOption });
      const label = winningOption === 0 ? 'A' : winningOption === 1 ? 'B' : '平局';
      toast.success(`市场 ${id} 结算成功（结果：${label}）`);
      await load();
    } catch (e: any) {
      setError(String(e?.message || e));
      toast.error(String(e?.message || e));
    }
  };

  const onChainCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setChainBusy(true);
    setError(null);
    try {
      const startSec = Math.floor(new Date(chainCreateForm.start_time).getTime() / 1000);
      const endSec = Math.floor(new Date(chainCreateForm.end_time).getTime() / 1000);
      await adminApi.onchain.createMarket({
        title: chainCreateForm.title,
        description: '',
        option_a: chainCreateForm.optionA,
        option_b: chainCreateForm.optionB,
        start_time: startSec,
        end_time: endSec,
      });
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
      const marketId = Number(chainOps.market_id || '0');
      await adminApi.onchain.updateMarketStatus(marketId, {
        new_status: chainOps.new_status,
        contract_address: getEnvAddresses().market as string,
      });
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
      const marketId = Number(chainOps.market_id || '0');
      const resultMap: Record<string, number> = { A: 1, B: 2, draw: 3 };
      await adminApi.onchain.settleMarket(marketId, {
        result: resultMap[chainOps.settle_result],
        contract_address: getEnvAddresses().market as string,
      });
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
      const marketId = Number(chainOps.withdraw_market_id || '0');
      await adminApi.onchain.withdrawPlatformFee(marketId, {
        contract_address: getEnvAddresses().market as string,
      });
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
      if (!localId || !onchainId || !address) throw new Error(t('admin.markets.bind_params_incomplete'));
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

  return (
    <div className="p-6">
      <PageHeader title={t('admin.markets.title')} description={t('admin.markets.desc')} actions={
        <div className="flex gap-2">
          <Button variant="secondary" onClick={async () => {
            setError(null)
            try {
              const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null
              const resp = await fetch('/api/admin/nba/simulate-market', {
                method: 'POST',
                headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
                body: JSON.stringify({ duration_secs: 60, tick_ms: 1000, step_min: 1, step_max: 2, home_name: chainCreateForm.optionA || 'Home', away_name: chainCreateForm.optionB || 'Away' })
              })
              const data = await resp.json()
              if (!resp.ok || !data?.success) throw new Error(data?.error?.message || '生成失败')
              console.log('模拟已启动', data?.data)
              await load()
            } catch (e: any) {
              setError(String(e?.message || e))
            }
          }}>{t('admin.markets.actions.generateSimNBA')}</Button>
          <Button onClick={() => setShowCreate(true)}>{t('admin.markets.actions.create')}</Button>
          <Button variant="default" onClick={async () => {
            setError(null);
            setChainBusy(true);
            try {
              // 统一接口: 三步合一 (simulate + create + bind)
              const result = await adminApi.onchain.createNbaMarketAndBind({
                home_name: chainCreateForm.optionA || 'Home',
                away_name: chainCreateForm.optionB || 'Away',
                duration_secs: 180,
              });

              // 🔧 修复: API返回格式为 { success, data: { marketId, ... } }
              // 需要从data字段中提取实际数据
              const responseData = (result as any)?.data || result;
              const marketId = BigInt(responseData.marketId || '0');
              const addr = responseData.contractAddress as `0x${string}`;

              // 计算自动激活时间 (根据后端返回的结果推算start_time)
              const startSec = Math.floor(Date.now() / 1000) + 180; // duration_secs后开始
              const delayMs = startSec * 1000 - Date.now() + 2000;

              // 到点自动激活
              const schedule = async () => {
                try {
                  await adminApi.onchain.updateMarketStatus(Number(marketId), {
                    new_status: 'active',
                    contract_address: addr,
                  });
                } catch {}
              };
              if (delayMs > 0) setTimeout(schedule, delayMs); else await schedule();

              await load();
            } catch (e: any) {
              setError(String(e?.message || e));
            } finally {
              setChainBusy(false);
            }
          }}>{t('admin.markets.actions.createAndBind')}</Button>
        </div>
      } />
      {error && <div className="mb-3 text-red-500 text-sm">{error}</div>}
      <div className="mb-3 flex flex-wrap gap-2 items-end">
        <div className="space-y-1">
          <Label className="text-xs">{t('admin.markets.filters.keyword')}</Label>
          <Input placeholder={t('admin.markets.filters.keywordPlaceholder')} value={qFilter} onChange={e => { setQFilter(e.target.value); setPage(1); }} className="w-64" />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">{t('admin.markets.filters.status')}</Label>
          <Select value={statusFilter || 'all'} onValueChange={(v) => { setStatusFilter(v === 'all' ? undefined : v); setPage(1); }}>
            <SelectTrigger className="w-40">
              <SelectValue placeholder={t('admin.markets.filters.allStatus')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('admin.markets.filters.all')}</SelectItem>
              <SelectItem value="pending">pending</SelectItem>
              <SelectItem value="active">active</SelectItem>
              <SelectItem value="settled">settled</SelectItem>
              <SelectItem value="cancelled">cancelled</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Button variant="secondary" onClick={() => { setQFilter(''); setStatusFilter(undefined); setPage(1); }}>{t('admin.markets.filters.clear')}</Button>
      </div>

      <Table
        rowKey="id"
        loading={loading}
        dataSource={items}
        size="small"
        pagination={{ current: page, pageSize, onChange: (p, ps) => { setPage(p); setPageSize(ps); } }}
        columns={[
          { title: t('admin.markets.table.id'), dataIndex: 'id', width: 80 },
          { title: t('admin.markets.table.bizId'), dataIndex: 'market_id', width: 100 },
          { title: t('admin.markets.table.title'), dataIndex: 'title', ellipsis: true },
          { title: t('admin.markets.table.status'), dataIndex: 'status', width: 100 },
          { title: t('admin.markets.table.options'), key: 'options', render: (_, it: MarketItem) => `${it.option_a} / ${it.option_b}` },
          { title: t('admin.markets.table.oddsBps'), key: 'odds', render: (_, it: MarketItem) => `${it.odds_home_bps ?? '-'} / ${it.odds_away_bps ?? '-'}` },
          { title: t('admin.markets.table.actions'), key: 'actions', width: 200, render: (_, it: MarketItem) => (
            <div className="flex flex-wrap gap-2">
              <Button className="whitespace-nowrap" variant="outline" size="sm" onClick={() => onDeactivate(it.id)}>{t('admin.markets.actions.deactivate')}</Button>
              <Button className="whitespace-nowrap" variant="outline" size="sm" onClick={() => onSettle(it.id, 0)}>{t('admin.markets.actions.settleA')}</Button>
              <Button className="whitespace-nowrap" variant="outline" size="sm" onClick={() => onSettle(it.id, 1)}>{t('admin.markets.actions.settleB')}</Button>
              <Button className="whitespace-nowrap" variant="outline" size="sm" onClick={() => onSettle(it.id, 3)}>{t('admin.markets.onchain.settleDraw')}</Button>
            </div>
          ) },
        ]}
      />

      {showCreate && (
        <div className="fixed inset-0 bg-black/30 flex items-center justify-center">
          <form onSubmit={onCreate} className="bg-card text-card-foreground p-6 rounded-md w-full max-w-lg shadow">
            <h2 className="text-lg font-semibold mb-4">{t('admin.markets.create.title')}</h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="market_id" className="text-sm">{t('admin.markets.create.bizId')}</Label>
                <Input id="market_id" placeholder={t('admin.markets.create.bizId')} value={createForm.market_id} onChange={e => setCreateForm({ ...createForm, market_id: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="title" className="text-sm">{t('admin.markets.create.titleLabel')}</Label>
                <Input id="title" placeholder={t('admin.markets.create.titleLabel')} value={createForm.title} onChange={e => setCreateForm({ ...createForm, title: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="option_a" className="text-sm">{t('admin.markets.create.optionA')}</Label>
                <Input id="option_a" placeholder={t('admin.markets.create.optionA')} value={createForm.option_a} onChange={e => setCreateForm({ ...createForm, option_a: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="option_b" className="text-sm">{t('admin.markets.create.optionB')}</Label>
                <Input id="option_b" placeholder={t('admin.markets.create.optionB')} value={createForm.option_b} onChange={e => setCreateForm({ ...createForm, option_b: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="start_time" className="text-sm">{t('admin.markets.create.startTime')}</Label>
                <Input id="start_time" type="datetime-local" placeholder={t('admin.markets.create.startTime')} value={createForm.start_time} onChange={e => setCreateForm({ ...createForm, start_time: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="end_time" className="text-sm">{t('admin.markets.create.endTime')}</Label>
                <Input id="end_time" type="datetime-local" placeholder={t('admin.markets.create.endTime')} value={createForm.end_time} onChange={e => setCreateForm({ ...createForm, end_time: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label className="text-sm">{t('admin.markets.create.status')}</Label>
                <Select value={createForm.status} onValueChange={(v) => setCreateForm({ ...createForm, status: v })}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder={t('admin.markets.create.selectStatus')} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pending">pending</SelectItem>
                    <SelectItem value="active">active</SelectItem>
                    <SelectItem value="settled">settled</SelectItem>
                    <SelectItem value="cancelled">cancelled</SelectItem>
                  </SelectContent>
              </Select>
            </div>
              <div className="space-y-2"><Label className="text-sm">主队名称</Label><Input value={createForm.home_name} onChange={e=>setCreateForm({...createForm, home_name: e.target.value})} /></div>
              <div className="space-y-2"><Label className="text-sm">客队名称</Label><Input value={createForm.away_name} onChange={e=>setCreateForm({...createForm, away_name: e.target.value})} /></div>
              <div className="space-y-2"><Label className="text-sm">主队ID</Label><Input value={createForm.home_code} onChange={e=>setCreateForm({...createForm, home_code: e.target.value})} /></div>
              <div className="space-y-2"><Label className="text-sm">客队ID</Label><Input value={createForm.away_code} onChange={e=>setCreateForm({...createForm, away_code: e.target.value})} /></div>
              <div className="space-y-2"><Label className="text-sm">主队缩写</Label><Input value={createForm.home_tricode} onChange={e=>setCreateForm({...createForm, home_tricode: e.target.value})} /></div>
              <div className="space-y-2"><Label className="text-sm">客队缩写</Label><Input value={createForm.away_tricode} onChange={e=>setCreateForm({...createForm, away_tricode: e.target.value})} /></div>
              <div className="space-y-2"><Label className="text-sm">状态文案</Label><Input value={createForm.game_status_text} onChange={e=>setCreateForm({...createForm, game_status_text: e.target.value})} /></div>
              <div className="space-y-2"><Label className="text-sm">节次</Label><Input value={createForm.period} onChange={e=>setCreateForm({...createForm, period: e.target.value})} /></div>
              <div className="space-y-2"><Label className="text-sm">时钟(秒)</Label><Input value={createForm.clock_seconds} onChange={e=>setCreateForm({...createForm, clock_seconds: e.target.value})} /></div>
              <div className="col-span-2 flex items-center gap-2"><input type="checkbox" checked={createForm.is_neutral} onChange={e=>setCreateForm({...createForm, is_neutral: e.target.checked})} /><Label>中立场地</Label></div>
              <div className="col-span-2 space-y-2"><Label className="text-sm">领袖(leaders JSON)</Label><textarea className="w-full border rounded p-2 text-sm" rows={4} value={createForm.leaders} onChange={e=>setCreateForm({...createForm, leaders: e.target.value})} /></div>
              <div className="col-span-2 space-y-2"><Label className="text-sm">分节比分(periods JSON)</Label><textarea className="w-full border rounded p-2 text-sm" rows={4} value={createForm.periods} onChange={e=>setCreateForm({...createForm, periods: e.target.value})} /></div>
              <div className="space-y-2"><Label className="text-sm">预设赔率(home)</Label><Input value={createForm.pre_odds_home} onChange={e=>setCreateForm({...createForm, pre_odds_home: e.target.value})} /></div>
              <div className="space-y-2"><Label className="text-sm">预设赔率(away)</Label><Input value={createForm.pre_odds_away} onChange={e=>setCreateForm({...createForm, pre_odds_away: e.target.value})} /></div>
              <div className="space-y-2"><Label className="text-sm">实时赔率(home)</Label><Input value={createForm.live_odds_home} onChange={e=>setCreateForm({...createForm, live_odds_home: e.target.value})} /></div>
              <div className="space-y-2"><Label className="text-sm">实时赔率(away)</Label><Input value={createForm.live_odds_away} onChange={e=>setCreateForm({...createForm, live_odds_away: e.target.value})} /></div>
              <div className="col-span-2 flex items-center gap-2"><input type="checkbox" checked={createForm.onchain} onChange={e=>setCreateForm({...createForm, onchain: e.target.checked})} /><Label>创建后同步上链</Label></div>
              <div className="col-span-2 space-y-2"><Label className="text-sm">备注(note)</Label><Input value={createForm.note} onChange={e=>setCreateForm({...createForm, note: e.target.value})} /></div>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setShowCreate(false)}>{t('common.cancel')}</Button>
              <Button type="submit">{t('common.create')}</Button>
            </div>
          </form>
        </div>
      )}
      {showCreate && (
        <CreateNbaMarketModal open={showCreate} onClose={() => setShowCreate(false)} onSuccess={async ()=>{ await load() }} />
      )}

      <div className="mt-6 p-4 border rounded">
        <h3 className="text-base font-semibold mb-3">{t('admin.markets.onchain.title')}</h3>
        <div className="grid grid-cols-2 gap-4">
          <form onSubmit={onChainCreate} className="space-y-2">
            <div className="text-sm font-medium">{t('admin.markets.onchain.createTitle')}</div>
            <Input placeholder={t('admin.markets.create.titleLabel')} value={chainCreateForm.title} onChange={e => setChainCreateForm({ ...chainCreateForm, title: e.target.value })} />
            <div className="grid grid-cols-2 gap-2">
              <Input placeholder={t('admin.markets.create.optionA')} value={chainCreateForm.optionA} onChange={e => setChainCreateForm({ ...chainCreateForm, optionA: e.target.value })} />
              <Input placeholder={t('admin.markets.create.optionB')} value={chainCreateForm.optionB} onChange={e => setChainCreateForm({ ...chainCreateForm, optionB: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Input type="datetime-local" placeholder={t('admin.markets.create.startTime')} value={chainCreateForm.start_time} onChange={e => setChainCreateForm({ ...chainCreateForm, start_time: e.target.value })} />
              <Input type="datetime-local" placeholder={t('admin.markets.create.endTime')} value={chainCreateForm.end_time} onChange={e => setChainCreateForm({ ...chainCreateForm, end_time: e.target.value })} />
            </div>
            <Button type="submit" disabled={chainBusy}>{t('admin.markets.onchain.createBtn')}</Button>
          </form>

          <div className="space-y-2">
            <div className="text-sm font-medium">{t('admin.markets.onchain.opsTitle')}</div>
            <Input placeholder={t('admin.markets.onchain.marketId')} value={chainOps.market_id} onChange={e => setChainOps({ ...chainOps, market_id: e.target.value })} />
            <div className="grid grid-cols-3 gap-2">
              <Select value={chainOps.new_status} onValueChange={v => setChainOps({ ...chainOps, new_status: v })}>
                <SelectTrigger><SelectValue placeholder={t('admin.markets.filters.status')} /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="pending">pending</SelectItem>
                  <SelectItem value="active">active</SelectItem>
                  <SelectItem value="settled">settled</SelectItem>
                  <SelectItem value="cancelled">cancelled</SelectItem>
                </SelectContent>
              </Select>
              <Select value={chainOps.settle_result} onValueChange={v => setChainOps({ ...chainOps, settle_result: v })}>
                <SelectTrigger><SelectValue placeholder={t('admin.markets.onchain.settle')} /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="A">{t('admin.markets.onchain.settleA')}</SelectItem>
                  <SelectItem value="B">{t('admin.markets.onchain.settleB')}</SelectItem>
                  <SelectItem value="draw">{t('admin.markets.onchain.settleDraw')}</SelectItem>
                </SelectContent>
              </Select>
              <Button variant="outline" onClick={onChainUpdateStatus} disabled={chainBusy}>{t('admin.markets.onchain.updateStatus')}</Button>
              <Button variant="outline" onClick={onChainSettle} disabled={chainBusy}>{t('admin.markets.onchain.settleBtn')}</Button>
            </div>
            <div className="grid grid-cols-3 gap-2 items-center">
              <Input placeholder={t('admin.markets.onchain.withdrawMarketId')} value={chainOps.withdraw_market_id} onChange={e => setChainOps({ ...chainOps, withdraw_market_id: e.target.value })} />
              <Button variant="outline" onClick={onChainWithdrawFee} disabled={chainBusy}>{t('admin.markets.onchain.withdrawFee')}</Button>
            </div>
            <Separator className="my-3" />
            <div className="text-sm font-medium">{t('admin.markets.onchain.bindTitle')}</div>
            <div className="grid grid-cols-3 gap-2 items-center">
              <Input placeholder={t('admin.markets.onchain.localId')} value={chainOps.bind_local_id} onChange={e => setChainOps({ ...chainOps, bind_local_id: e.target.value })} />
              <Input placeholder={t('admin.markets.onchain.onchainId')} value={chainOps.bind_onchain_market_id} onChange={e => setChainOps({ ...chainOps, bind_onchain_market_id: e.target.value })} />
              <Input placeholder={t('admin.markets.onchain.contractAddr')} value={chainOps.bind_contract_address} onChange={e => setChainOps({ ...chainOps, bind_contract_address: e.target.value })} />
              <Button variant="outline" onClick={onBindOnchain} disabled={chainBusy}>{t('admin.markets.onchain.bindBtn')}</Button>
            </div>
          </div>
        </div>
        {lastTx?.hash && (
          <div className="mt-4 p-3 rounded border bg-muted text-muted-foreground text-xs">
            <div className="font-medium mb-1">{t('admin.markets.onchain.lastTx')}</div>
            <div className="flex flex-wrap gap-3 items-center">
              <div>hash: <a className="underline" href={getExplorerTxUrl(getNetwork(), lastTx.hash!)} target="_blank" rel="noreferrer">{lastTx.hash}</a></div>
              {lastTx.blockNumber && <div>block: {lastTx.blockNumber}</div>}
              {typeof lastTx.confirmed !== 'undefined' && <div>confirmed: {String(lastTx.confirmed)}</div>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
