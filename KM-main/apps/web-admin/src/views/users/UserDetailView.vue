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
              <el-tag v-if="user.is_blacklisted" type="danger">是</el-tag>
              <span v-else>否</span>
            </el-descriptions-item>
            <el-descriptions-item label="白名单">
              <el-tag v-if="user.is_whitelisted" type="success">是</el-tag>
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
                <div class="stat-value">{{ stats.total_orders }}</div>
                <div class="stat-label">总订单数</div>
              </div>
            </el-col>
            <el-col :span="8">
              <div class="stat-item">
                <div class="stat-value">${{ stats.total_volume?.toFixed(2) }}</div>
                <div class="stat-label">总交易量</div>
              </div>
            </el-col>
            <el-col :span="8">
              <div class="stat-item">
                <div class="stat-value">{{ (stats.win_rate * 100).toFixed(1) }}%</div>
                <div class="stat-label">胜率</div>
              </div>
            </el-col>
          </el-row>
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
              :type="user.is_blacklisted ? 'success' : 'danger'"
              @click="toggleBlacklist"
            >
              {{ user.is_blacklisted ? '移除黑名单' : '加入黑名单' }}
            </el-button>
            <el-button
              :type="user.is_whitelisted ? 'warning' : 'primary'"
              @click="toggleWhitelist"
            >
              {{ user.is_whitelisted ? '移除白名单' : '加入白名单' }}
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
import { getUserDetail, getUserStats, updateUserStatus, setBlacklist, setWhitelist } from '@/api/users'
import type { User } from '@/types/user'

const route = useRoute()
const router = useRouter()
const userId = Number(route.params.id)

const user = ref<User>({} as User)
const stats = reactive({ total_orders: 0, total_volume: 0, win_rate: 0 })

const formatDate = (date: string) => {
  return date ? new Date(date).toLocaleString('zh-CN') : '-'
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

const goBack = () => router.back()

const toggleStatus = async () => {
  const newStatus = user.value.status === 'active' ? 'disabled' : 'active'
  await ElMessageBox.confirm(`确定要${newStatus === 'active' ? '启用' : '禁用'}该用户吗？`)
  await updateUserStatus(userId, newStatus)
  ElMessage.success('操作成功')
  loadUser()
}

const toggleBlacklist = async () => {
  const flag = !user.value.is_blacklisted
  await ElMessageBox.confirm(`确定要${flag ? '加入' : '移除'}黑名单吗？`)
  await setBlacklist(userId, flag)
  ElMessage.success('操作成功')
  loadUser()
}

const toggleWhitelist = async () => {
  const flag = !user.value.is_whitelisted
  await ElMessageBox.confirm(`确定要${flag ? '加入' : '移除'}白名单吗？`)
  await setWhitelist(userId, flag)
  ElMessage.success('操作成功')
  loadUser()
}

onMounted(() => {
  loadUser()
  loadStats()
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

.info-card, .stats-card {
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
</style>
