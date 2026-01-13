<template>
  <div class="user-detail">
    <div class="page-header">
      <el-button icon="ArrowLeft" @click="goBack">返回</el-button>
      <h2>用户详情</h2>
    </div>

    <el-row :gutter="20">
      <el-col :span="16">
        <el-card class="info-card">
          <template #header>基本信息</template>
          <el-descriptions :column="2" border>
            <el-descriptions-item label="用户ID">{{ user.id }}</el-descriptions-item>
            <el-descriptions-item label="钱包地址">
              <span class="address">{{ user.address }}</span>
            </el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag :type="user.status === 'active' ? 'success' : 'danger'">
                {{ user.status === 'active' ? '正常' : '禁用' }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="余额">${{ Number(user.balance || 0).toFixed(2) }}</el-descriptions-item>
            <el-descriptions-item label="黑名单">
              <el-tag v-if="user.blacklisted" type="danger">是</el-tag>
              <span v-else>否</span>
            </el-descriptions-item>
            <el-descriptions-item label="白名单">
              <el-tag v-if="user.whitelisted" type="success">是</el-tag>
              <span v-else>否</span>
            </el-descriptions-item>
            <el-descriptions-item label="注册时间">{{ formatDate(user.created_at) }}</el-descriptions-item>
            <el-descriptions-item label="更新时间">{{ formatDate(user.updated_at) }}</el-descriptions-item>
          </el-descriptions>
        </el-card>

        <el-card class="stats-card">
          <template #header>统计数据</template>
          <el-row :gutter="20">
            <el-col :span="8">
              <div class="stat-item">
                <div class="stat-value">{{ stats.order_count || 0 }}</div>
                <div class="stat-label">总订单数</div>
              </div>
            </el-col>
            <el-col :span="8">
              <div class="stat-item">
                <div class="stat-value">${{ stats.balance || '0.00' }}</div>
                <div class="stat-label">账户余额</div>
              </div>
            </el-col>
            <el-col :span="8">
              <div class="stat-item">
                <div class="stat-value">${{ stats.total_pnl || '0.00' }}</div>
                <div class="stat-label">总盈亏</div>
              </div>
            </el-col>
          </el-row>
        </el-card>

        <!-- 订单历史 -->
        <el-card class="orders-card">
          <template #header>
            <div class="orders-header">
              <span>订单历史</span>
              <el-select v-model="orderFilter.status" placeholder="全部状态" clearable size="small" @change="loadOrders">
                <el-option label="已下单" value="placed" />
                <el-option label="已结算" value="settled" />
                <el-option label="已取消" value="cancelled" />
                <el-option label="已强平" value="liquidated" />
              </el-select>
            </div>
          </template>
          
          <el-table :data="orders" v-loading="ordersLoading" stripe size="small">
            <el-table-column prop="order_id" label="订单ID" width="100" />
            <el-table-column prop="market_title" label="市场" min-width="180">
              <template #default="{ row }">
                {{ row.market_title || `Market #${row.market_id}` }}
              </template>
            </el-table-column>
            <el-table-column prop="amount" label="金额" width="100">
              <template #default="{ row }">
                ${{ Number(row.amount || 0).toFixed(2) }}
              </template>
            </el-table-column>
            <el-table-column prop="option" label="方向" width="80">
              <template #default="{ row }">
                <el-tag :type="row.option === 1 ? 'success' : 'danger'" size="small">
                  {{ row.option === 1 ? 'HOME' : 'AWAY' }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="status" label="状态" width="100">
              <template #default="{ row }">
                <el-tag :type="getStatusType(row.status)" size="small">
                  {{ getStatusText(row.status) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="close_pnl" label="盈亏" width="100">
              <template #default="{ row }">
                <span v-if="row.close_pnl" :class="Number(row.close_pnl) >= 0 ? 'profit' : 'loss'">
                  {{ Number(row.close_pnl) >= 0 ? '+' : '' }}${{ Number(row.close_pnl).toFixed(2) }}
                </span>
                <span v-else>-</span>
              </template>
            </el-table-column>
            <el-table-column prop="created_at" label="创建时间" width="160">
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
          <template #header>操作</template>
          <div class="action-buttons">
            <el-button
              :type="user.status === 'active' ? 'danger' : 'success'"
              @click="toggleStatus"
            >
              {{ user.status === 'active' ? '禁用账户' : '启用账户' }}
            </el-button>
            <el-button
              :type="user.blacklisted ? 'success' : 'danger'"
              @click="toggleBlacklist"
            >
              {{ user.blacklisted ? '移除黑名单' : '加入黑名单' }}
            </el-button>
            <el-button
              :type="user.whitelisted ? 'warning' : 'primary'"
              @click="toggleWhitelist"
            >
              {{ user.whitelisted ? '移除白名单' : '加入白名单' }}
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
import { ElMessage, ElMessageBox } from 'element-plus'
import { getUserDetail, getUserStats, updateUserStatus, setBlacklist, setWhitelist, getUserOrders } from '@/api/users'
import type { User } from '@/types/user'

const route = useRoute()
const router = useRouter()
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
    placed: '已下单',
    settled: '已结算',
    cancelled: '已取消',
    liquidated: '已强平'
  }
  return map[status] || status
}

const loadUser = async () => {
  try {
    const res = await getUserDetail(userId)
    if (res.data) user.value = res.data
  } catch (e) {
    ElMessage.error('加载用户信息失败')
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
  await ElMessageBox.confirm(`确定要${newStatus === 'active' ? '启用' : '禁用'}该用户吗？`)
  await updateUserStatus(userId, newStatus)
  ElMessage.success('操作成功')
  loadUser()
}

const toggleBlacklist = async () => {
  const flag = !user.value.blacklisted
  await ElMessageBox.confirm(`确定要${flag ? '加入' : '移除'}黑名单吗？`)
  await setBlacklist(userId, flag)
  ElMessage.success('操作成功')
  loadUser()
}

const toggleWhitelist = async () => {
  const flag = !user.value.whitelisted
  await ElMessageBox.confirm(`确定要${flag ? '加入' : '移除'}白名单吗？`)
  await setWhitelist(userId, flag)
  ElMessage.success('操作成功')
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
