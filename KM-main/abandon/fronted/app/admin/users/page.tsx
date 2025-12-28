'use client';
import React from 'react';
import { useEffect, useState } from 'react';
import { Table } from 'antd';
import { Separator } from '@/components/ui/separator';
import PageHeader from '@/components/admin/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { useSimpleTranslation } from '@/lib/i18n-simple';

type UserItem = {
  id: number;
  address: string;
  username?: string | null;
  email?: string | null;
  status: string;
  total_pnl?: string | null;
  balance?: string | null;
  blacklisted: boolean;
  whitelisted: boolean;
  created_at?: string;
};

export default function AdminUsersPage() {
  const { t } = useSimpleTranslation();
  const [items, setItems] = useState<UserItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statsUserId, setStatsUserId] = useState<number | null>(null);
  const [stats, setStats] = useState<{ total_pnl?: string | null; balance?: string | null; order_count?: number } | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [qFilter, setQFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<string | undefined>(undefined);
  const [blackFilter, setBlackFilter] = useState<string>('');
  const [whiteFilter, setWhiteFilter] = useState<string>('');

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null;
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('limit', String(pageSize));
      if (qFilter.trim()) params.set('q', qFilter.trim());
      if (statusFilter) params.set('status', statusFilter);
      if (blackFilter) params.set('blacklisted', blackFilter);
      if (whiteFilter) params.set('whitelisted', whiteFilter);
      const resp = await fetch(`/api/admin/users${params.toString() ? `?${params.toString()}` : ''}`, { headers: token ? { authorization: `Bearer ${token}` } : undefined });
      const data = await resp.json();
      const list = (data?.data?.items || []) as any[];
      setItems(list.map((x) => ({
        id: Number(x.id),
        address: String(x.address || ''),
        username: x.username ?? null,
        email: x.email ?? null,
        status: String(x.status || ''),
        total_pnl: x.total_pnl ?? null,
        balance: x.balance ?? null,
        blacklisted: Boolean(x.blacklisted),
        whitelisted: Boolean(x.whitelisted),
        created_at: x.created_at,
      })));
    } catch (e: any) {
      setError(String(e?.message || e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [page, pageSize, qFilter, statusFilter, blackFilter, whiteFilter]);

  const onStatus = async (id: number, status: string) => {
    setError(null);
    const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null;
    const resp = await fetch(`/api/admin/users/${id}`, { method: 'PUT', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ status }) });
    const data = await resp.json();
    if (!resp.ok || !data?.success) { setError(data?.error?.message || t('admin.users.status_update_failed')); return; }
    await load();
  };

  const onBlacklist = async (id: number, val: boolean) => {
    setError(null);
    const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null;
    const resp = await fetch(`/api/admin/users/${id}/blacklist`, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ value: val }) });
    const data = await resp.json();
    if (!resp.ok || !data?.success) { setError(data?.error?.message || t('admin.users.blacklist_failed')); return; }
    await load();
  };

  const onWhitelist = async (id: number, val: boolean) => {
    setError(null);
    const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null;
    const resp = await fetch(`/api/admin/users/${id}/whitelist`, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ value: val }) });
    const data = await resp.json();
    if (!resp.ok || !data?.success) { setError(data?.error?.message || t('admin.users.whitelist_failed')); return; }
    await load();
  };

  const openStats = async (id: number) => {
    setStatsUserId(id);
    setStats(null);
    const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null;
    const resp = await fetch(`/api/admin/users/${id}/stats`, { headers: token ? { authorization: `Bearer ${token}` } : undefined });
    const data = await resp.json();
    if (!resp.ok || !data?.success) { setError(data?.error?.message || t('admin.users.stats_failed')); return; }
    setStats(data?.data || null);
  };

  const pageItems = items;

  return (
    <div className="p-6">
      <PageHeader
        title={t('admin.users.title')}
        description={t('admin.users.desc')}
        actions={
          <div className="flex gap-2">
            <div className="space-y-1">
              <Input
                placeholder={t('admin.users.filters.searchPlaceholder')}
                value={qFilter}
                onChange={(e) => { setQFilter(e.target.value); setPage(1); }}
                className="w-64"
              />
            </div>
            <div className="space-y-1">
              <select
                className="border rounded h-10 px-2 bg-transparent"
                value={statusFilter || ''}
                onChange={(e) => { setStatusFilter(e.target.value || undefined); setPage(1); }}
              >
                <option value="">{t('admin.users.filters.allStatus')}</option>
                <option value="active">active</option>
                <option value="disabled">disabled</option>
              </select>
            </div>
            <div className="space-y-1">
              <select
                className="border rounded h-10 px-2 bg-transparent"
                value={blackFilter}
                onChange={(e) => { setBlackFilter(e.target.value); setPage(1); }}
              >
                <option value="">{t('admin.users.filters.blacklistAll')}</option>
                <option value="true">{t('common.yes')}</option>
                <option value="false">{t('common.no')}</option>
              </select>
            </div>
            <div className="space-y-1">
              <select
                className="border rounded h-10 px-2 bg-transparent"
                value={whiteFilter}
                onChange={(e) => { setWhiteFilter(e.target.value); setPage(1); }}
              >
                <option value="">{t('admin.users.filters.whitelistAll')}</option>
                <option value="true">{t('common.yes')}</option>
                <option value="false">{t('common.no')}</option>
              </select>
            </div>
            <Button variant="secondary" onClick={() => { setQFilter(''); setStatusFilter(undefined); setBlackFilter(''); setWhiteFilter(''); setPage(1); }}>{t('admin.users.filters.clear')}</Button>
          </div>
        }
      />
      {error && <div className="mb-3 text-red-500 text-sm">{error}</div>}
      <Separator className="my-3" />
      <Table
        rowKey="id"
        loading={loading}
        dataSource={pageItems}
        size="small"
        pagination={{ current: page, pageSize, onChange: (p, ps) => { setPage(p); setPageSize(ps); } }}
        columns={[
          { title: t('admin.users.table.id'), dataIndex: 'id', width: 80 },
          { title: t('admin.users.table.address'), dataIndex: 'address', ellipsis: true },
          { title: t('admin.users.table.status'), dataIndex: 'status', width: 100, render: (val: string) => (
            <Badge variant={val === 'active' ? 'default' : val === 'disabled' ? 'destructive' : 'secondary'}>{val}</Badge>
          ) },
          { title: t('admin.users.table.blacklisted'), dataIndex: 'blacklisted', width: 100, render: (v: boolean) => (v ? t('common.yes') : t('common.no')) },
          { title: t('admin.users.table.whitelisted'), dataIndex: 'whitelisted', width: 100, render: (v: boolean) => (v ? t('common.yes') : t('common.no')) },
          { title: t('admin.users.table.pnlBalance'), key: 'pnl_balance', render: (_, it: UserItem) => `${it.total_pnl ?? '-'} / ${it.balance ?? '-'}` },
          { title: t('admin.users.table.actions'), key: 'actions', width: 240, render: (_, it: UserItem) => (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => openStats(it.id)}>{t('admin.users.actions.stats')}</Button>
              <Button variant="outline" size="sm" onClick={() => onStatus(it.id, 'active')}>{t('admin.users.actions.setActive')}</Button>
              <Button variant="outline" size="sm" onClick={() => onStatus(it.id, 'disabled')}>{t('admin.users.actions.disable')}</Button>
              <Button variant="outline" size="sm" onClick={() => onBlacklist(it.id, !it.blacklisted)}>{it.blacklisted ? t('admin.users.actions.removeBlacklist') : t('admin.users.actions.addBlacklist')}</Button>
              <Button variant="outline" size="sm" onClick={() => onWhitelist(it.id, !it.whitelisted)}>{it.whitelisted ? t('admin.users.actions.removeWhitelist') : t('admin.users.actions.addWhitelist')}</Button>
            </div>
          ) },
        ]}
      />

    {statsUserId && (
      <div className="fixed inset-0 bg-black/30 flex items-center justify-center">
        <div className="bg-white p-6 rounded w-full max-w-sm shadow">
            <h2 className="text-lg font-semibold mb-4">{t('admin.users.stats.title')}</h2>
            {stats ? (
              <div className="space-y-2">
                <div>{t('admin.users.stats.orderCount')}{stats.order_count ?? '-'}</div>
                <div>{t('admin.users.stats.totalPnL')}{stats.total_pnl ?? '-'}</div>
                <div>{t('admin.users.stats.balance')}{stats.balance ?? '-'}</div>
              </div>
            ) : (
              <div>{t('common.loading')}</div>
            )}
            <div className="mt-4 text-right">
              <Button variant="outline" onClick={() => setStatsUserId(null)}>{t('common.close')}</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}