import PageHeader from '@/components/admin/PageHeader';

export default function AdminDashboard() {
  return (
    <div className="space-y-6">
      <PageHeader title="管理员使用指南" description="说明各模块的操作方法与注意事项" />

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">登录与鉴权</h2>
        <ul className="list-disc pl-5 text-sm space-y-1">
          <li>访问 /admin/login 使用管理员账号登录，成功后写入 admin_token。</li>
          <li>若接口返回 401，请重新登录或检查后端地址配置（NEXT_PUBLIC_BACKEND_URL）。</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">市场管理（/admin/markets）</h2>
        <ul className="list-disc pl-5 text-sm space-y-1">
          <li>筛选区支持关键词与状态筛选，清空后重置分页。</li>
          <li>新建市场需填写标题、选项、时间与状态，创建后可上下架与结算。</li>
          <li>链上操作：可更新状态、结算、提取平台费用，以及手动绑定链上 marketId。</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">订单管理（/admin/orders）</h2>
        <ul className="list-disc pl-5 text-sm space-y-1">
          <li>支持按用户地址、市场ID与状态筛选，分页浏览订单。</li>
          <li>订单可执行取消与结算操作，结算需填写有效价格。</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">用户管理（/admin/users）</h2>
        <ul className="list-disc pl-5 text-sm space-y-1">
          <li>支持搜索地址/用户名/邮箱、状态筛选、黑白名单筛选与分页。</li>
          <li>可修改用户状态、黑白名单，并查看统计信息（订单数、PnL、余额）。</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">轮播管理（/admin/carousel）</h2>
        <ul className="list-disc pl-5 text-sm space-y-1">
          <li>支持新增卡片、启用/禁用、置顶/后移、编辑链接与删除。</li>
          <li>图片可从壁纸列表快速选择或本地上传，预览与链接校验已内置。</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">接口脚本测试</h2>
        <ul className="list-disc pl-5 text-sm space-y-1">
          <li>在前端目录运行：npx tsx scripts/admin_api_smoke.ts，进行认证/用户/市场/订单/轮播冒烟测试。</li>
          <li>可通过环境变量 FRONTEND_BASE、ADMIN_EMAIL、ADMIN_PASSWORD 进行参数化。</li>
        </ul>
      </section>
    </div>
  );
}