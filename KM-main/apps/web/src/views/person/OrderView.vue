<template>
  <div class="order-view">
    <!-- 交易统计模块 -->
    <div class="stats-overview">
      <h2 class="page-title">{{ t('order.tradingStats') }}</h2>
      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-icon">📊</div>
          <div class="stat-content">
            <div class="stat-label">{{ t('order.totalOrders') }}</div>
            <div class="stat-value">{{ tradingStats.totalOrders }}</div>
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-icon">📈</div>
          <div class="stat-content">
            <div class="stat-label">{{ t('order.openPositions') }}</div>
            <div class="stat-value">{{ tradingStats.openPositions }}</div>
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-icon">✅</div>
          <div class="stat-content">
            <div class="stat-label">{{ t('order.closedOrders') }}</div>
            <div class="stat-value">{{ tradingStats.closedOrders }}</div>
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-icon">🎯</div>
          <div class="stat-content">
            <div class="stat-label">{{ t('order.winRate') }}</div>
            <div class="stat-value">{{ tradingStats.winRate }}%</div>
          </div>
        </div>
        <div class="stat-card" :class="Number(tradingStats.totalPnL) >= 0 ? 'profit' : 'loss'">
          <div class="stat-icon">💰</div>
          <div class="stat-content">
            <div class="stat-label">{{ t('order.totalPnL') }}</div>
            <div class="stat-value">${{ tradingStats.totalPnL }}</div>
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-icon">📦</div>
          <div class="stat-content">
            <div class="stat-label">{{ t('order.totalVolume') }}</div>
            <div class="stat-value">${{ tradingStats.totalVolume }}</div>
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-icon">💳</div>
          <div class="stat-content">
            <div class="stat-label">{{ t('order.totalFees') }}</div>
            <div class="stat-value">${{ tradingStats.totalFees }}</div>
          </div>
        </div>
        <div class="stat-card profit">
          <div class="stat-icon">🏆</div>
          <div class="stat-content">
            <div class="stat-label">{{ t('order.profitTrades') }}</div>
            <div class="stat-value">{{ tradingStats.profitTrades }}</div>
          </div>
        </div>
        <div class="stat-card loss">
          <div class="stat-icon">📉</div>
          <div class="stat-content">
            <div class="stat-label">{{ t('order.lossTrades') }}</div>
            <div class="stat-value">{{ tradingStats.lossTrades }}</div>
          </div>
        </div>
      </div>
    </div>

    <!-- 盈亏折线图 -->
    <div class="pnl-chart-section">
      <h3 class="section-title">{{ t('order.pnlTrend') }}</h3>
      <div ref="pnlChartRef" class="pnl-chart"></div>
    </div>

    <!-- 订单模块 -->
    <div class="orders-section">
      <h3 class="section-title">{{ t('order.myOrders') }}</h3>
      
      <!-- 标签切换 -->
      <div class="order-tabs">
        <button 
          class="order-tab" 
          :class="{ active: currentTab === 'open' }" 
          @click="switchTab('open')"
        >
          {{ t('order.openPositions') }} ({{ openOrders.length }})
        </button>
        <button 
          class="order-tab" 
          :class="{ active: currentTab === 'closed' }" 
          @click="switchTab('closed')"
        >
          {{ t('order.closedOrders') }} ({{ closedOrders.length }})
        </button>
        <button 
          class="order-tab" 
          :class="{ active: currentTab === 'history' }" 
          @click="switchTab('history')"
        >
          {{ t('order.tradeHistory') }} ({{ allOrders.length }})
        </button>
      </div>

      <!-- 筛选栏 -->
      <div class="filter-bar">
        <div class="filter-item">
          <label>{{ t('order.status') || '状态' }}:</label>
          <el-select 
            v-model="filterStatus" 
            :placeholder="t('common.all') || '全部'" 
            clearable 
            size="small"
            @change="handleFilterChange"
          >
            <el-option :label="t('common.all') || '全部'" value="" />
            <el-option :label="t('order.placed') || '持仓中'" value="placed" />
            <el-option :label="t('order.settled') || '已结算'" value="settled" />
            <el-option :label="t('order.cancelled') || '已取消'" value="cancelled" />
            <el-option :label="t('order.liquidated') || '已强平'" value="liquidated" />
          </el-select>
        </div>
        <div class="filter-info">
          <span v-if="isLoading" class="loading-text">加载中...</span>
          <span v-else>共 {{ userStore.ordersTotal }} 条记录</span>
        </div>
      </div>

      <!-- 订单列表 -->
      <div class="orders-list">
        <!-- 持仓中 -->
        <div v-if="currentTab === 'open'" class="orders-grid">
          <div v-if="openOrders.length === 0" class="no-orders">
            <p>{{ t('order.noOpenOrders') }}</p>
          </div>
          <div v-else v-for="order in openOrders" :key="order.id" class="order-card">
            <div class="order-header">
              <span class="order-type">{{ order.type }}</span>
              <span class="order-status active">{{ t('order.open') }}</span>
            </div>
            <div class="order-details">
              <div class="detail-row">
                <span>{{ t('common.betAmount') }}:</span>
                <span class="value">${{ order.amount }}</span>
              </div>
              <div class="detail-row">
                <span>{{ t('common.odds') }}:</span>
                <span class="value">{{ order.odds }}</span>
              </div>
              <div class="detail-row">
                <span>{{ t('common.leverage') }}:</span>
                <span class="value">{{ order.leverage }}x</span>
              </div>
              <div class="detail-row">
                <span>{{ t('common.potentialProfit') }}:</span>
                <span class="value profit">${{ order.potentialProfit }}</span>
              </div>
            </div>
            <div class="order-time">{{ order.time }}</div>
            <button class="close-order-btn" @click="closeOrder(order.id)">{{ t('common.closePosition') }}</button>
          </div>
        </div>

        <!-- 已关闭 -->
        <div v-if="currentTab === 'closed'" class="orders-grid">
          <div v-if="closedOrders.length === 0" class="no-orders">
            <p>{{ t('order.noClosedOrders') }}</p>
          </div>
          <div v-else v-for="order in closedOrders" :key="order.id" class="order-card">
            <div class="order-header">
              <span class="order-type">{{ order.type }}</span>
              <span class="order-status" :class="order.result">{{ getResultText(order.result) }}</span>
            </div>
            <div class="order-details">
              <div class="detail-row">
                <span>{{ t('common.betAmount') }}:</span>
                <span class="value">${{ order.amount }}</span>
              </div>
              <div class="detail-row">
                <span>{{ t('common.odds') }}:</span>
                <span class="value">{{ order.odds }}</span>
              </div>
              <div class="detail-row">
                <span>{{ t('order.actualProfit') }}:</span>
                <span class="value" :class="order.actualProfit >= 0 ? 'profit' : 'loss'">
                  ${{ order.actualProfit.toFixed(2) }}
                </span>
              </div>
            </div>
            <div class="order-time">{{ order.closeTime }}</div>
            
            <!-- 领取奖励按钮：已结算、有盈利、未领取 -->
            <button 
              v-if="order.status === 'settled' && order.actualProfit > 0 && !order.isClaimed"
              class="claim-reward-btn"
              :disabled="claimingOrderId === order.id"
              @click="handleClaimReward(order.id)"
            >
              {{ claimingOrderId === order.id ? '领取中...' : '领取奖励' }}
            </button>
            
            <!-- 已领取提示 -->
            <div v-if="order.isClaimed" class="claimed-badge">
              ✓ 已领取
            </div>
          </div>
        </div>

        <!-- 交易历史 -->
        <div v-if="currentTab === 'history'" class="orders-grid">
          <div v-for="order in allOrders" :key="order.id" class="order-card">
            <div class="order-header">
              <span class="order-type">{{ order.type }}</span>
              <span class="order-status" :class="order.status">{{ getStatusText(order.status) }}</span>
            </div>
            <div class="order-details">
              <div class="detail-row">
                <span>{{ t('common.betAmount') }}:</span>
                <span class="value">${{ order.amount }}</span>
              </div>
              <div class="detail-row">
                <span>{{ t('common.odds') }}:</span>
                <span class="value">{{ order.odds }}</span>
              </div>
              <div class="detail-row">
                <span>{{ order.status === 'active' ? t('common.potentialProfit') : t('order.actualProfit') }}:</span>
                <span class="value" :class="order.status === 'active' ? 'profit' : (order.actualProfit >= 0 ? 'profit' : 'loss')">
                  ${{ order.status === 'active' ? order.potentialProfit : order.actualProfit }}
                </span>
              </div>
            </div>
            <div class="order-time">{{ order.time }}</div>
          </div>
        </div>
      </div>
      
      <!-- 分页控件 -->
      <div class="pagination-container" v-if="userStore.ordersTotal > 0">
        <el-pagination
          v-model:current-page="userStore.ordersPage"
          v-model:page-size="userStore.ordersPageSize"
          :page-sizes="[10, 20, 50, 100]"
          :background="true"
          layout="total, sizes, prev, pager, next, jumper"
          :total="userStore.ordersTotal"
          @size-change="handleSizeChange"
          @current-change="handleCurrentChange"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import * as echarts from 'echarts';
import { useUserStore } from '../../stores/user';

const { t } = useI18n();
const userStore = useUserStore();

// 当前标签
const currentTab = ref('open');

// 图表引用
const pnlChartRef = ref<HTMLElement | null>(null);

// 加载状态
const isLoading = ref(false);

// 交易统计数据 - 从 userStore 计算
const tradingStats = computed(() => {
  const stats = userStore.userStats;
  if (!stats) {
    return {
      totalOrders: 0,
      openPositions: 0,
      closedOrders: 0,
      winRate: 0,
      totalPnL: 0,
      totalVolume: 0,
      totalFees: 0,
      profitTrades: 0,
      lossTrades: 0
    };
  }
  return {
    totalOrders: stats.placed + stats.cancelled + stats.settled,
    openPositions: stats.placed,
    closedOrders: stats.settled,
    winRate: (stats.win_rate * 100).toFixed(1),
    totalPnL: stats.total_pnl.toFixed(2),
    totalVolume: stats.total_volume.toFixed(2),
    totalFees: stats.total_fees_paid.toFixed(2),
    profitTrades: stats.won_positions,
    lossTrades: stats.lost_positions
  };
});

// 订单数据 - 从 userStore 获取
const allOrdersData = computed(() => {
  return userStore.userOrders.map(order => {
    const amount = parseFloat(order.amount);
    const odds = parseFloat(order.odds);
    const potentialProfit = amount * odds - amount;
    const actualProfit = order.close_pnl ?? 0;
    
    // 判断结果：有盈利为 won，无盈利为 lost
    let result = '';
    if (order.status === 'settled') {
      result = actualProfit > 0 ? 'won' : 'lost';
    }
    
    return {
      id: order.id,
      orderId: order.order_id,
      marketId: order.market_id,
      type: `Market #${order.market_id}`,
      status: order.status === 'placed' ? 'active' : order.status,
      amount,
      odds,
      option: order.option,
      leverage: 1,
      potentialProfit,
      actualProfit,
      result,
      isClaimed: order.is_claimed ?? false,
      time: new Date(order.created_at).toLocaleString('zh-CN'),
      closeTime: order.updated_at ? new Date(order.updated_at).toLocaleString('zh-CN') : ''
    };
  });
});

// 列表数据：不再本地过滤，直接使用 formatted 数据 (因为后端已过滤)
const openOrders = computed(() => allOrdersData.value);
const closedOrders = computed(() => allOrdersData.value);
const allOrders = computed(() => allOrdersData.value);

// 加载数据
async function loadData() {
  if (!userStore.isLoggedIn) return;
  
  isLoading.value = true;
  try {
    // 使用 filterStatus 作为筛选条件
    const status = filterStatus.value || undefined;
    await Promise.all([
      userStore.fetchStats(),
      userStore.fetchOrders(userStore.ordersPage, userStore.ordersPageSize, status)
    ]);
  } finally {
    isLoading.value = false;
  }
}

// 分页处理
const handleSizeChange = (val: number) => {
  userStore.ordersPageSize = val;
  loadData();
};
const handleCurrentChange = (val: number) => {
  userStore.ordersPage = val;
  loadData();
};

// 筛选状态
const filterStatus = ref('');

// 切换标签
function switchTab(tab: string) {
  currentTab.value = tab;
  // 根据标签设置默认筛选
  if (tab === 'open') {
    filterStatus.value = 'placed';
  } else if (tab === 'closed') {
    filterStatus.value = 'settled';
  } else {
    filterStatus.value = '';
  }
  userStore.ordersPage = 1;
  loadData();
}

// 筛选变化处理
function handleFilterChange() {
  userStore.ordersPage = 1;
  loadData();
}

// 监听标签切换已由 switchTab 函数处理

// 导入平仓 API
import { claimOrder, getCashOutQuote, executeCashOut } from '../../api/orders';
import { ElMessage, ElMessageBox } from 'element-plus';

// 领取奖励状态
const claimingOrderId = ref<number | null>(null);

// 领取奖励
async function handleClaimReward(orderId: number) {
  if (!userStore.walletAddress) {
    ElMessage.warning('请先连接钱包');
    return;
  }

  claimingOrderId.value = orderId;
  
  try {
    const result = await claimOrder(orderId, userStore.walletAddress, userStore.token || undefined);
    ElMessage.success(`领取请求已提交！${result.estimatedTime ? `预计${result.estimatedTime}到账` : ''}`);
    
    // 刷新订单列表
    await userStore.fetchOrders();
  } catch (error: any) {
    ElMessage.error(`领取失败: ${error.message}`);
  } finally {
    claimingOrderId.value = null;
  }
}

// 平仓状态
const closingOrderId = ref<number | null>(null);

// 关闭订单 (平仓)
const closeOrder = async (orderId: number) => {
  if (!userStore.walletAddress) {
    ElMessage.warning('请先连接钱包');
    return;
  }

  // 查找订单信息
  const order = allOrdersData.value.find(o => o.id === orderId);
  if (!order) {
    ElMessage.error('订单不存在');
    return;
  }

  try {
    // 1. 获取平仓报价
    ElMessage.info('正在获取平仓报价...');
    const quote = await getCashOutQuote(orderId, userStore.walletAddress);

    // 2. 构建确认对话框内容
    const profitClass = quote.profit >= 0 ? 'color: #22c55e' : 'color: #ef4444';
    const profitSign = quote.profit >= 0 ? '+' : '';

    const confirmHtml = `
      <div style="text-align: left; line-height: 1.8;">
        <div><strong>订单信息</strong></div>
        <div>• 订单ID: ${orderId}</div>
        <div>• 下注金额: ${order.amount} KMARK</div>
        <div>• 杠杆: ${quote.leverage}x</div>
        <div>• 保证金: ${quote.margin.toFixed(2)} KMARK</div>
        <hr style="margin: 10px 0; border-color: #333;">
        <div><strong>平仓报价</strong></div>
        <div>• 入场赔率: @ ${quote.entry_odds.toFixed(4)}</div>
        <div>• 当前赔率: @ ${quote.current_odds.toFixed(4)}</div>
        <div style="${profitClass}"><strong>• 平仓可得: ${quote.cash_out_value.toFixed(2)} KMARK</strong></div>
        <div style="${profitClass}">• 盈亏: ${profitSign}${quote.profit.toFixed(2)} KMARK (${profitSign}${(quote.profit_rate * 100).toFixed(1)}%)</div>
        <div>• 手续费: ${quote.fee_amount.toFixed(2)} KMARK (${(quote.fee_rate * 100)}%)</div>
      </div>
    `;

    // 3. 等待用户确认
    await ElMessageBox.confirm(confirmHtml, '确认平仓', {
      dangerouslyUseHTMLString: true,
      confirmButtonText: '确认平仓',
      cancelButtonText: '取消',
      type: 'warning',
    });

    // 4. 执行平仓
    closingOrderId.value = orderId;
    ElMessage.info('正在执行平仓...');
    const result = await executeCashOut(
      orderId,
      userStore.walletAddress,
      quote.cash_out_value,
      100, // 默认1%滑点
      userStore.token || undefined
    );

    const resultProfitSign = result.profit >= 0 ? '+' : '';
    ElMessage.success(`平仓成功！获得 ${result.cash_out_value.toFixed(2)} KMARK (${resultProfitSign}${result.profit.toFixed(2)})`);

    // 5. 刷新数据
    await userStore.fetchOrders();
    await userStore.fetchStats();

  } catch (error: any) {
    if (error === 'cancel') return; // 用户取消
    console.error('平仓失败:', error);
    ElMessage.error(`平仓失败: ${error.message || '未知错误'}`);
  } finally {
    closingOrderId.value = null;
  }
};

// 获取状态文本
const getStatusText = (status: string) => {
  const statusMap: Record<string, string> = {
    active: t('order.open'),
    won: t('order.won'),
    lost: t('order.lost')
  };
  return statusMap[status] || status;
};

// 获取结果文本
const getResultText = (result: string) => {
  const resultMap: Record<string, string> = {
    won: t('order.won'),
    lost: t('order.lost')
  };
  return resultMap[result] || result;
};

// 初始化盈亏图表
const initPnLChart = () => {
  if (!pnlChartRef.value) return;

  const chart = echarts.init(pnlChartRef.value);

  // 模拟盈亏数据
  const dates = [];
  const pnlData = [];
  let currentPnL = 0;
  
  for (let i = 30; i >= 0; i--) {
    const date = new Date();
    date.setDate(date.getDate() - i);
    dates.push(date.toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' }));
    
    // 随机盈亏
    const change = (Math.random() - 0.4) * 200;
    currentPnL += change;
    pnlData.push(currentPnL.toFixed(2));
  }

  const option = {
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'axis',
      backgroundColor: '#1e293b',
      borderColor: '#334155',
      textStyle: {
        color: '#e2e8f0'
      },
      formatter: (params: any) => {
        const value = params[0].value;
        const color = value >= 0 ? '#10b981' : '#ef4444';
        return `${params[0].name}<br/><span style="color:${color}">盈亏: $${value}</span>`;
      }
    },
    grid: {
      left: '3%',
      right: '4%',
      bottom: '3%',
      top: '10%',
      containLabel: true
    },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: dates,
      axisLine: {
        lineStyle: {
          color: '#334155'
        }
      },
      axisLabel: {
        color: '#94a3b8'
      }
    },
    yAxis: {
      type: 'value',
      axisLine: {
        lineStyle: {
          color: '#334155'
        }
      },
      axisLabel: {
        color: '#94a3b8',
        formatter: '${value}'
      },
      splitLine: {
        lineStyle: {
          color: '#1e293b'
        }
      }
    },
    series: [
      {
        name: '盈亏',
        type: 'line',
        smooth: true,
        data: pnlData,
        itemStyle: {
          color: '#f97316'
        },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: 'rgba(249, 115, 22, 0.3)' },
            { offset: 1, color: 'rgba(249, 115, 22, 0.05)' }
          ])
        }
      }
    ]
  };

  chart.setOption(option);

  // 响应式
  window.addEventListener('resize', () => {
    chart.resize();
  });
};

onMounted(() => {
  userStore.init();
  loadData();
  initPnLChart();
});

// 监听登录状态变化
watch(() => userStore.isLoggedIn, (isLoggedIn) => {
  if (isLoggedIn) {
    loadData();
  }
});
</script>

<style scoped>
.order-view {
  padding: 2rem;
  max-width: 1400px;
  margin: 0 auto;
  background-color: #000000;
}

.page-title {
  font-size: 2rem;
  font-weight: 700;
  color: #f1f5f9;
  margin-bottom: 2rem;
}

/* 交易统计 */
.stats-overview {
  margin-bottom: 3rem;
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
  gap: 1.5rem;
}

.stat-card {
  background: linear-gradient(145deg, #1e293b, #0f172a);
  border: 1px solid #334155;
  border-radius: 1rem;
  padding: 1.5rem;
  display: flex;
  align-items: center;
  gap: 1rem;
  transition: all 0.3s;
}

.stat-card:hover {
  transform: translateY(-4px);
  border-color: #f97316;
  box-shadow: 0 8px 16px rgba(249, 115, 22, 0.2);
}

.stat-card.profit {
  border-color: #10b981;
}

.stat-card.profit:hover {
  border-color: #10b981;
  box-shadow: 0 8px 16px rgba(16, 185, 129, 0.2);
}

.stat-card.loss {
  border-color: #ef4444;
}

.stat-card.loss:hover {
  border-color: #ef4444;
  box-shadow: 0 8px 16px rgba(239, 68, 68, 0.2);
}

.stat-icon {
  font-size: 2.5rem;
}

.stat-content {
  flex: 1;
}

.stat-label {
  font-size: 0.9rem;
  color: #94a3b8;
  margin-bottom: 0.5rem;
}

.stat-value {
  font-size: 1.75rem;
  font-weight: 700;
  color: #f1f5f9;
}

.stat-card.profit .stat-value {
  color: #10b981;
}

.stat-card.loss .stat-value {
  color: #ef4444;
}

/* 盈亏图表 */
.pnl-chart-section {
  background: linear-gradient(145deg, #1e293b, #0f172a);
  border: 1px solid #334155;
  border-radius: 1rem;
  padding: 2rem;
  margin-bottom: 3rem;
}

.section-title {
  font-size: 1.5rem;
  font-weight: 600;
  color: #e2e8f0;
  margin-bottom: 1.5rem;
}

.pnl-chart {
  width: 100%;
  height: 400px;
}

/* 订单模块 */
.orders-section {
  background: linear-gradient(145deg, #1e293b, #0f172a);
  border: 1px solid #334155;
  border-radius: 1rem;
  padding: 2rem;
}

.order-tabs {
  display: flex;
  gap: 1rem;
  margin-bottom: 2rem;
  border-bottom: 2px solid #334155;
  padding-bottom: 0;
}

.order-tab {
  background: none;
  border: none;
  color: #94a3b8;
  font-size: 1rem;
  font-weight: 600;
  padding: 1rem 1.5rem;
  cursor: pointer;
  transition: all 0.2s;
  border-bottom: 3px solid transparent;
  margin-bottom: -2px;
}

.order-tab:hover {
  color: #e2e8f0;
}

.order-tab.active {
  color: #f97316;
  border-bottom-color: #f97316;
}

/* 筛选栏 */
.filter-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem;
  margin-bottom: 1.5rem;
  background-color: rgba(0, 0, 0, 0.3);
  border-radius: 0.75rem;
  border: 1px solid #1e293b;
}

.filter-item {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.filter-item label {
  color: #94a3b8;
  font-size: 0.9rem;
}

.filter-info {
  color: #64748b;
  font-size: 0.85rem;
}

.loading-text {
  color: #f97316;
}

.orders-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(350px, 1fr));
  gap: 1.5rem;
}

.no-orders {
  grid-column: 1 / -1;
  text-align: center;
  padding: 4rem;
  color: #64748b;
  font-size: 1.1rem;
}

.order-card {
  background-color: #000000;
  border: 1px solid #334155;
  border-radius: 0.75rem;
  padding: 1.5rem;
  transition: all 0.2s;
}

.order-card:hover {
  border-color: #f97316;
  transform: translateY(-2px);
}

.order-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1rem;
  padding-bottom: 1rem;
  border-bottom: 1px solid #1e293b;
}

.order-type {
  font-weight: 600;
  color: #e2e8f0;
  font-size: 1.1rem;
}

.order-status {
  padding: 0.25rem 0.75rem;
  border-radius: 1rem;
  font-size: 0.85rem;
  font-weight: 600;
}

.order-status.active {
  background-color: #3b82f6;
  color: white;
}

.order-status.won {
  background-color: #10b981;
  color: white;
}

.order-status.lost {
  background-color: #ef4444;
  color: white;
}

.order-details {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  margin-bottom: 1rem;
}

.detail-row {
  display: flex;
  justify-content: space-between;
  color: #94a3b8;
  font-size: 0.95rem;
}

.detail-row .value {
  color: #e2e8f0;
  font-weight: 600;
}

.detail-row .profit {
  color: #10b981;
}

.detail-row .loss {
  color: #ef4444;
}

.order-time {
  font-size: 0.85rem;
  color: #64748b;
  margin-bottom: 1rem;
}

.close-order-btn {
  width: 100%;
  padding: 0.75rem;
  background-color: #ef4444;
  border: none;
  border-radius: 0.5rem;
  color: white;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.close-order-btn:hover {
  background-color: #dc2626;
  transform: translateY(-2px);
}

.claim-reward-btn {
  width: 100%;
  padding: 0.75rem;
  background: linear-gradient(135deg, #10b981, #059669);
  border: none;
  border-radius: 0.5rem;
  color: white;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
  margin-top: 0.5rem;
}

.claim-reward-btn:hover:not(:disabled) {
  background: linear-gradient(135deg, #059669, #047857);
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(16, 185, 129, 0.3);
}

.claim-reward-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.claimed-badge {
  text-align: center;
  padding: 0.5rem;
  color: #10b981;
  font-weight: 600;
  font-size: 0.9rem;
  margin-top: 0.5rem;
}

.pagination-container {
  display: flex;
  justify-content: center;
  margin-top: 2rem;
  padding: 1rem;
}

/* 覆盖 Element Plus 分页样式以适应深色主题 */
:deep(.el-pagination.is-background .el-pager li:not(.is-disabled)) {
  background-color: #1e293b;
  color: #94a3b8;
}

:deep(.el-pagination.is-background .el-pager li:not(.is-disabled).is-active) {
  background-color: #f97316;
  color: white;
}

:deep(.el-pagination.is-background .btn-prev),
:deep(.el-pagination.is-background .btn-next) {
  background-color: #1e293b;
  color: #94a3b8;
}

:deep(.el-pagination .el-input__wrapper) {
  background-color: #1e293b;
  box-shadow: none;
  border: 1px solid #334155;
}

:deep(.el-pagination .el-input__inner) {
  color: #e2e8f0;
}
</style>
