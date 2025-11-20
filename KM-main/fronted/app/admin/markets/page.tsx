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
  const [lastTx, setLastTx] = useState<{ hash?: string; blockNumber?: string; confirmed?: boolean } | null>(null);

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
      if (!resp.ok || !data?.success) { throw new Error(data?.error?.message || t('admin.markets.create_failed')); }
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
    if (!resp.ok || !data?.success) { setError(data?.error?.message || t('admin.markets.deactivate_failed')); return; }
    await load();
  };

  const onSettle = async (id: number, winningOption: number) => {
    setError(null);
    const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null;
    const resp = await fetch(`/api/admin/markets/${id}/settle`, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ winning_option: winningOption }) });
    const data = await resp.json();
    if (!resp.ok || !data?.success) { setError(data?.error?.message || t('admin.markets.settle_failed')); return; }
    await load();
  };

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
      setLastTx({ hash: data?.data?.txHash, blockNumber: data?.data?.blockNumber, confirmed: Boolean(data?.data?.confirmed) });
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
      const resp = await fetch('/api/admin/markets/update_status_onchain', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ marketId: Number(marketId), newStatus: statusMap[chainOps.new_status] }) });
      const data = await resp.json();
      if (!resp.ok || !data?.success) throw new Error(data?.error?.message || t('admin.markets.onchain_update_failed'));
      setLastTx({ hash: data?.data?.txHash, blockNumber: data?.data?.blockNumber });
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
      const resp = await fetch('/api/admin/markets/settle_onchain', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ marketId: Number(marketId), result: resultMap[chainOps.settle_result] }) });
      const data = await resp.json();
      if (!resp.ok || !data?.success) throw new Error(data?.error?.message || t('admin.markets.onchain_settle_failed'));
      setLastTx({ hash: data?.data?.txHash, blockNumber: data?.data?.blockNumber });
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
      const resp = await fetch('/api/admin/markets/withdraw_fee_onchain', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ marketId: Number(marketId) }) });
      const data = await resp.json();
      if (!resp.ok || !data?.success) throw new Error(data?.error?.message || t('admin.markets.withdraw_fee_failed'));
      setLastTx({ hash: data?.data?.txHash, blockNumber: data?.data?.blockNumber });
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
              const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null;
              // 1) 本地生成模拟市场
              const genResp = await fetch('/api/admin/nba/simulate-market', {
                method: 'POST',
                headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
                body: JSON.stringify({ duration_secs: 180, tick_ms: 1000, step_min: 1, step_max: 2, home_name: chainCreateForm.optionA || 'Home', away_name: chainCreateForm.optionB || 'Away' })
              });
              const genData = await genResp.json();
              if (!genResp.ok || !genData?.success) throw new Error(genData?.error?.message || t('admin.markets.generate_failed'));
              const local = genData?.data || {};
              const localId = Number(local.id || local.local_id || 0);
              const title = String(local.title || 'Simulated Market');
              const optionA = String(local.option_a || 'Home');
              const optionB = String(local.option_b || 'Away');
              const startSec = local.start_time ? Math.floor(new Date(local.start_time).getTime() / 1000) : Math.floor(Date.now() / 1000) + 20;
              const endSec = startSec +7200;

              // 2) 后端代理签名创建（server side）
              const pc: any = getActivePublicClient();
              const addr = process.env.NEXT_PUBLIC_BSC_MARKET_ADDR as `0x${string}`;
              const contract = getPredictionMarketContract(addr);
              const createResp = await fetch('/api/admin/markets/create_onchain', {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ title, optionA, optionB, startTime: startSec, endTime: endSec })
              });
              const createData = await createResp.json();
              if (!createResp.ok || !createData?.success) throw new Error(createData?.error?.message || t('admin.markets.onchain_create_failed'));
              const predictedId = BigInt(createData?.data?.predictedId || '0');
              const txHash: `0x${string}` = createData?.data?.txHash;

              let marketId: bigint | null = null;
              try {
                const data: any = await pc.readContract({ ...contract, functionName: 'markets', args: [predictedId] });
                const idFromChain = BigInt((data as any)[0] || 0);
                if (idFromChain && idFromChain === predictedId) marketId = predictedId;
              } catch {}
              if (!marketId) {
                try {
                  const receipt = await pc.getTransactionReceipt({ hash: txHash });
                  for (const log of receipt.logs || []) {
                    try {
                      const ev: any = decodeEventLog({
                        abi: [
                          { type: 'event', name: 'MarketCreated', inputs: [
                            { name: 'marketId', type: 'uint256', indexed: true },
                            { name: 'title', type: 'string', indexed: false },
                            { name: 'optionA', type: 'string', indexed: false },
                            { name: 'optionB', type: 'string', indexed: false },
                            { name: 'startTime', type: 'uint256', indexed: false },
                            { name: 'endTime', type: 'uint256', indexed: false }
                          ] }
                        ] as any,
                        data: (log as any).data as any,
                        topics: (log as any).topics as any
                      }) as any;
                      if (ev?.eventName === 'MarketCreated') { marketId = ev.args.marketId as bigint; break; }
                    } catch {}
                  }
                } catch {}
              }
              if (!marketId) {
                try {
                  const nextId: bigint = await pc.readContract({ ...contract, functionName: 'nextMarketId', args: [] });
                  if (predictedId && nextId && predictedId < nextId) marketId = predictedId;
                } catch {}
              }
              if (!marketId || marketId <= 0n) throw new Error(t('admin.markets.onchain_create_id_missing'));

              // 3) 绑定本地
              const bindResp = await fetch(`/api/admin/markets/${localId}/bind_onchain`, {
                method: 'POST',
                headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
                body: JSON.stringify({ onchain_market_id: Number(marketId), contract_address: addr, state: 1 })
              });
              const bindData = await bindResp.json();
              if (!bindResp.ok || !bindData?.success) throw new Error(bindData?.error?.message || t('admin.markets.bind_failed'));

              // 4) 到点自动激活
              const delayMs = startSec * 1000 - Date.now() + 2000;
              const schedule = async () => {
                try {
                  await fetch('/api/admin/markets/update_status_onchain', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ marketId: Number(marketId), newStatus: 1 }) })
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
          {adminMode === 'wallet' && (
          <Button variant="outline" onClick={async () => {
            setError(null);
            setChainBusy(true);
            try {
              const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null;
              const genResp = await fetch('/api/admin/nba/simulate-market', {
                method: 'POST',
                headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
                body: JSON.stringify({ duration_secs: 180, tick_ms: 1000, step_min: 1, step_max: 2, home_name: chainCreateForm.optionA || 'Home', away_name: chainCreateForm.optionB || 'Away' })
              });
              const genData = await genResp.json();
              if (!genResp.ok || !genData?.success) throw new Error(genData?.error?.message || t('admin.markets.generate_failed'));
              const local = genData?.data || {};
              const localId = Number(local.id || local.local_id || 0);
              const title = String(local.title || 'Simulated Market');
              const optionA = String(local.option_a || 'Home');
              const optionB = String(local.option_b || 'Away');
              const startSec = local.start_time ? Math.floor(new Date(local.start_time).getTime() / 1000) : Math.floor(Date.now() / 1000) + 20;
              const endSec = startSec + 7200;

              const pc: any = getActivePublicClient();
              const addr = process.env.NEXT_PUBLIC_BSC_MARKET_ADDR as `0x${string}`;
              const contract = getPredictionMarketContract(addr);
              const wallet = getWalletClient() as any;
              if (!wallet) throw new Error(t('admin.markets.metamask_connect_required'));
              const account = (await wallet.getAddresses())[0];
              const ownerOnChain: `0x${string}` = await pc.readContract({ ...contract, functionName: 'owner', args: [] });
              const paused: boolean = await pc.readContract({ ...contract, functionName: 'paused', args: [] });
              if (paused) throw new Error(t('admin.markets.contract_paused'));
              if (ownerOnChain.toLowerCase() !== account.toLowerCase()) throw new Error(t('admin.markets.not_owner'));

              const sim: any = await pc.simulateContract({
                ...contract,
                functionName: 'createMarket',
                args: [title, '', optionA, optionB, BigInt(startSec), BigInt(endSec)],
                account
              });
              const predictedId: bigint = sim.result as bigint;
              let txHash: `0x${string}`;
              try {
                txHash = await wallet.writeContract(sim.request);
              } catch (e: any) {
                try {
                  const decoded = decodeErrorResult({ abi: predictionMarketAbi as any, data: e?.data || e?.cause?.data });
                  throw new Error(`${decoded.errorName}${decoded.args?.length ? `: ${JSON.stringify(decoded.args)}` : ''}`);
                } catch {
                  throw e;
                }
              }
              await pc.waitForTransactionReceipt({ hash: txHash });

              let marketId: bigint | null = null;
              try {
                const data: any = await pc.readContract({ ...contract, functionName: 'markets', args: [predictedId] });
                const idFromChain = BigInt((data as any)[0] || 0);
                if (idFromChain && idFromChain === predictedId) marketId = predictedId;
              } catch {}
              if (!marketId) {
                try {
                  const receipt = await pc.getTransactionReceipt({ hash: txHash });
                  for (const log of receipt.logs || []) {
                    try {
                      const ev: any = decodeEventLog({
                        abi: [
                          { type: 'event', name: 'MarketCreated', inputs: [
                            { name: 'marketId', type: 'uint256', indexed: true },
                            { name: 'title', type: 'string', indexed: false },
                            { name: 'optionA', type: 'string', indexed: false },
                            { name: 'optionB', type: 'string', indexed: false },
                            { name: 'startTime', type: 'uint256', indexed: false },
                            { name: 'endTime', type: 'uint256', indexed: false }
                          ] }
                        ] as any,
                        data: (log as any).data as any,
                        topics: (log as any).topics as any
                      }) as any;
                      if (ev?.eventName === 'MarketCreated') { marketId = ev.args.marketId as bigint; break; }
                    } catch {}
                  }
                } catch {}
              }
              if (!marketId) {
                try {
                  const nextId: bigint = await pc.readContract({ ...contract, functionName: 'nextMarketId', args: [] });
                  if (predictedId && nextId && predictedId < nextId) marketId = predictedId;
                } catch {}
              }
              if (!marketId || marketId <= 0n) throw new Error(t('admin.markets.onchain_create_id_missing'));

              const bindResp = await fetch(`/api/admin/markets/${localId}/bind_onchain`, {
                method: 'POST',
                headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
                body: JSON.stringify({ onchain_market_id: Number(marketId), contract_address: addr, state: 1 })
              });
              const bindData = await bindResp.json();
              if (!bindResp.ok || !bindData?.success) throw new Error(bindData?.error?.message || t('admin.markets.bind_failed'));

              const delayMs = startSec * 1000 - Date.now() + 2000;
              const schedule = async () => {
                try {
                  await fetch('/api/admin/markets/update_status_onchain', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ marketId: Number(marketId), newStatus: 1 }) })
                } catch {}
              };
              if (delayMs > 0) setTimeout(schedule, delayMs); else await schedule();

              await load();
            } catch (e: any) {
              setError(String(e?.message || e));
            } finally {
              setChainBusy(false);
            }
          }}>{t('admin.markets.actions.createAndBindWithWallet')}</Button>
          )}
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
              <div className="space-y-2">
                <Label htmlFor="odds_home_bps" className="text-sm">{t('admin.markets.create.homeOddsBps')}</Label>
                <Input id="odds_home_bps" placeholder={t('admin.markets.create.homeOddsBps')} value={createForm.odds_home_bps} onChange={e => setCreateForm({ ...createForm, odds_home_bps: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="odds_away_bps" className="text-sm">{t('admin.markets.create.awayOddsBps')}</Label>
                <Input id="odds_away_bps" placeholder={t('admin.markets.create.awayOddsBps')} value={createForm.odds_away_bps} onChange={e => setCreateForm({ ...createForm, odds_away_bps: e.target.value })} />
              </div>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setShowCreate(false)}>{t('common.cancel')}</Button>
              <Button type="submit">{t('common.create')}</Button>
            </div>
          </form>
        </div>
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