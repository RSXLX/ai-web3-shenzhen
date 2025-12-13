'use client'
import { Form, Input, Button, Card, Alert } from 'antd'
import { useState } from 'react'
export default function AdminLoginPage() {
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const onFinish = async (values: { email: string; password: string }) => {
    setLoading(true)
    setError(null)
    try {
      const resp = await fetch('/api/admin/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(values) })
      const data = await resp.json()
      if (!resp.ok || !data?.success) { setError(data?.error?.message || '登录失败'); return }
      window.location.href = '/admin'
    } catch (e: any) { setError(String(e?.message || e)) } finally { setLoading(false) }
  }
  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <Card title="管理员登录" style={{ width: 380 }}>
        {error && <Alert type="error" message={error} showIcon style={{ marginBottom: 12 }} />}
        <Form layout="vertical" initialValues={{ email: 'admin@kmarket.local', password: 'admin123' }} onFinish={onFinish}>
          <Form.Item name="email" label="邮箱" rules={[{ required: true }]}><Input placeholder="admin@example.com" /></Form.Item>
          <Form.Item name="password" label="密码" rules={[{ required: true }]}><Input.Password placeholder="请输入密码" /></Form.Item>
          <Button type="primary" htmlType="submit" block loading={loading}>登录</Button>
        </Form>
      </Card>
    </div>
  )
}
