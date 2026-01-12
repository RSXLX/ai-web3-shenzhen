<template>
  <div class="order-list">
    <div class="page-header">
      <h2>订单管理</h2>
    </div>

    <el-card class="search-card">
      <el-form :inline="true" :model="searchForm">
        <el-form-item label="状态">
          <el-select v-model="searchForm.status" placeholder="全部状态" clearable>
            <el-option label="待处理" value="pending" />
            <el-option label="已匹配" value="matched" />
            <el-option label="已结算" value="settled" />
            <el-option label="已取消" value="cancelled" />
          </el-select>
        </el-form-item>
        <el-form-item label="市场ID">
          <el-input v-model="searchForm.market_id" placeholder="市场ID" clearable />
        </el-form-item>
        <el-form-item label="日期范围">
          <el-date-picker
            v-model="dateRange"
            type="daterange"
            range-separator="至"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            format="YYYY-MM-DD"
            value-format="YYYY-MM-DD"
            clearable
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleSearch">搜索</el-button>
          <el-button @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card class="table-card">
      <el-table :data="orders" v-loading="loading" stripe>
        <el-table-column prop="id" label="订单ID" width="80" />
        <el-table-column prop="user_id" label="用户ID" width="100" />
        <el-table-column prop="market_id" label="市场ID" width="100" />
        <el-table-column prop="side" label="方向" width="80">
          <template #default="{ row }">
            <el-tag :type="row.side === 'home' ? 'primary' : 'warning'">
              {{ row.side === 'home' ? '主队' : '客队' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="amount" label="金额" width="100">
          <template #default="{ row }">${{ Number(row.amount || 0).toFixed(2) }}</template>
        </el-table-column>
        <el-table-column prop="odds" label="赔率" width="80">
          <template #default="{ row }">{{ (Number(row.odds || 0) / 100).toFixed(2) }}</template>
        </el-table-column>
        <el-table-column prop="status" label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="statusType(row.status)">{{ statusLabel(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="result" label="结果" width="80">
          <template #default="{ row }">
            <el-tag v-if="row.result === 'win'" type="success">赢</el-tag>
            <el-tag v-else-if="row.result === 'lose'" type="danger">输</el-tag>
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column prop="created_at" label="创建时间" width="160">
          <template #default="{ row }">{{ formatDate(row.created_at) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="150" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" link @click="viewDetail(row.id)">详情</el-button>
            <el-button v-if="row.status === 'pending'" type="danger" link @click="handleCancel(row)">
              取消
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <el-pagination
        v-model:current-page="pagination.page"
        v-model:page-size="pagination.limit"
        :total="pagination.total"
        layout="total, sizes, prev, pager, next"
        class="pagination"
        @change="loadOrders"
      />
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getOrders, cancelOrder } from '@/api/orders'
import type { Order } from '@/types/order'

const router = useRouter()
const loading = ref(false)
const orders = ref<Order[]>([])
const dateRange = ref<[string, string] | null>(null)

const searchForm = reactive({
  status: '',
  market_id: '',
})

const pagination = reactive({ page: 1, limit: 20, total: 0 })

const statusType = (s: string) => ({ pending: 'info', matched: 'primary', settled: 'success', cancelled: 'danger' }[s] || 'info')
const statusLabel = (s: string) => ({ pending: '待处理', matched: '已匹配', settled: '已结算', cancelled: '已取消' }[s] || s)
const formatDate = (d: string) => new Date(d).toLocaleString('zh-CN')

const loadOrders = async () => {
  loading.value = true
  try {
    const res = await getOrders({
      page: pagination.page,
      limit: pagination.limit,
      status: searchForm.status || undefined,
      market_id: searchForm.market_id ? Number(searchForm.market_id) : undefined,
      date_begin: dateRange.value?.[0] || undefined,
      date_end: dateRange.value?.[1] || undefined,
    })
    if (res.data) {
      orders.value = res.data.items
      pagination.total = res.data.pagination.total
    }
  } catch (e) {
    ElMessage.error('加载订单列表失败')
  } finally {
    loading.value = false
  }
}

const handleSearch = () => { pagination.page = 1; loadOrders() }
const handleReset = () => { searchForm.status = ''; searchForm.market_id = ''; dateRange.value = null; handleSearch() }
const viewDetail = (id: number) => router.push(`/orders/${id}`)

const handleCancel = async (order: Order) => {
  const { value } = await ElMessageBox.prompt('请输入取消原因', '取消订单', { inputPattern: /.+/, inputErrorMessage: '请输入原因' })
  await cancelOrder(order.id, value)
  ElMessage.success('订单已取消')
  loadOrders()
}

onMounted(loadOrders)
</script>

<style scoped>
.page-header { margin-bottom: 20px; }
.page-header h2 { margin: 0; font-size: 20px; }
.search-card { margin-bottom: 20px; }
.pagination { margin-top: 20px; justify-content: flex-end; }
</style>
