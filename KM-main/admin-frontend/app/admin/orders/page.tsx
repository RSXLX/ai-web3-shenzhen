'use client'
import { useEffect, useState } from 'react'
import { Table, Form, Input, DatePicker, Select, Button, Space, Card, Alert } from 'antd'
import dayjs from 'dayjs'
type OrderItem = { id: number; order_id: number; wallet_address: string; market_id: number; fixture_id: number; amount: string; odds: string; option: number; status: string; created_at?: string; updated_at?: string; closed_at?: string | null; close_price?: string | null; close_pnl?: string | null }
export default function AdminOrdersPage() {
  const [items, setItems] = useState<OrderItem[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [statusFilter, setStatusFilter] = useState<string | undefined>(undefined)
  const [userFilter, setUserFilter] = useState('')
  const [marketFilter, setMarketFilter] = useState('')
  const [dateBegin, setDateBegin] = useState<string>('')
  const [dateEnd, setDateEnd] = useState<string>('')
  const [sortBy, setSortBy] = useState('created_at')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc')
  const load = async () => { setLoading(true); setError(null); try { const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null; const params = new URLSearchParams(); params.set('page', String(page)); params.set('limit', String(pageSize)); if (statusFilter) params.set('status', statusFilter); if (userFilter.trim()) params.set('user', userFilter.trim()); if (marketFilter.trim()) params.set('market_id', marketFilter.trim()); if (dateBegin) params.set('date_begin', new Date(dateBegin).toISOString()); if (dateEnd) params.set('date_end', new Date(dateEnd).toISOString()); if (sortBy) params.set('sort_by', sortBy); if (sortDir) params.set('sort_dir', sortDir); const resp = await fetch(`/api/admin/orders${params.toString() ? `?${params.toString()}` : ''}`, { headers: token ? { authorization: `Bearer ${token}` } : undefined }); const data = await resp.json(); const list = (data?.data?.items || []) as any[]; setItems(list.map((x) => ({ id: Number(x.id), order_id: Number(x.order_id), wallet_address: String(x.wallet_address || ''), market_id: Number(x.market_id), fixture_id: Number(x.fixture_id), amount: String(x.amount), odds: String(x.odds), option: Number(x.option), status: String(x.status || ''), created_at: x.created_at, updated_at: x.updated_at, closed_at: x.closed_at, close_price: x.close_price, close_pnl: x.close_pnl }))) } catch (e: any) { setError(String(e?.message || e)) } finally { setLoading(false) } }
  useEffect(() => { load() }, [page, pageSize, statusFilter, userFilter, marketFilter, dateBegin, dateEnd, sortBy, sortDir])
  const onCancel = async (id: number) => { setError(null); const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null; const resp = await fetch(`/api/admin/orders/${id}/cancel`, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ reason: 'admin_cancel' }) }); const data = await resp.json(); if (!resp.ok || !data?.success) { setError(data?.error?.message || '取消失败'); return } await load() }
  const onSettle = async (id: number) => { setError(null); const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null; const resp = await fetch(`/api/admin/orders/${id}/settle`, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ closed_at: new Date().toISOString() }) }); const data = await resp.json(); if (!resp.ok || !data?.success) { setError(data?.error?.message || '结算失败'); return } await load() }
  return (
    <Card title="订单管理">
      {error && <Alert type="error" message={error} showIcon style={{ marginBottom: 12 }} />}
      <Form layout="inline" onFinish={() => setPage(1)}>
        <Form.Item><Input placeholder="用户地址" value={userFilter} onChange={e => { setUserFilter(e.target.value); setPage(1) }} style={{ width: 256 }} /></Form.Item>
        <Form.Item><Input placeholder="市场ID" value={marketFilter} onChange={e => { setMarketFilter(e.target.value); setPage(1) }} style={{ width: 160 }} /></Form.Item>
        <Form.Item><DatePicker showTime placeholder="开始时间" value={dateBegin ? dayjs(dateBegin) : undefined} onChange={(v) => { setDateBegin(v ? v.toISOString() : ''); setPage(1) }} /></Form.Item>
        <Form.Item><DatePicker showTime placeholder="结束时间" value={dateEnd ? dayjs(dateEnd) : undefined} onChange={(v) => { setDateEnd(v ? v.toISOString() : ''); setPage(1) }} /></Form.Item>
        <Form.Item>
          <Select placeholder="状态" allowClear value={statusFilter} onChange={(v) => { setStatusFilter(v); setPage(1) }} style={{ width: 160 }}>
            <Select.Option value="placed">placed</Select.Option>
            <Select.Option value="settled">settled</Select.Option>
            <Select.Option value="cancelled">cancelled</Select.Option>
          </Select>
        </Form.Item>
        <Form.Item>
          <Select value={sortBy} onChange={(v) => { setSortBy(v); setPage(1) }} style={{ width: 160 }}>
            <Select.Option value="created_at">创建时间</Select.Option>
            <Select.Option value="updated_at">更新时间</Select.Option>
            <Select.Option value="closed_at">关闭时间</Select.Option>
            <Select.Option value="amount">金额</Select.Option>
            <Select.Option value="odds">赔率</Select.Option>
          </Select>
        </Form.Item>
        <Form.Item>
          <Select value={sortDir} onChange={(v) => { setSortDir(v as any); setPage(1) }} style={{ width: 120 }}>
            <Select.Option value="desc">降序</Select.Option>
            <Select.Option value="asc">升序</Select.Option>
          </Select>
        </Form.Item>
        <Form.Item><Button onClick={() => { setUserFilter(''); setMarketFilter(''); setStatusFilter(undefined); setDateBegin(''); setDateEnd(''); setSortBy('created_at'); setSortDir('desc'); setPage(1) }}>清空</Button></Form.Item>
      </Form>
      <Table rowKey="id" loading={loading} dataSource={items} size="small" pagination={{ current: page, pageSize, onChange: (p, ps) => { setPage(p); setPageSize(ps) } }} columns={[ { title: 'ID', dataIndex: 'id', width: 80 }, { title: '订单ID', dataIndex: 'order_id', width: 100 }, { title: '用户', dataIndex: 'wallet_address', ellipsis: true }, { title: '市场', key: 'market', render: (_: any, it: OrderItem) => `${it.market_id} / ${it.fixture_id}` }, { title: '金额/赔率', key: 'amount_odds', render: (_: any, it: OrderItem) => `${it.amount} @ ${it.odds}` }, { title: '状态', dataIndex: 'status', width: 100 }, { title: '结算', key: 'settle', render: (_: any, it: OrderItem) => `${it.close_price ?? '-'} / ${it.close_pnl ?? '-'}` }, { title: '操作', key: 'actions', width: 240, render: (_: any, it: OrderItem) => (<Space wrap><Button onClick={() => onCancel(it.id)}>取消</Button><Button onClick={() => onSettle(it.id)}>结算</Button></Space>) } ]} />
    </Card>
  )
}
