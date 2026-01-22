<template>
  <div class="dashboard">
    <h2 class="page-title">{{ $t('dashboard.title') }}</h2>

    <!-- 统计卡片 -->
    <el-row :gutter="20" class="stat-cards">
      <el-col :span="6">
        <el-card class="stat-card users">
          <div class="stat-icon">
            <el-icon><User /></el-icon>
          </div>
          <div class="stat-info">
            <div class="stat-value">{{ stats.totalUsers }}</div>
            <div class="stat-label">{{ $t('dashboard.stats.total_users') }}</div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card class="stat-card orders">
          <div class="stat-icon">
            <el-icon><Tickets /></el-icon>
          </div>
          <div class="stat-info">
            <div class="stat-value">{{ stats.totalOrders }}</div>
            <div class="stat-label">{{ $t('dashboard.stats.total_orders') }}</div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card class="stat-card markets">
          <div class="stat-icon">
            <el-icon><TrendCharts /></el-icon>
          </div>
          <div class="stat-info">
            <div class="stat-value">{{ stats.activeMarkets }}</div>
            <div class="stat-label">{{ $t('dashboard.stats.active_markets') }}</div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card class="stat-card volume">
          <div class="stat-icon">
            <el-icon><Coin /></el-icon>
          </div>
          <div class="stat-info">
            <div class="stat-value">${{ formatNumber(stats.totalVolume) }}</div>
            <div class="stat-label">{{ $t('dashboard.stats.total_volume') }}</div>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <!-- 图表区域 -->
    <el-row :gutter="20" class="chart-section">
      <el-col :span="16">
        <el-card class="chart-card">
          <template #header>
            <div class="card-header">
              <span>{{ $t('dashboard.charts.order_trend') }}</span>
              <el-radio-group v-model="chartRange" size="small">
                <el-radio-button value="7">{{ $t('dashboard.charts.days_7') }}</el-radio-button>
                <el-radio-button value="30">{{ $t('dashboard.charts.days_30') }}</el-radio-button>
              </el-radio-group>
            </div>
          </template>
          <div ref="lineChartRef" class="chart-container"></div>
        </el-card>
      </el-col>
      <el-col :span="8">
        <el-card class="chart-card">
          <template #header>
            <span>{{ $t('dashboard.charts.market_dist') }}</span>
          </template>
          <div ref="pieChartRef" class="chart-container"></div>
        </el-card>
      </el-col>
    </el-row>

    <!-- 快捷入口 -->
    <el-row :gutter="20" class="quick-actions">
      <el-col :span="12">
        <el-card>
          <template #header>
            <span>{{ $t('dashboard.pending.orders_title') }}</span>
          </template>
          <el-empty v-if="pendingOrders.length === 0" :description="$t('dashboard.pending.no_orders')" />
          <el-table v-else :data="pendingOrders" size="small">
            <el-table-column prop="id" :label="$t('users.detail.order_id')" width="80" />
            <el-table-column prop="user_id" :label="$t('dashboard.pending.user')" width="100" />
            <el-table-column prop="amount" :label="$t('dashboard.pending.amount')" />
            <el-table-column :label="$t('users.table.action')" width="80">
              <template #default="{ row }">
                <el-button type="primary" link size="small" @click="goToOrder(row.id)">
                  {{ $t('users.table.detail') }}
                </el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-col>
      <el-col :span="12">
        <el-card>
          <template #header>

            <span>{{ $t('dashboard.pending.markets_title') }}</span>
          </template>
          <el-empty v-if="pendingMarkets.length === 0" :description="$t('dashboard.pending.no_markets')" />
          <el-table v-else :data="pendingMarkets" size="small">
            <el-table-column prop="id" :label="$t('users.detail.market') + ' ID'" width="80" />
            <el-table-column prop="home_team" :label="$t('dashboard.pending.home_team')" />
            <el-table-column prop="away_team" :label="$t('dashboard.pending.away_team')" />
            <el-table-column :label="$t('users.table.action')" width="80">
              <template #default="{ row }">
                <el-button type="primary" link size="small" @click="goToMarket(row.id)">
                  {{ $t('users.table.detail') }}
                </el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted, onUnmounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { ElMessage } from 'element-plus'
import * as echarts from 'echarts'
import {
  getDashboardStats,
  getPendingOrders,
  getPendingMarkets,
  getOrderTrends,
  getMarketDistribution,
  type PendingOrder,
  type PendingMarket,
} from '@/api/dashboard'

const router = useRouter()
const { t } = useI18n()

const lineChartRef = ref<HTMLElement>()
const pieChartRef = ref<HTMLElement>()
let lineChart: echarts.ECharts | null = null
let pieChart: echarts.ECharts | null = null

const chartRange = ref('7')
const loading = ref(false)

const stats = reactive({
  totalUsers: 0,
  totalOrders: 0,
  activeMarkets: 0,
  totalVolume: 0,
})

const pendingOrders = ref<PendingOrder[]>([])
const pendingMarkets = ref<PendingMarket[]>([])

const formatNumber = (num: number) => {
  if (isNaN(num)) return '0.00'
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num)
}

const goToOrder = (id: number) => {
  router.push(`/orders/${id}`)
}

const goToMarket = (id: number) => {
  router.push(`/markets/${id}`)
}

// 加载统计数据
const loadStats = async () => {
  try {
    const res = await getDashboardStats()
    if (res.data) {
      stats.totalUsers = res.data.total_users || 0
      stats.totalOrders = res.data.total_orders || 0
      stats.activeMarkets = res.data.active_markets || 0
      stats.totalVolume = Number(res.data.total_volume || 0)
    }
  } catch (e) {
    ElMessage.error(t('dashboard.errors.load_stats'))
  }
}

// 加载待处理订单
const loadPendingOrders = async () => {
  try {
    const res = await getPendingOrders()
    if (res.data) {
      pendingOrders.value = res.data
    }

  } catch (e) {
    console.error(t('dashboard.errors.load_orders'), e)
  }
}

// 加载待结算市场
const loadPendingMarkets = async () => {
  try {
    const res = await getPendingMarkets()
    if (res.data) {
      pendingMarkets.value = res.data
    }

  } catch (e) {
    console.error(t('dashboard.errors.load_markets'), e)
  }
}

// 加载订单趋势并更新图表
const loadOrderTrends = async () => {
  try {
    const days = parseInt(chartRange.value)
    const res = await getOrderTrends(days)
    if (res.data && lineChart) {
      const dates = res.data.map((item: any) => item.date)
      const counts = res.data.map((item: any) => item.count)
      
      lineChart.setOption({
        xAxis: { data: dates },
        series: [{ data: counts }],
      })
    }

  } catch (e) {
    console.error(t('dashboard.errors.load_trend'), e)
  }
}

// 加载市场分布并更新图表
const loadMarketDistribution = async () => {
  try {
    const res = await getMarketDistribution()
    if (res.data && pieChart) {
      const data = res.data.map((item: any) => ({
        name: item.sport.toUpperCase(),
        value: item.count,
      }))
      
      pieChart.setOption({
        series: [{ data }],
      })
    }

  } catch (e) {
    console.error(t('dashboard.errors.load_dist'), e)
  }
}

const initCharts = () => {
  if (lineChartRef.value) {
    lineChart = echarts.init(lineChartRef.value)
    lineChart.setOption({
      tooltip: { trigger: 'axis' },
      xAxis: {
        type: 'category',
        data: [],
      },
      yAxis: { type: 'value' },
      series: [
        {
          name: t('dashboard.charts.orders'),
          type: 'line',
          smooth: true,
          data: [],
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: 'rgba(64, 158, 255, 0.5)' },
              { offset: 1, color: 'rgba(64, 158, 255, 0.1)' },
            ]),
          },
        },
      ],
    })
  }

  if (pieChartRef.value) {
    pieChart = echarts.init(pieChartRef.value)
    pieChart.setOption({
      tooltip: { trigger: 'item' },
      legend: { bottom: '5%', left: 'center' },
      series: [
        {
          name: t('dashboard.charts.market_dist'),
          type: 'pie',
          radius: ['40%', '70%'],
          avoidLabelOverlap: false,
          label: { show: false },
          data: [],
        },
      ],
    })
  }
}

const handleResize = () => {
  lineChart?.resize()
  pieChart?.resize()
}

// 加载所有数据
const loadAllData = async () => {
  loading.value = true
  try {
    await Promise.all([
      loadStats(),
      loadPendingOrders(),
      loadPendingMarkets(),
      loadOrderTrends(),
      loadMarketDistribution(),
    ])
  } finally {
    loading.value = false
  }
}

watch(chartRange, () => {
  loadOrderTrends()
})

onMounted(() => {
  initCharts()
  loadAllData()
  window.addEventListener('resize', handleResize)
})

onUnmounted(() => {
  window.removeEventListener('resize', handleResize)
  lineChart?.dispose()
  pieChart?.dispose()
})
</script>

<style scoped>
.dashboard {
  padding: 0;
}

.page-title {
  font-size: 20px;
  font-weight: 600;
  color: #303133;
  margin: 0 0 20px;
}

.stat-cards {
  margin-bottom: 20px;
}

.stat-card {
  display: flex;
  align-items: center;
  padding: 20px;
  border-radius: 8px;
  border: none;
}

.stat-card.users {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
}

.stat-card.orders {
  background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%);
}

.stat-card.markets {
  background: linear-gradient(135deg, #4facfe 0%, #00f2fe 100%);
}

.stat-card.volume {
  background: linear-gradient(135deg, #43e97b 0%, #38f9d7 100%);
}

.stat-icon {
  width: 60px;
  height: 60px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.2);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 28px;
  color: #fff;
}

.stat-info {
  margin-left: 16px;
}

.stat-value {
  font-size: 28px;
  font-weight: 700;
  color: #fff;
}

.stat-label {
  font-size: 14px;
  color: rgba(255, 255, 255, 0.8);
  margin-top: 4px;
}

.chart-section {
  margin-bottom: 20px;
}

.chart-card {
  height: 400px;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.chart-container {
  height: 320px;
}

.quick-actions {
  margin-bottom: 20px;
}
</style>
