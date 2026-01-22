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
        meta: { title: 'dashboard.title', icon: 'Odometer' },
      },
      {
        path: 'users',
        name: 'Users',
        component: () => import('@/views/users/UserListView.vue'),
        meta: { title: 'users.title', icon: 'User' },
      },
      {
        path: 'users/:id',
        name: 'UserDetail',
        component: () => import('@/views/users/UserDetailView.vue'),
        meta: { title: 'users.detail.title', hidden: true },
      },
      {
        path: 'orders',
        name: 'Orders',
        component: () => import('@/views/orders/OrderListView.vue'),
        meta: { title: 'orders.title', icon: 'Tickets' },
      },
      {
        path: 'orders/:id',
        name: 'OrderDetail',
        component: () => import('@/views/orders/OrderDetailView.vue'),
        meta: { title: 'orders.detail_page_title', hidden: true },
      },
      {
        path: 'markets',
        name: 'Markets',
        component: () => import('@/views/markets/MarketListView.vue'),
        meta: { title: 'markets.title', icon: 'TrendCharts' },
      },
      {
        path: 'markets/create',
        name: 'MarketCreate',
        component: () => import('@/views/markets/MarketFormView.vue'),
        meta: { title: 'markets.create', hidden: true },
      },
      {
        path: 'markets/:id',
        name: 'MarketDetail',
        component: () => import('@/views/markets/MarketDetailView.vue'),
        meta: { title: 'markets.detail', hidden: true },
      },
      {
        path: 'markets/:id/edit',
        name: 'MarketEdit',
        component: () => import('@/views/markets/MarketFormView.vue'),
        meta: { title: 'markets.edit', hidden: true },
      },
      {
        path: 'carousel',
        name: 'Carousel',
        component: () => import('@/views/carousel/CarouselManageView.vue'),
        meta: { title: 'carousel.title', icon: 'Picture' },
      },
      {
        path: 'onchain',
        name: 'Onchain',
        component: () => import('@/views/onchain/OnchainView.vue'),
        meta: { title: 'onchain.title', icon: 'Link' },
      },
      {
        path: 'nba',
        name: 'NBA',
        component: () => import('@/views/nba/NbaManageView.vue'),
        meta: { title: 'nba.title', icon: 'Basketball' },
      },
      {
        path: 'maintenance',
        name: 'Maintenance',
        component: () => import('@/views/maintenance/MaintenanceView.vue'),
        meta: { title: 'maintenance.title', icon: 'Setting' },
      },
      {
        path: 'audit',
        name: 'Audit',
        component: () => import('@/views/audit/AuditLogView.vue'),
        meta: { title: 'audit.title', icon: 'Document' },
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
