<template>
  <div class="dashboard">
    <h2 class="page-title">仪表盘</h2>

    <!-- 统计卡片 -->
    <el-row :gutter="20" class="stat-cards">
      <el-col :span="6">
        <el-card class="stat-card users">
          <div class="stat-icon">
            <el-icon><User /></el-icon>
          </div>
          <div class="stat-info">
            <div class="stat-value">{{ stats.totalUsers }}</div>
            <div class="stat-label">总用户数</div>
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
            <div class="stat-label">总订单数</div>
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
            <div class="stat-label">活跃市场</div>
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
            <div class="stat-label">总交易量</div>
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
              <span>订单趋势</span>
              <el-radio-group v-model="chartRange" size="small">
                <el-radio-button value="7">近7天</el-radio-button>
                <el-radio-button value="30">近30天</el-radio-button>
              </el-radio-group>
            </div>
          </template>
          <div ref="lineChartRef" class="chart-container"></div>
        </el-card>
      </el-col>
      <el-col :span="8">
        <el-card class="chart-card">
          <template #header>
            <span>市场分布</span>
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
            <span>待处理订单</span>
          </template>
          <el-empty v-if="pendingOrders.length === 0" description="暂无待处理订单" />
          <el-table v-else :data="pendingOrders" size="small">
            <el-table-column prop="id" label="订单ID" width="80" />
            <el-table-column prop="user_id" label="用户" width="100" />
            <el-table-column prop="amount" label="金额" />
            <el-table-column label="操作" width="80">
              <template #default="{ row }">
                <el-button type="primary" link size="small" @click="goToOrder(row.id)">
                  查看
                </el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-col>
      <el-col :span="12">
        <el-card>
          <template #header>
            <span>待结算市场</span>
          </template>
          <el-empty v-if="pendingMarkets.length === 0" description="暂无待结算市场" />
          <el-table v-else :data="pendingMarkets" size="small">
            <el-table-column prop="id" label="市场ID" width="80" />
            <el-table-column prop="home_team" label="主队" />
            <el-table-column prop="away_team" label="客队" />
            <el-table-column label="操作" width="80">
              <template #default="{ row }">
                <el-button type="primary" link size="small" @click="goToMarket(row.id)">
                  查看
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
    ElMessage.error('加载统计数据失败')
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
    console.error('加载待处理订单失败', e)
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
    console.error('加载待结算市场失败', e)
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
    console.error('加载订单趋势失败', e)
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
    console.error('加载市场分布失败', e)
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
          name: '订单数',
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
          name: '市场分布',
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
