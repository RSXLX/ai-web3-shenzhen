'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Layout, ConfigProvider, Menu } from 'antd'
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const items = [
    { key: '/admin', label: <Link href="/admin">概览</Link> },
    { key: '/admin/markets', label: <Link href="/admin/markets">市场</Link> },
    { key: '/admin/orders', label: <Link href="/admin/orders">订单</Link> },
    { key: '/admin/users', label: <Link href="/admin/users">用户</Link> },
    { key: '/admin/carousel', label: <Link href="/admin/carousel">轮播</Link> },
    { key: '/admin/login', label: <Link href="/admin/login">登录</Link> },
  ]
  return (
    <ConfigProvider theme={{ token: { borderRadius: 8 }, components: { Table: { cellPaddingBlock: 8 } } }} componentSize="small">
      <Layout style={{ minHeight: '100vh' }}>
        <Layout.Header style={{ display: 'flex', alignItems: 'center' }}>
          <div style={{ color: 'white', fontWeight: 600, marginRight: 24 }}>KMarket 管理端</div>
          <Menu theme="dark" mode="horizontal" selectedKeys={[items.find(i=>pathname.startsWith(i.key))?.key || '/admin']} items={items} style={{ flex: 1 }} />
        </Layout.Header>
        <Layout.Content style={{ maxWidth: 1120, margin: '24px auto', padding: '0 24px' }}>
          {children}
        </Layout.Content>
      </Layout>
    </ConfigProvider>
  )
}
