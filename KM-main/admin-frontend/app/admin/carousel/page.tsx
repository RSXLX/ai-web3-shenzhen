'use client'
import { useEffect, useMemo, useState } from 'react'
import { Table, Form, Input, Button, Card, Alert, Select, Modal, Space, Switch, InputNumber } from 'antd'
type CarouselItem = { id: string; title: string; subtitle?: string; imageUrl: string; href: string; order: number; enabled: boolean }
export default function CarouselAdminPage() {
  const [items, setItems] = useState<CarouselItem[]>([])
  const [loading, setLoading] = useState<boolean>(true)
  const [error, setError] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [editOpen, setEditOpen] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [editHref, setEditHref] = useState('')
  const [editError, setEditError] = useState<string | null>(null)
  const validateHref = (href: string) => { const v = href.trim(); if (!v) return '链接不能为空'; const isAbsolute = /^https?:\/\//i.test(v); const isRelative = v.startsWith('/'); if (!isAbsolute && !isRelative) return '链接不合法'; return null }
  const fetchItems = async () => {
    try {
      setLoading(true); setError(null)
      const raw = await fetch('/api/admin/carousel').then(r => r.json())
      const payload = raw?.data ?? raw
      const list: any[] = Array.isArray(payload?.items) ? payload.items : Array.isArray(raw?.items) ? raw.items : []
      const mapped: CarouselItem[] = list.map((it) => ({ id: String(it.id || ''), title: String(it.title || ''), subtitle: it.subtitle || undefined, imageUrl: String(it.image_url || it.imageUrl || ''), href: String(it.href || ''), order: Number(it.order || 1), enabled: Boolean(it.enabled ?? true) }))
      setItems(mapped)
    } catch (e: any) { setError(e?.message || 'fetch_failed') } finally { setLoading(false) }
  }
  useEffect(() => { fetchItems() }, [])
  const onCreate = async (payload: { title: string; subtitle?: string; imageUrl: string; href: string; order: number; enabled: boolean }) => { const body = { title: payload.title, subtitle: payload.subtitle, image_url: payload.imageUrl, href: payload.href, order: payload.order, enabled: payload.enabled }; const json = await fetch('/api/admin/carousel', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json()); if (json?.success !== false) fetchItems() }
  const onUpdate = async (payload: { id: string; title?: string; subtitle?: string; imageUrl?: string; href?: string; order?: number; enabled?: boolean }) => { const body: any = { id: payload.id }; if (payload.title != null) body.title = payload.title; if (payload.subtitle != null) body.subtitle = payload.subtitle; if (payload.imageUrl != null) body.image_url = payload.imageUrl; if (payload.href != null) body.href = payload.href; if (payload.order != null) body.order = payload.order; if (payload.enabled != null) body.enabled = payload.enabled; const json = await fetch(`/api/admin/carousel/${payload.id}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json()); if (json?.success !== false) fetchItems() }
  const onDelete = async (id: string) => { const json = await fetch(`/api/admin/carousel/${id}`, { method: 'DELETE' }).then(r => r.json()); if (json?.success !== false) fetchItems() }
  const sorted = useMemo(() => [...items].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)), [items])
  const filtered = useMemo(() => sorted.filter(it => { const okQ = q.trim() ? (it.title.toLowerCase().includes(q.toLowerCase()) || it.href.toLowerCase().includes(q.toLowerCase())) : true; const okS = status ? ((status === 'enabled' && it.enabled) || (status === 'disabled' && !it.enabled)) : true; return okQ && okS }), [sorted, q, status])
  const pageItems = useMemo(() => filtered.slice((page - 1) * pageSize, page * pageSize), [filtered, page, pageSize])
  const total = filtered.length
  return (
    <Space direction="vertical" style={{ width: '100%' }}>
      <Card title="新增轮播">
        {error && <Alert type="error" message={error} showIcon style={{ marginBottom: 12 }} />}
        <Form layout="inline" onFinish={(values: any) => onCreate({ title: values.title, subtitle: values.subtitle, imageUrl: values.imageUrl, href: values.href, order: values.order ?? 1, enabled: !!values.enabled })}>
          <Form.Item name="title" label="标题" rules={[{ required: true }]}><Input style={{ width: 240 }} /></Form.Item>
          <Form.Item name="subtitle" label="副标题"><Input style={{ width: 240 }} /></Form.Item>
          <Form.Item name="imageUrl" label="图片地址" rules={[{ required: true }]}><Input style={{ width: 280 }} placeholder="/api/wallpaper/wallhaven-4l33el_1920x1080.png" /></Form.Item>
          <Form.Item name="href" label="跳转链接" rules={[{ required: true }]}><Input style={{ width: 280 }} placeholder="/sports-betting?league=NBA" /></Form.Item>
          <Form.Item name="order" label="排序"><InputNumber min={1} /></Form.Item>
          <Form.Item name="enabled" label="启用" valuePropName="checked"><Switch /></Form.Item>
          <Form.Item><Button type="primary" htmlType="submit">新增</Button></Form.Item>
        </Form>
      </Card>
      <Card title="轮播列表">
        <Form layout="inline" onFinish={() => setPage(1)}>
          <Form.Item><Input placeholder="搜索" value={q} onChange={e => { setQ(e.target.value); setPage(1) }} style={{ width: 240 }} /></Form.Item>
          <Form.Item>
            <Select placeholder="状态" allowClear value={status} onChange={v => { setStatus(v); setPage(1) }} style={{ width: 160 }}>
              <Select.Option value="enabled">启用</Select.Option>
              <Select.Option value="disabled">停用</Select.Option>
            </Select>
          </Form.Item>
          <Form.Item><Button onClick={() => { setQ(''); setStatus(''); setPage(1) }}>清空</Button></Form.Item>
        </Form>
        <Table rowKey="id" loading={loading} dataSource={pageItems} size="small" pagination={{ current: page, pageSize, total, onChange: (p, ps) => { setPage(p); setPageSize(ps) } }} columns={[ { title: '标题', dataIndex: 'title', ellipsis: true }, { title: '副标题', dataIndex: 'subtitle', ellipsis: true }, { title: '图片', key: 'image', render: (_: any, it: CarouselItem) => (<img src={it.imageUrl} alt={it.title} style={{ height: 40, width: 72, objectFit: 'cover', borderRadius: 4 }} />) }, { title: '链接', dataIndex: 'href' }, { title: '排序', dataIndex: 'order', width: 80 }, { title: '状态', key: 'enabled', width: 80, render: (_: any, it: CarouselItem) => (it.enabled ? '启用' : '停用') }, { title: '操作', key: 'actions', width: 280, render: (_: any, it: CarouselItem) => (<Space wrap><Button onClick={() => onUpdate({ id: it.id, enabled: !it.enabled })}>{it.enabled ? '停用' : '启用'}</Button><Button onClick={() => onUpdate({ id: it.id, order: 1 })}>置顶</Button><Button onClick={() => onUpdate({ id: it.id, order: it.order + 1 })}>后移</Button><Button onClick={() => { setEditOpen(true); setEditId(it.id); setEditHref(it.href); setEditError(null) }}>编辑链接</Button><Button danger onClick={() => onDelete(it.id)}>删除</Button></Space>) } ]} />
        <Modal open={editOpen} onCancel={() => { setEditOpen(false); setEditId(null); setEditHref(''); setEditError(null) }} onOk={async () => { const err = validateHref(editHref); setEditError(err); if (err || !editId) return; await onUpdate({ id: editId, href: editHref.trim() }); setEditOpen(false); setEditId(null); setEditHref(''); setEditError(null) }} title="编辑链接">
          <Space direction="vertical" style={{ width: '100%' }}>
            <Input value={editHref} onChange={(e) => { const v = e.target.value; setEditHref(v); setEditError(validateHref(v)) }} placeholder="https://... 或 /path" />
            {editError && <Alert type="error" message={editError} showIcon />}
            {editHref && <div>预览: <a href={editHref} target="_blank" rel="noreferrer">{editHref}</a></div>}
          </Space>
        </Modal>
      </Card>
    </Space>
  )
}
