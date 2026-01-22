<template>
  <div class="order-list">
    <div class="page-header">
      <h2>{{ $t('orders.title') }}</h2>
    </div>

    <el-card class="search-card">
      <el-form :inline="true" :model="searchForm">
        <el-form-item :label="$t('orders.filter.status')">
          <el-select v-model="searchForm.status" :placeholder="$t('orders.filter.all_status')" clearable>
            <el-option :label="$t('orders.status.pending')" value="pending" />
            <el-option :label="$t('orders.status.matched')" value="matched" />
            <el-option :label="$t('orders.status.settled')" value="settled" />
            <el-option :label="$t('orders.status.cancelled')" value="cancelled" />
          </el-select>
        </el-form-item>
        <el-form-item :label="$t('orders.filter.market_id')">
          <el-input v-model="searchForm.market_id" :placeholder="$t('orders.filter.market_id')" clearable />
        </el-form-item>
        <el-form-item :label="$t('orders.filter.date_range')">
          <el-date-picker
            v-model="dateRange"
            type="daterange"
            range-separator="-"
            :start-placeholder="$t('orders.filter.start_date')"
            :end-placeholder="$t('orders.filter.end_date')"
            format="YYYY-MM-DD"
            value-format="YYYY-MM-DD"
            clearable
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleSearch">{{ $t('users.search.submit') }}</el-button>
          <el-button @click="handleReset">{{ $t('users.search.reset') }}</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card class="table-card">
      <el-table :data="orders" v-loading="loading" stripe>
        <el-table-column prop="id" :label="$t('orders.table.order_id')" width="80" />
        <el-table-column prop="user_id" :label="$t('orders.table.user_id')" width="100" />
        <el-table-column prop="market_id" :label="$t('markets.table.market_id')" width="100" />
        <el-table-column prop="side" :label="$t('orders.table.side')" width="80">
          <template #default="{ row }">
            <el-tag :type="row.side === 'home' ? 'primary' : 'warning'">
              {{ row.side === 'home' ? $t('orders.table.side_home') : $t('orders.table.side_away') }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="amount" :label="$t('orders.table.amount')" width="100">
          <template #default="{ row }">${{ Number(row.amount || 0).toFixed(2) }}</template>
        </el-table-column>
        <el-table-column prop="odds" :label="$t('orders.table.odds')" width="80">
          <template #default="{ row }">{{ (Number(row.odds || 0) / 100).toFixed(2) }}</template>
        </el-table-column>
        <el-table-column prop="status" :label="$t('orders.table.status')" width="100">
          <template #default="{ row }">
            <el-tag :type="statusType(row.status)">{{ statusLabel(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="result" :label="$t('orders.table.result')" width="80">
          <template #default="{ row }">
            <el-tag v-if="row.result === 'win'" type="success">{{ $t('orders.status.win') }}</el-tag>
            <el-tag v-else-if="row.result === 'lose'" type="danger">{{ $t('orders.status.lose') }}</el-tag>
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column prop="created_at" :label="$t('orders.table.created_at')" width="160">
          <template #default="{ row }">{{ formatDate(row.created_at) }}</template>
        </el-table-column>
        <el-table-column :label="$t('orders.table.action')" width="150" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" link @click="viewDetail(row.id)">{{ $t('orders.table.detail') }}</el-button>
            <el-button v-if="row.status === 'pending'" type="danger" link @click="handleCancel(row)">
              {{ $t('orders.table.cancel') }}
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
import { useI18n } from 'vue-i18n'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getOrders, cancelOrder } from '@/api/orders'
import type { Order } from '@/types/order'

const router = useRouter()
const { t } = useI18n()
const loading = ref(false)
const orders = ref<Order[]>([])
const dateRange = ref<[string, string] | null>(null)

const searchForm = reactive({
  status: '',
  market_id: '',
})

const pagination = reactive({ page: 1, limit: 20, total: 0 })

const statusType = (s: string) => ({ pending: 'info', matched: 'primary', settled: 'success', cancelled: 'danger' }[s] || 'info')
const statusLabel = (s: string) => t(`orders.status.${s}`)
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
    ElMessage.error(t('orders.messages.load_error'))
  } finally {
    loading.value = false
  }
}

const handleSearch = () => { pagination.page = 1; loadOrders() }
const handleReset = () => { searchForm.status = ''; searchForm.market_id = ''; dateRange.value = null; handleSearch() }
const viewDetail = (id: number) => router.push(`/orders/${id}`)

const handleCancel = async (order: Order) => {
  const { value } = await ElMessageBox.prompt(t('orders.cancel.prompt'), t('orders.cancel.title'), { inputPattern: /.+/, inputErrorMessage: t('orders.cancel.error_empty') })
  await cancelOrder(order.id, value)
  ElMessage.success(t('orders.cancel.success'))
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
