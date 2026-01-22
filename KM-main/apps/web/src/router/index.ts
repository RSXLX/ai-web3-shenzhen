import { createRouter, createWebHistory } from 'vue-router';
import HomeView from '../views/HomeView.vue';
import SportView from '../views/SportView.vue';
import StatsView from '../views/StatsView.vue';
import SettingsView from '../views/SettingsView.vue';
import SportDetailView from '../views/sport/SportDetailView.vue';
import OrderView from '../views/person/OrderView.vue';

const routes = [
  {
    path: '/',
    name: 'Home',
    component: HomeView
  },
  {
    path: '/sports',
    name: 'Sports',
    component: SportView
  },
  {
    path: '/sports/:id',
    name: 'SportDetail',
    component: SportDetailView
  },
  {
    path: '/v2/sports/:id',
    name: 'SportDetailV2',
    component: () => import('../views/sport/SportDetailViewV2.vue')
  },
  {
    path: '/stats',
    name: 'Stats',
    component: StatsView
  },
  {
    path: '/settings',
    name: 'Settings',
    component: SettingsView
  },
  {
    path: '/orders',
    name: 'Orders',
    component: OrderView
  },
  {
    path: '/profile',
    name: 'Profile',
    component: () => import('../views/ProfileView.vue')
  },
  {
    path: '/rewards',
    name: 'Rewards',
    component: () => import('../views/RewardsView.vue')
  },
  {
    path: '/leaderboard',
    name: 'Leaderboard',
    component: () => import('../views/LeaderboardView.vue')
  }
];

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(_to, _from, savedPosition) {
    // If there is a saved position (e.g. when using back button), return to it
    if (savedPosition) {
      return savedPosition;
    } else {
      // Otherwise scroll to top
      return { top: 0 };
    }
  }
});

export default router;