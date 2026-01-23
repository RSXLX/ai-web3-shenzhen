<template>
  <div class="leaderboard-view">
    <!-- Ambient Background Effect -->
    <div class="ambient-glow"></div>

    <!-- 页面标题 -->
    <div class="page-header">
      <div class="header-content">
        <h1>
          {{ t('leaderboard.title') }}
        </h1>
        <p>{{ t('leaderboard.description') }}</p>
      </div>
    </div>

    <!-- 排行榜表格容器 (Glassmorphism) -->
    <div class="glass-panel">
      <div v-if="loading" class="loading-state">
        <div class="skeleton-row" v-for="i in 8" :key="i"></div>
      </div>

      <div v-else class="table-responsive">
        <table class="leaderboard-table">
          <thead>
            <tr>
              <th class="col-rank">{{ t('leaderboard.rank') }}</th>
              <th class="col-trader">{{ t('leaderboard.trader') }}</th>
              <th class="col-pnl text-right">{{ t('leaderboard.pnl') }}</th>
              <th class="col-trades text-right">{{ t('leaderboard.trades') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr 
              v-for="trader in traders" 
              :key="trader.address"
              class="trader-row"
            >
              <!-- Rank -->
              <td class="col-rank">
                <div :class="['rank-badge', getRankClass(trader.rank)]">
                  <span v-if="trader.rank <= 3" class="trophy-icon">
                    <svg v-if="trader.rank === 1" viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
                    <svg v-else-if="trader.rank === 2" viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><circle cx="12" cy="12" r="10"/></svg>
                    <svg v-else-if="trader.rank === 3" viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M12 2l10 20H2L12 2z"/></svg>
                  </span>
                  <span class="rank-num">{{ trader.rank }}</span>
                </div>
              </td>

              <!-- Trader -->
              <td class="col-trader">
                <div class="trader-info">
                  <div class="avatar" :style="{ background: generateAvatarGradient(trader.address) }">
                    {{ trader.address.slice(2, 4) }}
                  </div>
                  <div class="address-wrapper">
                    <span class="address">{{ formatAddress(trader.address) }}</span>
                    <button class="copy-btn" @click.stop="copyAddress(trader.address)">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
                    </button>
                  </div>
                </div>
              </td>

              <!-- PNL -->
              <td class="col-pnl text-right">
                <div :class="['pnl-value', { positive: trader.pnl > 0, negative: trader.pnl < 0 }]">
                  {{ formatPnl(trader.pnl) }}
                </div>
              </td>

              <!-- Trades -->
              <td class="col-trades text-right">
                <span class="trades-value">{{ trader.trades }}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- 分页 -->
    <div class="pagination-container" v-if="totalPages > 1">
      <button 
        class="page-nav-btn" 
        :disabled="currentPage === 1"
        @click="changePage(currentPage - 1)"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 18l-6-6 6-6"/></svg>
      </button>
      
      <div class="page-numbers">
        <template v-for="page in visiblePages" :key="page">
          <button 
            v-if="page !== '...'"
            :class="['page-num-btn', { active: currentPage === page }]"
            @click="changePage(page as number)"
          >
            {{ page }}
          </button>
          <span v-else class="page-ellipsis">···</span>
        </template>
      </div>
      
      <button 
        class="page-nav-btn" 
        :disabled="currentPage === totalPages"
        @click="changePage(currentPage + 1)"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18l6-6-6-6"/></svg>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { getLeaderboard, type TraderRank } from '@/api/leaderboard';

const { t } = useI18n();

// 状态
const loading = ref(true);
const traders = ref<TraderRank[]>([]);
const currentPage = ref(1);
const pageSize = 20;

// Hardcoded for now until backend API response includes total count
// Currently API returns `total_users` correctly? Yes from implementation_plan.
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
    // API param 'all' is placeholder
    const response = await getLeaderboard('all', currentPage.value, pageSize);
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

// 切换页码
function changePage(page: number) {
  if (page >= 1 && page <= totalPages.value) {
    currentPage.value = page;
    window.scrollTo({ top: 0, behavior: 'smooth' }); // Scroll top on page change
  }
}

// 格式化地址
function formatAddress(address: string): string {
  if (!address) return '';
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

// 复制地址
async function copyAddress(address: string) {
  try {
    await navigator.clipboard.writeText(address);
  } catch (error) {
    console.error('Failed to copy:', error);
  }
}

// 格式化盈亏 (Currency format)
function formatPnl(pnl: number): string {
  const prefix = pnl >= 0 ? '+' : '';
  return `${prefix}$${Math.abs(pnl).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

// CSS Helpers
function getRankClass(rank: number): string {
  if (rank === 1) return 'rank-1';
  if (rank === 2) return 'rank-2';
  if (rank === 3) return 'rank-3';
  return 'rank-normal';
}

function generateAvatarGradient(address: string): string {
  // Simple hash to generate consistent colors
  let hash = 0;
  for (let i = 0; i < address.length; i++) {
    hash = address.charCodeAt(i) + ((hash << 5) - hash);
  }
  
  const c1 = Math.abs(hash) % 360;
  const c2 = (c1 + 40) % 360;
  return `linear-gradient(135deg, hsl(${c1}, 70%, 50%), hsl(${c2}, 70%, 40%))`;
}

// 监听筛选变化
watch(currentPage, () => {
  loadLeaderboard();
});

onMounted(() => {
  loadLeaderboard();
});
</script>

<style scoped>
/* 
====================================================================
  Leaderboard Premium Styles
==================================================================== 
*/

.leaderboard-view {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 2rem;
  padding-bottom: 4rem;
  max-width: 1200px;
  margin: 0 auto;
}

/* 1. Ambient Background Glow */
.ambient-glow {
  position: absolute;
  top: -150px;
  left: 50%;
  transform: translateX(-50%);
  width: 800px;
  height: 500px;
  background: radial-gradient(50% 50% at 50% 50%, var(--color-brand-bg) 0%, rgba(0, 0, 0, 0) 100%);
  pointer-events: none;
  z-index: 0;
  opacity: 0.6;
}

/* 2. Header */
.page-header {
  position: relative;
  text-align: center;
  z-index: 1;
  padding-top: 2rem;
}

.page-header h1 {
  font-size: 2.5rem;
  font-weight: 800;
  letter-spacing: -0.02em;
  color: var(--text-primary); /* Use variable instead of hardcoded gradient */
  margin-bottom: 0.5rem;
}

.page-header p {
  color: var(--text-secondary);
  font-size: 1.1rem;
  max-width: 600px;
  margin: 0 auto;
}

/* 3. Glass Panel Container */
.glass-panel {
  position: relative;
  z-index: 1;
  /* Adaptive background: darker for dark mode, lighter for light mode */
  background: var(--bg-card); 
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
  border: 1px solid var(--border-light);
  border-radius: 24px;
  box-shadow: var(--shadow-card);
  overflow: hidden;
  transition: transform 0.3s ease, box-shadow 0.3s ease;
}

/* Dark Mode specific overrides for Glass effect */
:global([data-theme="dark"]) .glass-panel {
    background: rgba(20, 21, 23, 0.6);
    border: 1px solid rgba(255, 255, 255, 0.05);
}

/* Light Mode specific overrides for Glass effect */
:global([data-theme="light"]) .glass-panel {
    background: rgba(255, 255, 255, 0.8);
    border: 1px solid rgba(0, 0, 0, 0.05);
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.05);
}

.table-responsive {
  width: 100%;
  overflow-x: auto;
}

/* 4. Table Styles */
.leaderboard-table {
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  font-feature-settings: "tnum"; /* Tabular numbers */
}

.leaderboard-table th {
  padding: 1.25rem 1.5rem;
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: var(--text-tertiary);
  border-bottom: 1px solid var(--border-light);
  background: transparent; /* Let glass panel show through */
  white-space: nowrap;
}

:global([data-theme="light"]) .leaderboard-table th {
    background: rgba(0, 0, 0, 0.02); /* Slight contrast for header in light mode */
}

.leaderboard-table td {
  padding: 1rem 1.5rem;
  border-bottom: 1px solid var(--border-light);
  transition: background 0.2s ease;
}

.trader-row {
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}

.trader-row:hover {
  background: var(--bg-card-hover);
  transform: translateY(-1px);
  z-index: 2; /* Slight lift */
}

.trader-row:last-child td {
  border-bottom: none;
}

/* Column Alignments */
.text-right { text-align: right; }
.col-rank { width: 80px; text-align: center; }
.col-trader { width: auto; }
.col-pnl { width: 20%; }
.col-trades { width: 15%; }

/* Rank Badge */
.rank-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  font-weight: 700;
  font-size: 1rem;
  color: var(--text-secondary);
}

.trophy-icon {
  display: flex;
}

/* Rank Colors */
.rank-1 .trophy-icon { color: #d97706; filter: drop-shadow(0 0 4px rgba(251, 191, 36, 0.4)); } /* Darker gold for better contrast */
.rank-2 .trophy-icon { color: #94a3b8; }
.rank-3 .trophy-icon { color: #b45309; }

:global([data-theme="dark"]) .rank-1 .trophy-icon { color: #FFD700; }
:global([data-theme="dark"]) .rank-2 .trophy-icon { color: #C0C0C0; }
:global([data-theme="dark"]) .rank-3 .trophy-icon { color: #CD7F32; }

.rank-1 .rank-num, .rank-2 .rank-num, .rank-3 .rank-num { display: none; } /* Hide number if top 3 */
.rank-normal { color: var(--text-tertiary); font-family: monospace; }
.rank-normal .trophy-icon { display: none; }

/* Trader Info & Avatar */
.trader-info {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.avatar {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  border: 2px solid var(--border-light);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.75rem;
  font-weight: 700;
  color: white;
  text-shadow: 0 1px 2px rgba(0,0,0,0.2);
  flex-shrink: 0;
}

.address-wrapper {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.address {
  font-family: 'JetBrains Mono', 'Consolas', monospace;
  font-weight: 500;
  color: var(--text-primary);
}

.copy-btn {
  background: transparent;
  border: none;
  color: var(--text-tertiary);
  cursor: pointer;
  padding: 4px;
  border-radius: 4px;
  opacity: 0;
  transform: scale(0.9);
  transition: all 0.2s ease;
}

.trader-row:hover .copy-btn {
  opacity: 1;
  transform: scale(1);
}

.copy-btn:hover {
  color: var(--color-brand);
  background: var(--bg-card-hover);
}

/* PNL Styles */
.pnl-value {
  font-family: 'Inter', sans-serif;
  font-weight: 600;
  font-size: 1rem;
  color: var(--text-primary);
}

.pnl-value.positive { color: var(--color-yes); }
.pnl-value.negative { color: var(--color-no); }

/* Trades Styles */
.trades-value {
  color: var(--text-secondary);
  font-weight: 500;
}

/* 5. Pagination */
.pagination-container {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 1rem;
  margin-top: 1rem;
  z-index: 1;
}

.page-nav-btn, .page-num-btn {
  height: 40px;
  min-width: 40px;
  border-radius: 12px;
  border: 1px solid var(--border-light);
  background: var(--bg-card);
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all 0.2s ease;
}

.page-nav-btn:hover:not(:disabled), .page-num-btn:hover {
  border-color: var(--border-hover);
  color: var(--text-primary);
  background: var(--bg-card-hover);
}

.page-nav-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
  border-color: transparent;
  background: transparent;
}

.page-num-btn.active {
  background: var(--color-brand);
  color: #1a1a1a;
  border-color: var(--color-brand);
  font-weight: 700;
  box-shadow: 0 4px 12px rgba(232, 165, 102, 0.3);
}

.page-num-btn.active:hover {
  background: var(--color-brand);
  color: #1a1a1a;
}

.page-ellipsis {
  color: var(--text-tertiary);
}

/* Loading Skeleton */
.loading-state {
  padding: 2rem;
}

.skeleton-row {
  height: 60px;
  margin-bottom: 12px;
  border-radius: 12px;
  background: var(--bg-tertiary); /* Use theme bg-tertiary */
  position: relative;
  overflow: hidden;
}

.skeleton-row::after {
  content: "";
  position: absolute;
  top: 0; left: 0; right: 0; bottom: 0;
  /* Adaptive shimmer gradient */
  background: linear-gradient(90deg, transparent 0%, var(--bg-card-hover) 50%, transparent 100%);
  transform: translateX(-100%);
  animation: shimmer 1.5s infinite;
}

@keyframes shimmer {
  100% { transform: translateX(100%); }
}

/* Mobile Responsive */
@media (max-width: 768px) {
  .leaderboard-view { padding: 0 1rem; gap: 1.5rem; }
  .page-header h1 { font-size: 2rem; }
  
  .col-rank { width: 50px; padding: 0.75rem 0.5rem; }
  .col-trader { padding: 0.75rem; }
  .col-pnl, .col-trades { padding: 0.75rem; }
  
  /* Hide trades on small screens if too tight */
  .col-trades { display: none; } 
  
  .avatar { width: 32px; height: 32px; font-size: 0.7rem; }
  .address-wrapper { flex-direction: column; align-items: flex-start; gap: 0; }
  .copy-btn { opacity: 1; transform: scale(1); padding: 0; margin-top: 4px; }
}
</style>
