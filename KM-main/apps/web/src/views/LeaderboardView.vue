<template>
  <div class="leaderboard-view">
    <!-- 页面标题 -->
    <div class="page-header">
      <h1>
        <span class="title-icon">🏆</span>
        {{ t('leaderboard.title') }}
      </h1>
      <p>{{ t('leaderboard.description') }}</p>
    </div>

    <!-- 时间筛选 -->
    <div class="time-filter">
      <button 
        v-for="period in periods" 
        :key="period.value"
        :class="['period-btn', { active: activePeriod === period.value }]"
        @click="changePeriod(period.value)"
      >
        {{ t(period.label) }}
      </button>
    </div>

    <!-- 排行榜表格 -->
    <div class="leaderboard-table-container">
      <div v-if="loading" class="loading-state">
        <div class="skeleton-row" v-for="i in 10" :key="i"></div>
      </div>

      <table v-else class="leaderboard-table">
        <thead>
          <tr>
            <th>{{ t('leaderboard.rank') }}</th>
            <th>{{ t('leaderboard.trader') }}</th>
            <th>{{ t('leaderboard.pnl') }}</th>
            <th>{{ t('leaderboard.winRate') }}</th>
            <th>{{ t('leaderboard.trades') }}</th>
            <th>{{ t('leaderboard.trend') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr 
            v-for="trader in traders" 
            :key="trader.address"
            class="trader-row"
          >
            <td class="rank-cell">
              <span :class="['rank', getRankClass(trader.rank)]">
                {{ getRankIcon(trader.rank) || trader.rank }}
              </span>
            </td>
            <td class="address-cell">
              <span class="address">{{ formatAddress(trader.address) }}</span>
              <button class="copy-btn" @click="copyAddress(trader.address)" title="Copy address">
                📋
              </button>
            </td>
            <td class="pnl-cell">
              <span :class="['pnl', { positive: trader.pnl >= 0, negative: trader.pnl < 0 }]">
                {{ formatPnl(trader.pnl) }}
              </span>
            </td>
            <td class="winrate-cell">
              <div class="winrate-bar">
                <div class="winrate-fill" :style="{ width: `${Math.min(trader.winRate, 100)}%` }"></div>
              </div>
              <span class="winrate-text">{{ trader.winRate }}%</span>
            </td>
            <td class="trades-cell">{{ trader.trades }}</td>
            <td class="trend-cell">
              <span :class="['trend', getTrendClass(trader.trend)]">
                {{ getTrendIcon(trader.trend) }} {{ Math.abs(trader.trend) }}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- 分页 -->
    <div class="pagination" v-if="totalPages > 1">
      <button 
        class="page-btn" 
        :disabled="currentPage === 1"
        @click="changePage(currentPage - 1)"
      >
        ←
      </button>
      
      <template v-for="page in visiblePages" :key="page">
        <button 
          v-if="page !== '...'"
          :class="['page-btn', { active: currentPage === page }]"
          @click="changePage(page as number)"
        >
          {{ page }}
        </button>
        <span v-else class="page-ellipsis">...</span>
      </template>
      
      <button 
        class="page-btn" 
        :disabled="currentPage === totalPages"
        @click="changePage(currentPage + 1)"
      >
        →
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { getLeaderboard, type TraderRank } from '@/api/leaderboard';

const { t } = useI18n();

// 时间周期配置
const periods = [
  { value: 'today', label: 'leaderboard.today' },
  { value: 'week', label: 'leaderboard.thisWeek' },
  { value: 'month', label: 'leaderboard.thisMonth' },
  { value: 'all', label: 'leaderboard.allTime' }
];

// 状态
const activePeriod = ref('all');
const loading = ref(true);
const traders = ref<TraderRank[]>([]);
const currentPage = ref(1);
const pageSize = 20;
const totalItems = ref(0);

// 计算总页数
const totalPages = computed(() => Math.ceil(totalItems.value / pageSize));

// 计算可见页码
const visiblePages = computed(() => {
  const pages: (number | string)[] = [];
  const total = totalPages.value;
  const current = currentPage.value;
  
  if (total <= 7) {
    for (let i = 1; i <= total; i++) pages.push(i);
  } else {
    if (current <= 3) {
      pages.push(1, 2, 3, 4, '...', total);
    } else if (current >= total - 2) {
      pages.push(1, '...', total - 3, total - 2, total - 1, total);
    } else {
      pages.push(1, '...', current - 1, current, current + 1, '...', total);
    }
  }
  
  return pages;
});

// 加载排行榜数据
async function loadLeaderboard() {
  loading.value = true;
  try {
    const response = await getLeaderboard(activePeriod.value, currentPage.value, pageSize);
    if (response.ok) {
      traders.value = response.traders;
      totalItems.value = response.total;
    }
  } catch (error) {
    console.error('Failed to load leaderboard:', error);
  } finally {
    loading.value = false;
  }
}

// 切换时间周期
function changePeriod(period: string) {
  activePeriod.value = period;
  currentPage.value = 1;
}

// 切换页码
function changePage(page: number) {
  if (page >= 1 && page <= totalPages.value) {
    currentPage.value = page;
  }
}

// 格式化地址
function formatAddress(address: string): string {
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

// 复制地址
async function copyAddress(address: string) {
  try {
    await navigator.clipboard.writeText(address);
    // 可以添加 toast 提示
  } catch (error) {
    console.error('Failed to copy:', error);
  }
}

// 格式化盈亏
function formatPnl(pnl: number): string {
  const prefix = pnl >= 0 ? '+' : '';
  return `${prefix}$${Math.abs(pnl).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

// 获取排名样式
function getRankClass(rank: number): string {
  if (rank === 1) return 'gold';
  if (rank === 2) return 'silver';
  if (rank === 3) return 'bronze';
  return '';
}

// 获取排名图标
function getRankIcon(rank: number): string {
  if (rank === 1) return '🥇';
  if (rank === 2) return '🥈';
  if (rank === 3) return '🥉';
  return '';
}

// 获取趋势样式
function getTrendClass(trend: number): string {
  if (trend > 0) return 'up';
  if (trend < 0) return 'down';
  return 'stable';
}

// 获取趋势图标
function getTrendIcon(trend: number): string {
  if (trend > 0) return '▲';
  if (trend < 0) return '▼';
  return '━';
}

// 监听筛选变化
watch([activePeriod, currentPage], () => {
  loadLeaderboard();
});

onMounted(() => {
  loadLeaderboard();
});
</script>

<style scoped>
.leaderboard-view {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

/* 页面标题 */
.page-header {
  text-align: center;
  margin-bottom: 0.5rem;
}

.page-header h1 {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  font-size: 2rem;
  font-weight: 700;
  color: #ffffff;
  margin-bottom: 0.5rem;
}

.title-icon {
  font-size: 1.75rem;
}

.page-header p {
  font-size: 1rem;
  color: #94a3b8;
}

/* 时间筛选 */
.time-filter {
  display: flex;
  justify-content: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.period-btn {
  padding: 0.5rem 1.25rem;
  background-color: transparent;
  border: 1px solid #334155;
  border-radius: 9999px;
  color: #94a3b8;
  font-size: 0.875rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
}

.period-btn:hover {
  border-color: #475569;
  color: #e2e8f0;
}

.period-btn.active {
  background-color: #3b82f6;
  border-color: #3b82f6;
  color: white;
}

/* 表格容器 */
.leaderboard-table-container {
  background-color: #0a0a0a;
  border: 1px solid #334155;
  border-radius: 0.75rem;
  overflow: hidden;
}

/* 加载状态 */
.loading-state {
  padding: 1rem;
}

.skeleton-row {
  height: 56px;
  background: linear-gradient(90deg, #1e293b 25%, #334155 50%, #1e293b 75%);
  background-size: 200% 100%;
  border-radius: 0.375rem;
  margin-bottom: 0.5rem;
  animation: shimmer 1.5s infinite;
}

@keyframes shimmer {
  0% { background-position: -200% 0; }
  100% { background-position: 200% 0; }
}

/* 表格样式 */
.leaderboard-table {
  width: 100%;
  border-collapse: collapse;
}

.leaderboard-table th {
  padding: 1rem;
  text-align: left;
  font-size: 0.75rem;
  font-weight: 600;
  color: #64748b;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  border-bottom: 1px solid #334155;
  background-color: #111111;
}

.leaderboard-table td {
  padding: 1rem;
  border-bottom: 1px solid #1e293b;
}

.trader-row {
  transition: background-color 0.2s ease;
}

.trader-row:hover {
  background-color: #111111;
}

.trader-row:last-child td {
  border-bottom: none;
}

/* 排名单元格 */
.rank-cell {
  width: 60px;
}

.rank {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  font-size: 0.875rem;
  font-weight: 600;
  color: #94a3b8;
}

.rank.gold { color: #fbbf24; font-size: 1.25rem; }
.rank.silver { color: #94a3b8; font-size: 1.25rem; }
.rank.bronze { color: #cd7f32; font-size: 1.25rem; }

/* 地址单元格 */
.address-cell {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.address {
  font-family: 'Courier New', monospace;
  font-size: 0.875rem;
  color: #e2e8f0;
}

.copy-btn {
  background: none;
  border: none;
  cursor: pointer;
  font-size: 0.75rem;
  opacity: 0.5;
  transition: opacity 0.2s ease;
}

.copy-btn:hover {
  opacity: 1;
}

/* 盈亏单元格 */
.pnl {
  font-size: 0.875rem;
  font-weight: 600;
}

.pnl.positive { color: #10b981; }
.pnl.negative { color: #ef4444; }

/* 胜率单元格 */
.winrate-cell {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.winrate-bar {
  flex: 1;
  max-width: 100px;
  height: 6px;
  background-color: #1e293b;
  border-radius: 9999px;
  overflow: hidden;
}

.winrate-fill {
  height: 100%;
  background: linear-gradient(90deg, #3b82f6, #60a5fa);
  border-radius: 9999px;
  transition: width 0.3s ease;
}

.winrate-text {
  font-size: 0.875rem;
  font-weight: 500;
  color: #e2e8f0;
  min-width: 45px;
}

/* 交易数单元格 */
.trades-cell {
  font-size: 0.875rem;
  color: #94a3b8;
}

/* 趋势单元格 */
.trend {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  font-size: 0.75rem;
  font-weight: 600;
  padding: 0.25rem 0.5rem;
  border-radius: 0.25rem;
}

.trend.up {
  color: #10b981;
  background-color: rgba(16, 185, 129, 0.1);
}

.trend.down {
  color: #ef4444;
  background-color: rgba(239, 68, 68, 0.1);
}

.trend.stable {
  color: #64748b;
  background-color: rgba(100, 116, 139, 0.1);
}

/* 分页 */
.pagination {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 0.5rem;
}

.page-btn {
  min-width: 36px;
  height: 36px;
  padding: 0 0.75rem;
  background-color: #111111;
  border: 1px solid #334155;
  border-radius: 0.375rem;
  color: #94a3b8;
  font-size: 0.875rem;
  cursor: pointer;
  transition: all 0.2s ease;
}

.page-btn:hover:not(:disabled) {
  border-color: #475569;
  color: #e2e8f0;
}

.page-btn.active {
  background-color: #3b82f6;
  border-color: #3b82f6;
  color: white;
}

.page-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.page-ellipsis {
  color: #64748b;
  padding: 0 0.5rem;
}

/* 响应式 */
@media (max-width: 768px) {
  .leaderboard-table {
    display: block;
    overflow-x: auto;
  }
  
  .leaderboard-table th,
  .leaderboard-table td {
    padding: 0.75rem;
    font-size: 0.8rem;
  }
  
  .winrate-bar {
    display: none;
  }
}
</style>
