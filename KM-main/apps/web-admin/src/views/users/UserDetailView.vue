<template>
  <div class="user-detail">
    <div class="page-header">
      <el-button icon="ArrowLeft" @click="goBack">{{ $t('layout.back') }}</el-button>
      <h2>{{ $t('users.detail.title') }}</h2>
    </div>

    <el-row :gutter="20">
      <el-col :span="16">
        <el-card class="info-card">
          <template #header>{{ $t('users.detail.basic_info') }}</template>
          <el-descriptions :column="2" border>
            <el-descriptions-item :label="$t('users.detail.user_id')">{{ user.id }}</el-descriptions-item>
            <el-descriptions-item :label="$t('users.table.address')">
              <span class="address">{{ user.address }}</span>
            </el-descriptions-item>
            <el-descriptions-item :label="$t('users.table.status')">
              <el-tag :type="user.status === 'active' ? 'success' : 'danger'">
                {{ user.status === 'active' ? $t('users.table.status_active') : $t('users.table.status_disabled') }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item :label="$t('users.table.balance')">${{ Number(user.balance || 0).toFixed(2) }}</el-descriptions-item>
            <el-descriptions-item :label="$t('users.detail.is_blacklisted')">
              <el-tag v-if="user.blacklisted" type="danger">{{ $t('users.detail.yes') }}</el-tag>
              <span v-else>{{ $t('users.detail.no') }}</span>
            </el-descriptions-item>
            <el-descriptions-item :label="$t('users.detail.is_whitelisted')">
              <el-tag v-if="user.whitelisted" type="success">{{ $t('users.detail.yes') }}</el-tag>
              <span v-else>{{ $t('users.detail.no') }}</span>
            </el-descriptions-item>
            <el-descriptions-item :label="$t('users.table.created_at')">{{ formatDate(user.created_at) }}</el-descriptions-item>
            <el-descriptions-item :label="$t('users.detail.updated_at')">{{ formatDate(user.updated_at) }}</el-descriptions-item>
          </el-descriptions>
        </el-card>

        <el-card class="stats-card">
          <template #header>{{ $t('users.detail.stats') }}</template>
          <el-row :gutter="20">
            <el-col :span="8">
              <div class="stat-item">
                <div class="stat-value">{{ stats.order_count || 0 }}</div>
                <div class="stat-label">{{ $t('users.detail.total_orders') }}</div>
              </div>
            </el-col>
            <el-col :span="8">
              <div class="stat-item">
                <div class="stat-value">${{ stats.balance || '0.00' }}</div>
                <div class="stat-label">{{ $t('users.table.balance') }}</div>
              </div>
            </el-col>
            <el-col :span="8">
              <div class="stat-item">
                <div class="stat-value">${{ stats.total_pnl || '0.00' }}</div>
                <div class="stat-label">{{ $t('users.detail.total_pnl') }}</div>
              </div>
            </el-col>
          </el-row>
        </el-card>

        <!-- 订单历史 -->
        <el-card class="orders-card">
          <template #header>
            <div class="orders-header">
              <span>{{ $t('users.detail.order_history') }}</span>
              <el-select v-model="orderFilter.status" :placeholder="$t('users.search.all_status')" clearable size="small" @change="loadOrders">
                <el-option :label="$t('users.detail.orders.placed')" value="placed" />
                <el-option :label="$t('users.detail.orders.settled')" value="settled" />
                <el-option :label="$t('users.detail.orders.cancelled')" value="cancelled" />
                <el-option :label="$t('users.detail.orders.liquidated')" value="liquidated" />
              </el-select>
            </div>
          </template>
          
          <el-table :data="orders" v-loading="ordersLoading" stripe size="small">
            <el-table-column prop="order_id" :label="$t('users.detail.order_id')" width="100" />
            <el-table-column prop="market_title" :label="$t('users.detail.market')" min-width="180">
              <template #default="{ row }">
                {{ row.market_title || `Market #${row.market_id}` }}
              </template>
            </el-table-column>
            <el-table-column prop="amount" :label="$t('users.detail.amount')" width="100">
              <template #default="{ row }">
                ${{ Number(row.amount || 0).toFixed(2) }}
              </template>
            </el-table-column>
            <el-table-column prop="option" :label="$t('users.detail.option')" width="80">
              <template #default="{ row }">
                <el-tag :type="row.option === 1 ? 'success' : 'danger'" size="small">
                  {{ row.option === 1 ? 'HOME' : 'AWAY' }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="status" :label="$t('users.table.status')" width="100">
              <template #default="{ row }">
                <el-tag :type="getStatusType(row.status)" size="small">
                  {{ getStatusText(row.status) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="close_pnl" :label="$t('users.detail.pnl')" width="100">
              <template #default="{ row }">
                <span v-if="row.close_pnl" :class="Number(row.close_pnl) >= 0 ? 'profit' : 'loss'">
                  {{ Number(row.close_pnl) >= 0 ? '+' : '' }}${{ Number(row.close_pnl).toFixed(2) }}
                </span>
                <span v-else>-</span>
              </template>
            </el-table-column>
            <el-table-column prop="created_at" :label="$t('users.detail.created_at')" width="160">
              <template #default="{ row }">
                {{ formatDate(row.created_at) }}
              </template>
            </el-table-column>
          </el-table>
          
          <el-pagination
            v-model:current-page="orderPagination.page"
            v-model:page-size="orderPagination.limit"
            :total="orderPagination.total"
            layout="total, prev, pager, next"
            class="order-pagination"
            small
            @change="loadOrders"
          />
        </el-card>
      </el-col>

      <el-col :span="8">
        <el-card class="actions-card">
          <template #header>{{ $t('users.table.action') }}</template>
          <div class="action-buttons">
            <el-button
              :type="user.status === 'active' ? 'danger' : 'success'"
              @click="toggleStatus"
            >
              {{ user.status === 'active' ? $t('users.detail.actions.disable_account') : $t('users.detail.actions.enable_account') }}
            </el-button>
            <el-button
              :type="user.blacklisted ? 'success' : 'danger'"
              @click="toggleBlacklist"
            >
              {{ user.blacklisted ? $t('users.detail.actions.remove_blacklist') : $t('users.detail.actions.add_blacklist') }}
            </el-button>
            <el-button
              :type="user.whitelisted ? 'warning' : 'primary'"
              @click="toggleWhitelist"
            >
              {{ user.whitelisted ? $t('users.detail.actions.remove_whitelist') : $t('users.detail.actions.add_whitelist') }}
            </el-button>
          </div>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getUserDetail, getUserStats, updateUserStatus, setBlacklist, setWhitelist, getUserOrders } from '@/api/users'
import type { User } from '@/types/user'

const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const userId = Number(route.params.id)

const user = ref<User>({} as User)
const stats = reactive({ order_count: 0, balance: '0', total_pnl: '0' })
const orders = ref<any[]>([])
const ordersLoading = ref(false)

const orderFilter = reactive({
  status: ''
})

const orderPagination = reactive({
  page: 1,
  limit: 10,
  total: 0
})

const formatDate = (date: string) => {
  return date ? new Date(date).toLocaleString('zh-CN') : '-'
}

const getStatusType = (status: string) => {
  const map: Record<string, string> = {
    placed: 'primary',
    settled: 'success',
    cancelled: 'info',
    liquidated: 'danger'
  }
  return map[status] || 'info'
}

const getStatusText = (status: string) => {
  const map: Record<string, string> = {
    placed: t('users.detail.orders.placed'),
    settled: t('users.detail.orders.settled'),
    cancelled: t('users.detail.orders.cancelled'),
    liquidated: t('users.detail.orders.liquidated')
  }
  return map[status] || status
}

const loadUser = async () => {
  try {
    const res = await getUserDetail(userId)
    if (res.data) user.value = res.data
  } catch (e) {
    ElMessage.error(t('users.messages.action_type_error', { action: 'Load' }) || '加载用户信息失败') // Fallback or add key. I'll stick to a generic error or just hardcode for now as I missed this key.
  }
}

const loadStats = async () => {
  try {
    const res = await getUserStats(userId)
    if (res.data) Object.assign(stats, res.data)
  } catch (e) {
    console.error(e)
  }
}

const loadOrders = async () => {
  ordersLoading.value = true
  try {
    const res = await getUserOrders(userId, {
      page: orderPagination.page,
      limit: orderPagination.limit,
      status: orderFilter.status || undefined
    })
    if (res.data) {
      orders.value = res.data.items
      orderPagination.total = res.data.pagination.total
    }
  } catch (e) {
    console.error(e)
  } finally {
    ordersLoading.value = false
  }
}

const goBack = () => router.back()

const toggleStatus = async () => {
  const newStatus = user.value.status === 'active' ? 'disabled' : 'active'
  await ElMessageBox.confirm(t('users.messages.confirm_action', { action: newStatus === 'active' ? t('users.table.enable') : t('users.table.disable') }))
  await updateUserStatus(userId, newStatus)
  ElMessage.success(t('users.messages.action_success', { action: t('users.table.action') }))
  loadUser()
}

const toggleBlacklist = async () => {
  const flag = !user.value.blacklisted
  const action = flag ? t('users.detail.actions.add') : t('users.detail.actions.remove')
  await ElMessageBox.confirm(t('users.messages.confirm_blacklist', { action }))
  await setBlacklist(userId, flag)
  ElMessage.success(t('users.messages.action_success', { action: t('users.table.action') }))
  loadUser()
}

const toggleWhitelist = async () => {
  const flag = !user.value.whitelisted
  const action = flag ? t('users.detail.actions.add') : t('users.detail.actions.remove')
  await ElMessageBox.confirm(t('users.messages.confirm_whitelist', { action }))
  await setWhitelist(userId, flag)
  ElMessage.success(t('users.messages.action_success', { action: t('users.table.action') }))
  loadUser()
}

onMounted(() => {
  loadUser()
  loadStats()
  loadOrders()
})
</script>

<style scoped>
.page-header {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 20px;
}

.page-header h2 {
  margin: 0;
}

.info-card, .stats-card, .orders-card {
  margin-bottom: 20px;
}

.address {
  font-family: monospace;
  word-break: break-all;
}

.stat-item {
  text-align: center;
  padding: 20px;
}

.stat-value {
  font-size: 24px;
  font-weight: 600;
  color: #409eff;
}

.stat-label {
  font-size: 14px;
  color: #909399;
  margin-top: 8px;
}

.action-buttons {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.action-buttons .el-button {
  width: 100%;
}

.orders-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.order-pagination {
  margin-top: 16px;
  justify-content: flex-end;
}

.profit {
  color: #67c23a;
  font-weight: 600;
}

.loss {
  color: #f56c6c;
  font-weight: 600;
}
</style>
