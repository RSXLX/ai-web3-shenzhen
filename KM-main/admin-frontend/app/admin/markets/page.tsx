'use client'
import { useEffect, useState } from 'react'
import { Table, Form, Input, Select, Button, Space, Modal, Alert, Card } from 'antd'
import CreateNbaMarketModal from '@/components/admin/CreateNbaMarketModal'
const { Option } = Select
type MarketItem = { id: number; market_id: number; title: string; status: string; option_a: string; option_b: string; start_time?: string; end_time?: string }
export default function AdminMarketsPage() {
  const [items, setItems] = useState<MarketItem[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [statusFilter, setStatusFilter] = useState<string | undefined>(undefined)
  const [qFilter, setQFilter] = useState('')
  const [showCreate, setShowCreate] = useState(false)
  const [bindForm, setBindForm] = useState({ local_id: '', onchain_market_id: '', contract_address: '' })
  const load = async () => { setLoading(true); setError(null); try { const params = new URLSearchParams(); params.set('page', String(page)); params.set('limit', String(pageSize)); if (statusFilter) params.set('status', statusFilter); if (qFilter.trim()) params.set('q', qFilter.trim()); const resp = await fetch(`/api/admin/markets${params.toString() ? `?${params.toString()}` : ''}`); const data = await resp.json(); const list = (data?.data?.items || []) as any[]; setItems(list.map((x) => ({ id: Number(x.id), market_id: Number(x.market_id), title: String(x.title||''), status: String(x.status||''), option_a: String(x.option_a||''), option_b: String(x.option_b||''), start_time: x.start_time, end_time: x.end_time }))) } catch (e: any) { setError(String(e?.message || e)) } finally { setLoading(false) } }
  useEffect(() => { load() }, [page, pageSize, statusFilter, qFilter])
  const onDeactivate = async (id: number) => { setError(null); try { await fetch(`/api/admin/markets/${id}/deactivate`, { method: 'POST' }); await load() } catch (e: any) { setError(String(e?.message || e)) } }
  const onSettle = async (id: number, winningOption: number) => { setError(null); try { await fetch(`/api/admin/markets/${id}/settle`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ winning_option: winningOption }) }); await load() } catch (e: any) { setError(String(e?.message || e)) } }
  const onFinishSim = async (it: MarketItem) => {
    setError(null)
    try {
      const homeStr = window.prompt('请输入主队比分', '100') || '0'
      const awayStr = window.prompt('请输入客队比分', '90') || '0'
      const home = Number(homeStr)
      const away = Number(awayStr)
      const origin = (process.env.NEXT_PUBLIC_BACKEND_URL || (process.env.NEXT_PUBLIC_API_BASE_URL || '').replace(/\/?api\/v1\/?$/, '') || 'http://localhost:8080') as string
      await fetch(`${origin}/api/v1/sports/live/finish`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ market_id: String(it.market_id), home, away }) })
      await load()
    } catch (e: any) { setError(String(e?.message || e)) }
  }
  const onBind = async () => { setError(null); try { const localId = Number(bindForm.local_id||'0'); const onchainId = Number(bindForm.onchain_market_id||'0'); const addr = bindForm.contract_address||''; if (!localId || !onchainId || !addr) throw new Error('参数不完整'); await fetch(`/api/admin/markets/${localId}/bind_onchain`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ onchain_market_id: onchainId, contract_address: addr }) }); await load() } catch (e: any) { setError(String(e?.message || e)) } }
  return (
    <Space direction="vertical" style={{ width: '100%' }}>
      <Card title="市场管理">
        {error && <Alert type="error" message={error} showIcon style={{ marginBottom: 12 }} />}
        <Form layout="inline" onFinish={() => setPage(1)}>
          <Form.Item><Input placeholder="关键词" value={qFilter} onChange={e => { setQFilter(e.target.value); setPage(1) }} style={{ width: 256 }} /></Form.Item>
          <Form.Item>
            <Select placeholder="状态" allowClear value={statusFilter} onChange={(v) => { setStatusFilter(v); setPage(1) }} style={{ width: 160 }}>
              <Option value="pending">pending</Option>
              <Option value="active">active</Option>
              <Option value="settled">settled</Option>
              <Option value="cancelled">cancelled</Option>
            </Select>
          </Form.Item>
          <Form.Item><Button onClick={() => { setQFilter(''); setStatusFilter(undefined); setPage(1) }}>清空</Button></Form.Item>
          <Form.Item><Button type="primary" onClick={() => setShowCreate(true)}>新建市场（高级）</Button></Form.Item>
          <Form.Item><Button onClick={async ()=>{ try { const resp = await fetch('/api/admin/nba/simulate-market', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ duration_secs: 180 }) }); const data = await resp.json(); if (!resp.ok || !data?.success) throw new Error(data?.error?.message || '模拟失败'); await load() } catch (e: any) { setError(String(e?.message || e)) } }}>生成NBA模拟市场</Button></Form.Item>
        </Form>
        <Table rowKey="id" loading={loading} dataSource={items} size="small" pagination={{ current: page, pageSize, onChange: (p, ps) => { setPage(p); setPageSize(ps) } }} columns={[ { title: 'ID', dataIndex: 'id', width: 80 }, { title: '业务ID', dataIndex: 'market_id', width: 100 }, { title: '标题', dataIndex: 'title', ellipsis: true }, { title: '状态', dataIndex: 'status', width: 100 }, { title: '选项', key: 'opts', render: (_: any, it: MarketItem) => `${it.option_a} / ${it.option_b}` }, { title: '操作', key: 'actions', width: 360, render: (_: any, it: MarketItem) => (<Space wrap><Button onClick={() => onDeactivate(it.id)}>停用</Button><Button onClick={() => onSettle(it.id, 0)}>结算A</Button><Button onClick={() => onSettle(it.id, 1)}>结算B</Button><Button onClick={() => onSettle(it.id, 3)}>平局</Button><Button onClick={() => onFinishSim(it)}>结束模拟(自动结算)</Button></Space>) } ]} />
      </Card>
      <Card title="绑定链上市场">
        <Form layout="inline" onFinish={onBind}>
          <Form.Item><Input placeholder="本地ID" value={bindForm.local_id} onChange={e => setBindForm({ ...bindForm, local_id: e.target.value })} style={{ width: 160 }} /></Form.Item>
          <Form.Item><Input placeholder="链上ID" value={bindForm.onchain_market_id} onChange={e => setBindForm({ ...bindForm, onchain_market_id: e.target.value })} style={{ width: 160 }} /></Form.Item>
          <Form.Item><Input placeholder="合约地址" value={bindForm.contract_address} onChange={e => setBindForm({ ...bindForm, contract_address: e.target.value })} style={{ width: 280 }} /></Form.Item>
          <Form.Item><Button type="primary" htmlType="submit">绑定</Button></Form.Item>
        </Form>
      </Card>
      {showCreate && (<CreateNbaMarketModal open={showCreate} onClose={() => setShowCreate(false)} onSuccess={async ()=>{ await load() }} />)}
    </Space>
  )
}
