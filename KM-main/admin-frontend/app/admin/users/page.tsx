'use client'
import { useEffect, useState } from 'react'
import { Table, Form, Input, Select, Button, Space, Card, Alert, Modal } from 'antd'
type UserItem = { id: number; address: string; username?: string | null; email?: string | null; status: string; total_pnl?: string | null; balance?: string | null; blacklisted: boolean; whitelisted: boolean; created_at?: string }
export default function AdminUsersPage() {
  const [items, setItems] = useState<UserItem[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [statsUserId, setStatsUserId] = useState<number | null>(null)
  const [stats, setStats] = useState<{ total_pnl?: string | null; balance?: string | null; order_count?: number } | null>(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [qFilter, setQFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState<string | undefined>(undefined)
  const [blackFilter, setBlackFilter] = useState('')
  const [whiteFilter, setWhiteFilter] = useState('')
  const load = async () => { setLoading(true); setError(null); try { const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null; const params = new URLSearchParams(); params.set('page', String(page)); params.set('limit', String(pageSize)); if (qFilter.trim()) params.set('q', qFilter.trim()); if (statusFilter) params.set('status', statusFilter); if (blackFilter) params.set('blacklisted', blackFilter); if (whiteFilter) params.set('whitelisted', whiteFilter); const resp = await fetch(`/api/admin/users${params.toString() ? `?${params.toString()}` : ''}`, { headers: token ? { authorization: `Bearer ${token}` } : undefined }); const data = await resp.json(); const list = (data?.data?.items || []) as any[]; setItems(list.map((x) => ({ id: Number(x.id), address: String(x.address || ''), username: x.username ?? null, email: x.email ?? null, status: String(x.status || ''), total_pnl: x.total_pnl ?? null, balance: x.balance ?? null, blacklisted: Boolean(x.blacklisted), whitelisted: Boolean(x.whitelisted), created_at: x.created_at }))) } catch (e: any) { setError(String(e?.message || e)) } finally { setLoading(false) } }
  useEffect(() => { load() }, [page, pageSize, qFilter, statusFilter, blackFilter, whiteFilter])
  const onStatus = async (id: number, status: string) => { setError(null); const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null; const resp = await fetch(`/api/admin/users/${id}`, { method: 'PUT', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ status }) }); const data = await resp.json(); if (!resp.ok || !data?.success) { setError(data?.error?.message || '状态更新失败'); return } await load() }
  const onBlacklist = async (id: number, val: boolean) => { setError(null); const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null; const resp = await fetch(`/api/admin/users/${id}/blacklist`, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ value: val }) }); const data = await resp.json(); if (!resp.ok || !data?.success) { setError(data?.error?.message || '黑名单更新失败'); return } await load() }
  const onWhitelist = async (id: number, val: boolean) => { setError(null); const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null; const resp = await fetch(`/api/admin/users/${id}/whitelist`, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ value: val }) }); const data = await resp.json(); if (!resp.ok || !data?.success) { setError(data?.error?.message || '白名单更新失败'); return } await load() }
  const openStats = async (id: number) => { setStatsUserId(id); setStats(null); const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null; const resp = await fetch(`/api/admin/users/${id}/stats`, { headers: token ? { authorization: `Bearer ${token}` } : undefined }); const data = await resp.json(); if (!resp.ok || !data?.success) { setError(data?.error?.message || '统计获取失败'); return } setStats(data?.data || null) }
  return (
    <Card title="用户管理">
      {error && <Alert type="error" message={error} showIcon style={{ marginBottom: 12 }} />}
      <Form layout="inline" onFinish={() => setPage(1)}>
        <Form.Item><Input placeholder="搜索关键词" value={qFilter} onChange={(e) => { setQFilter(e.target.value); setPage(1) }} style={{ width: 256 }} /></Form.Item>
        <Form.Item>
          <Select placeholder="状态" allowClear value={statusFilter} onChange={(v) => { setStatusFilter(v); setPage(1) }} style={{ width: 160 }}>
            <Select.Option value="active">active</Select.Option>
            <Select.Option value="disabled">disabled</Select.Option>
          </Select>
        </Form.Item>
        <Form.Item>
          <Select placeholder="黑名单" allowClear value={blackFilter} onChange={(v) => { setBlackFilter(v); setPage(1) }} style={{ width: 120 }}>
            <Select.Option value="true">是</Select.Option>
            <Select.Option value="false">否</Select.Option>
          </Select>
        </Form.Item>
        <Form.Item>
          <Select placeholder="白名单" allowClear value={whiteFilter} onChange={(v) => { setWhiteFilter(v); setPage(1) }} style={{ width: 120 }}>
            <Select.Option value="true">是</Select.Option>
            <Select.Option value="false">否</Select.Option>
          </Select>
        </Form.Item>
        <Form.Item><Button onClick={() => { setQFilter(''); setStatusFilter(undefined); setBlackFilter(''); setWhiteFilter(''); setPage(1) }}>清空</Button></Form.Item>
      </Form>
      <Table rowKey="id" loading={loading} dataSource={items} size="small" pagination={{ current: page, pageSize, onChange: (p, ps) => { setPage(p); setPageSize(ps) } }} columns={[ { title: 'ID', dataIndex: 'id', width: 80 }, { title: '地址', dataIndex: 'address', ellipsis: true }, { title: '状态', dataIndex: 'status', width: 100 }, { title: '黑名单', dataIndex: 'blacklisted', width: 100, render: (v: boolean) => (v ? '是' : '否') }, { title: '白名单', dataIndex: 'whitelisted', width: 100, render: (v: boolean) => (v ? '是' : '否') }, { title: 'PnL / 余额', key: 'pnl_balance', render: (_: any, it: UserItem) => `${it.total_pnl ?? '-'} / ${it.balance ?? '-'}` }, { title: '操作', key: 'actions', width: 320, render: (_: any, it: UserItem) => (<Space wrap><Button onClick={() => openStats(it.id)}>统计</Button><Button onClick={() => onStatus(it.id, 'active')}>设为启用</Button><Button onClick={() => onStatus(it.id, 'disabled')}>禁用</Button><Button onClick={() => onBlacklist(it.id, !it.blacklisted)}>{it.blacklisted ? '移出黑名单' : '加入黑名单'}</Button><Button onClick={() => onWhitelist(it.id, !it.whitelisted)}>{it.whitelisted ? '移出白名单' : '加入白名单'}</Button></Space>) } ]} />
      <Modal open={!!statsUserId} onCancel={() => setStatsUserId(null)} onOk={() => setStatsUserId(null)} title="用户统计">
        {stats ? (<Space direction="vertical"><div>订单数：{stats.order_count ?? '-'}</div><div>累计PnL：{stats.total_pnl ?? '-'}</div><div>余额：{stats.balance ?? '-'}</div></Space>) : ('加载中…')}
      </Modal>
    </Card>
  )
}
