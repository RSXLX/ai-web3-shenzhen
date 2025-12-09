import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
export default function AdminHomePage() { const token = cookies().get('admin_token')?.value; if (!token) redirect('/admin/login'); return (<div className="space-y-4"><h1 className="text-xl font-semibold">管理员使用指南（MVP）</h1><ul className="list-disc pl-5 text-sm space-y-1"><li>使用导航进入各模块，登录后可访问管理页。</li><li>当前为独立端口/域名运行，主站不提供进入管理端的入口。</li><li>接口基址由 NEXT_PUBLIC_API_BASE_URL 配置，指向后端 /api/v1/admin/*。</li></ul></div>) }
