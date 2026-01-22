<template>
  <div class="recent-orders-container">
    <div class="section-header">
      <h4 class="section-title">{{ t('order.tradeHistory') || 'Recent Trades' }}</h4>
      <router-link to="/orders" class="view-all-link">
        {{ t('home.viewAll') || 'View All' }} →
      </router-link>
    </div>
    
    <div v-if="loading" class="loading-state">
      <span class="spinner"></span>
      {{ t('common.loading') || 'Loading...' }}
    </div>
    
    <div v-else-if="orders.length === 0" class="empty-state">
      <span class="empty-icon">📋</span>
      <p>{{ t('order.noClosedOrders') || 'No orders yet' }}</p>
      <router-link to="/sport" class="start-trading-btn">
        {{ t('common.startTrading') || 'Start Trading' }}
      </router-link>
    </div>
    
    <div v-else class="orders-list">
      <div 
        v-for="order in displayOrders" 
        :key="order.id" 
        class="order-item"
        :class="getOrderClass(order)"
      >
        <div class="order-left">
          <div class="order-icon" :class="getStatusClass(order)">
            {{ getStatusIcon(order) }}
          </div>
          <div class="order-info">
            <div class="order-market">
              {{ getMarketName(order) }}
            </div>
            <div class="order-meta">
              <span class="order-option">{{ getOptionLabel(order) }}</span>
              <span class="order-time">{{ formatTime(order.created_at) }}</span>
            </div>
          </div>
        </div>
        <div class="order-right">
          <div class="order-stake">${{ Number(order.amount || 0).toFixed(2) }}</div>
          <div class="order-pnl" :class="getPnlClass(order)">
            {{ formatPnl(order) }}
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { useUserStore } from '../../stores/user';
import { getOrders } from '../../api/user';

interface Props {
  limit?: number;
}

const props = withDefaults(defineProps<Props>(), {
  limit: 5
});

const { t } = useI18n();
const userStore = useUserStore();
const orders = ref<any[]>([]);
const loading = ref(true);

const displayOrders = computed(() => {
  return orders.value.slice(0, props.limit);
});

onMounted(async () => {
  if (userStore.walletAddress) {
    try {
      const response = await getOrders(
        userStore.walletAddress, 
        { page: 1, page_size: 10 }, 
        userStore.token || undefined
      );
      orders.value = response.orders || [];
    } catch (e) {
      console.error('Failed to load orders:', e);
    } finally {
      loading.value = false;
    }
  } else {
    loading.value = false;
  }
});

function getMarketName(order: any): string {
  // 简化显示
  if (order.market_title) return order.market_title;
  return `Market #${order.market_id}`;
}

function getOptionLabel(order: any): string {
  return order.option === 0 ? 'Home' : 'Away';
}

function getStatusIcon(order: any): string {
  if (order.status === 'placed') return '⏳';
  if (order.status === 'settled') {
    return Number(order.close_pnl || 0) >= 0 ? '✅' : '❌';
  }
  if (order.status === 'cancelled') return '🚫';
  return '📋';
}

function getStatusClass(order: any): string {
  if (order.status === 'placed') return 'pending';
  if (order.status === 'settled') {
    return Number(order.close_pnl || 0) >= 0 ? 'win' : 'loss';
  }
  return '';
}

function getOrderClass(order: any): string {
  if (order.status === 'settled') {
    return Number(order.close_pnl || 0) >= 0 ? 'won' : 'lost';
  }
  return '';
}

function getPnlClass(order: any): string {
  if (order.status !== 'settled') return '';
  return Number(order.close_pnl || 0) >= 0 ? 'positive' : 'negative';
}

function formatPnl(order: any): string {
  if (order.status === 'placed') return 'Open';
  if (order.status !== 'settled') return '-';
  const pnl = Number(order.close_pnl || 0);
  return `${pnl >= 0 ? '+' : ''}$${pnl.toFixed(2)}`;
}

function formatTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffHours / 24);
  
  if (diffHours < 1) return 'Just now';
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString();
}
</script>

<style scoped>
.recent-orders-container {
  background: var(--bg-card);
  border: 1px solid var(--border-main);
  border-radius: 0.75rem;
  padding: 1rem;
}

.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1rem;
}

.section-title {
  font-size: 1rem;
  font-weight: 600;
  color: var(--text-primary);
  margin: 0;
}

.view-all-link {
  font-size: 0.75rem;
  color: var(--color-brand);
  text-decoration: none;
  font-weight: 500;
}

.view-all-link:hover {
  text-decoration: underline;
}

.loading-state,
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 2rem;
  color: var(--text-secondary);
}

.spinner {
  width: 20px;
  height: 20px;
  border: 2px solid var(--border-main);
  border-top-color: var(--color-brand);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
  margin-bottom: 0.5rem;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.empty-icon {
  font-size: 2rem;
  margin-bottom: 0.5rem;
  opacity: 0.5;
}

.empty-state p {
  margin: 0 0 1rem;
  color: var(--text-tertiary);
}

.start-trading-btn {
  padding: 0.5rem 1rem;
  background: var(--color-brand);
  color: white;
  border-radius: 0.5rem;
  text-decoration: none;
  font-size: 0.875rem;
  font-weight: 500;
}

.orders-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.order-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem;
  background: var(--bg-secondary);
  border-radius: 0.5rem;
  border-left: 3px solid transparent;
  transition: all 0.2s;
}

.order-item:hover {
  background: var(--bg-tertiary);
}

.order-item.won {
  border-left-color: var(--color-success);
}

.order-item.lost {
  border-left-color: var(--color-error);
}

.order-left {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.order-icon {
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: var(--bg-tertiary);
  font-size: 0.875rem;
}

.order-icon.win { background: rgba(34, 197, 94, 0.2); }
.order-icon.loss { background: rgba(239, 68, 68, 0.2); }
.order-icon.pending { background: rgba(234, 179, 8, 0.2); }

.order-info {
  display: flex;
  flex-direction: column;
}

.order-market {
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--text-primary);
}

.order-meta {
  display: flex;
  gap: 0.5rem;
  font-size: 0.75rem;
  color: var(--text-tertiary);
}

.order-right {
  text-align: right;
}

.order-stake {
  font-size: 0.875rem;
  color: var(--text-secondary);
}

.order-pnl {
  font-size: 0.875rem;
  font-weight: 600;
}

.order-pnl.positive {
  color: var(--color-success);
}

.order-pnl.negative {
  color: var(--color-error);
}
</style>
