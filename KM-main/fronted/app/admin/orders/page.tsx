'use client';
import React from 'react';
import { useEffect, useState } from 'react';
import { Table } from 'antd';
import { Separator } from '@/components/ui/separator';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useSimpleTranslation } from '@/lib/i18n-simple';

type OrderItem = {
  id: number;
  order_id: number;
  wallet_address: string;
  market_id: number;
  fixture_id: number;
  amount: string;
  odds: string;
  option: number;
  status: string;
  created_at?: string;
  updated_at?: string;
  closed_at?: string | null;
  close_price?: string | null;
  close_pnl?: string | null;
};

export default function AdminOrdersPage() {
  const { t } = useSimpleTranslation();
  const [items, setItems] = useState<OrderItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [statusFilter, setStatusFilter] = useState<string | undefined>(undefined);
  const [userFilter, setUserFilter] = useState('');
  const [marketFilter, setMarketFilter] = useState('');
  const [dateBegin, setDateBegin] = useState('');
  const [dateEnd, setDateEnd] = useState('');
  const [sortBy, setSortBy] = useState('created_at');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null;
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('limit', String(pageSize));
      if (statusFilter) params.set('status', statusFilter);
      if (userFilter.trim()) params.set('user', userFilter.trim());
      if (marketFilter.trim()) params.set('market_id', marketFilter.trim());
      if (dateBegin) params.set('date_begin', new Date(dateBegin).toISOString());
      if (dateEnd) params.set('date_end', new Date(dateEnd).toISOString());
      if (sortBy) params.set('sort_by', sortBy);
      if (sortDir) params.set('sort_dir', sortDir);
      const resp = await fetch(`/api/admin/orders${params.toString() ? `?${params.toString()}` : ''}`, { headers: token ? { authorization: `Bearer ${token}` } : undefined });
      const data = await resp.json();
      const list = (data?.data?.items || []) as any[];
      setItems(list.map((x) => ({
        id: Number(x.id),
        order_id: Number(x.order_id),
        wallet_address: String(x.wallet_address || ''),
        market_id: Number(x.market_id),
        fixture_id: Number(x.fixture_id),
        amount: String(x.amount),
        odds: String(x.odds),
        option: Number(x.option),
        status: String(x.status || ''),
        created_at: x.created_at,
        updated_at: x.updated_at,
        closed_at: x.closed_at,
        close_price: x.close_price,
        close_pnl: x.close_pnl,
      })));
    } catch (e: any) {
      setError(String(e?.message || e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [page, pageSize, statusFilter, userFilter, marketFilter, dateBegin, dateEnd, sortBy, sortDir]);

  const onCancel = async (id: number) => {
    setError(null);
    const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null;
    const resp = await fetch(`/api/admin/orders/${id}/cancel`, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ reason: 'admin_cancel' }) });
    const data = await resp.json();
    if (!resp.ok || !data?.success) { setError(data?.error?.message || t('admin.orders.cancel_failed')); return; }
    await load();
  };

  const onSettle = async (id: number) => {
    setError(null);
    const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null;
    const resp = await fetch(`/api/admin/orders/${id}/settle`, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ closed_at: new Date().toISOString() }) });
    const data = await resp.json();
    if (!resp.ok || !data?.success) { setError(data?.error?.message || t('admin.orders.settle_failed')); return; }
    await load();
  };

  

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-4">{t('admin.orders.title')}</h1>
      {error && <div className="mb-3 text-red-500 text-sm">{error}</div>}
      <div className="mb-3 flex flex-wrap gap-2 items-end">
        <div className="space-y-1">
          <Input placeholder={t('admin.orders.filters.userAddress')} value={userFilter} onChange={e => { setUserFilter(e.target.value); setPage(1); }} className="w-64" />
        </div>
        <div className="space-y-1">
          <Input placeholder={t('admin.orders.filters.marketId')} value={marketFilter} onChange={e => { setMarketFilter(e.target.value); setPage(1); }} className="w-40" />
        </div>
        <div className="space-y-1">
          <Input type="datetime-local" placeholder={t('admin.orders.filters.startTime')} value={dateBegin} onChange={e => { setDateBegin(e.target.value); setPage(1); }} />
        </div>
        <div className="space-y-1">
          <Input type="datetime-local" placeholder={t('admin.orders.filters.endTime')} value={dateEnd} onChange={e => { setDateEnd(e.target.value); setPage(1); }} />
        </div>
        <div className="space-y-1">
          <select
            className="border rounded h-10 px-2 bg-transparent"
            value={statusFilter || ''}
            onChange={(e) => { setStatusFilter(e.target.value || undefined); setPage(1); }}
          >
            <option value="">{t('admin.orders.filters.allStatus')}</option>
            <option value="placed">placed</option>
            <option value="settled">settled</option>
            <option value="cancelled">cancelled</option>
          </select>
        </div>
        <div className="space-y-1">
          <select className="border rounded h-10 px-2 bg-transparent" value={sortBy} onChange={e => { setSortBy(e.target.value); setPage(1); }}>
            <option value="created_at">{t('admin.orders.filters.sort.created')}</option>
            <option value="updated_at">{t('admin.orders.filters.sort.updated')}</option>
            <option value="closed_at">{t('admin.orders.filters.sort.closed')}</option>
            <option value="amount">{t('admin.orders.filters.sort.amount')}</option>
            <option value="odds">{t('admin.orders.filters.sort.odds')}</option>
          </select>
        </div>
        <div className="space-y-1">
          <select className="border rounded h-10 px-2 bg-transparent" value={sortDir} onChange={e => { setSortDir((e.target.value as 'asc'|'desc')); setPage(1); }}>
            <option value="desc">{t('admin.orders.filters.sort.desc')}</option>
            <option value="asc">{t('admin.orders.filters.sort.asc')}</option>
          </select>
        </div>
        <Button variant="secondary" onClick={() => { setUserFilter(''); setMarketFilter(''); setStatusFilter(undefined); setDateBegin(''); setDateEnd(''); setSortBy('created_at'); setSortDir('desc'); setPage(1); }}>{t('admin.orders.filters.clear')}</Button>
      </div>

      <Separator className="my-3" />
      <Table
        rowKey="id"
        loading={loading}
        dataSource={items}
        size="small"
        pagination={{ current: page, pageSize, onChange: (p, ps) => { setPage(p); setPageSize(ps); } }}
        columns={[
          { title: t('admin.orders.table.id'), dataIndex: 'id', width: 80 },
          { title: t('admin.orders.table.orderId'), dataIndex: 'order_id', width: 100 },
          { title: t('admin.orders.table.user'), dataIndex: 'wallet_address', ellipsis: true },
          { title: t('admin.orders.table.market'), key: 'market', render: (_, it: OrderItem) => `${it.market_id} / ${it.fixture_id}` },
          { title: t('admin.orders.table.amountOdds'), key: 'amount_odds', render: (_, it: OrderItem) => `${it.amount} @ ${it.odds}` },
          { title: t('admin.orders.table.status'), dataIndex: 'status', width: 100 },
          { title: t('admin.orders.table.settlement'), key: 'settle', render: (_, it: OrderItem) => `${it.close_price ?? '-'} / ${it.close_pnl ?? '-'}` },
          { title: t('admin.orders.table.actions'), key: 'actions', width: 240, render: (_, it: OrderItem) => (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => onCancel(it.id)}>{t('common.cancel')}</Button>
              <Button variant="outline" size="sm" onClick={() => onSettle(it.id)}>{t('admin.orders.actions.settle')}</Button>
            </div>
          ) },
        ]}
      />

  
    </div>
  );
}