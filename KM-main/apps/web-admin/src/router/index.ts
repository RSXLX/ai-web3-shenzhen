import { createRouter, createWebHistory } from 'vue-router'
import type { RouteRecordRaw } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'Login',
    component: () => import('@/views/login/LoginView.vue'),
    meta: { requiresAuth: false },
  },
  {
    path: '/',
    name: 'Layout',
    component: () => import('@/components/layout/AppLayout.vue'),
    redirect: '/dashboard',
    meta: { requiresAuth: true },
    children: [
      {
        path: 'dashboard',
        name: 'Dashboard',
        component: () => import('@/views/dashboard/DashboardView.vue'),
        meta: { title: '仪表盘', icon: 'Odometer' },
      },
      {
        path: 'users',
        name: 'Users',
        component: () => import('@/views/users/UserListView.vue'),
        meta: { title: '用户管理', icon: 'User' },
      },
      {
        path: 'users/:id',
        name: 'UserDetail',
        component: () => import('@/views/users/UserDetailView.vue'),
        meta: { title: '用户详情', hidden: true },
      },
      {
        path: 'orders',
        name: 'Orders',
        component: () => import('@/views/orders/OrderListView.vue'),
        meta: { title: '订单管理', icon: 'Tickets' },
      },
      {
        path: 'orders/:id',
        name: 'OrderDetail',
        component: () => import('@/views/orders/OrderDetailView.vue'),
        meta: { title: '订单详情', hidden: true },
      },
      {
        path: 'markets',
        name: 'Markets',
        component: () => import('@/views/markets/MarketListView.vue'),
        meta: { title: '市场管理', icon: 'TrendCharts' },
      },
      {
        path: 'markets/create',
        name: 'MarketCreate',
        component: () => import('@/views/markets/MarketFormView.vue'),
        meta: { title: '创建市场', hidden: true },
      },
      {
        path: 'markets/:id',
        name: 'MarketDetail',
        component: () => import('@/views/markets/MarketDetailView.vue'),
        meta: { title: '市场详情', hidden: true },
      },
      {
        path: 'markets/:id/edit',
        name: 'MarketEdit',
        component: () => import('@/views/markets/MarketFormView.vue'),
        meta: { title: '编辑市场', hidden: true },
      },
      {
        path: 'carousel',
        name: 'Carousel',
        component: () => import('@/views/carousel/CarouselManageView.vue'),
        meta: { title: '轮播图管理', icon: 'Picture' },
      },
      {
        path: 'onchain',
        name: 'Onchain',
        component: () => import('@/views/onchain/OnchainView.vue'),
        meta: { title: '链上操作', icon: 'Link' },
      },
      {
        path: 'nba',
        name: 'NBA',
        component: () => import('@/views/nba/NbaManageView.vue'),
        meta: { title: 'NBA数据', icon: 'Basketball' },
      },
      {
        path: 'maintenance',
        name: 'Maintenance',
        component: () => import('@/views/maintenance/MaintenanceView.vue'),
        meta: { title: '系统维护', icon: 'Setting' },
      },
      {
        path: 'audit',
        name: 'Audit',
        component: () => import('@/views/audit/AuditLogView.vue'),
        meta: { title: '审计日志', icon: 'Document' },
      },
    ],
  },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
})

// 路由守卫
router.beforeEach((to, _from, next) => {
  const authStore = useAuthStore()
  
  if (to.meta.requiresAuth !== false && !authStore.isAuthenticated) {
    next({ name: 'Login', query: { redirect: to.fullPath } })
  } else if (to.name === 'Login' && authStore.isAuthenticated) {
    next({ name: 'Dashboard' })
  } else {
    next()
  }
})

export default router
