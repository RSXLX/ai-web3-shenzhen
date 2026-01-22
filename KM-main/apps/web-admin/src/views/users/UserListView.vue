<template>
  <div class="user-list">
    <div class="page-header">
      <h2>{{ $t('users.title') }}</h2>
    </div>

    <!-- 搜索栏 -->
    <el-card class="search-card">
      <el-form :inline="true" :model="searchForm">
        <el-form-item :label="$t('users.search.label')">
          <el-input v-model="searchForm.search" :placeholder="$t('users.search.placeholder')" clearable @keyup.enter="handleSearch" />
        </el-form-item>
        <el-form-item :label="$t('users.search.status')">
          <el-select v-model="searchForm.status" :placeholder="$t('users.search.all_status')" clearable>
            <el-option :label="$t('users.search.active')" value="active" />
            <el-option :label="$t('users.search.disabled')" value="disabled" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleSearch">{{ $t('users.search.submit') }}</el-button>
          <el-button @click="handleReset">{{ $t('users.search.reset') }}</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <!-- 批量操作栏 -->
    <el-card v-if="selectedUsers.length > 0" class="batch-card">
      <div class="batch-actions">
        <span class="selected-count">{{ $t('users.batch.selected', { count: selectedUsers.length }) }}</span>
        <el-button type="danger" size="small" @click="handleBatchDisable" :loading="batchLoading">
          {{ $t('users.batch.disable') }}
        </el-button>
        <el-button type="success" size="small" @click="handleBatchEnable" :loading="batchLoading">
          {{ $t('users.batch.enable') }}
        </el-button>
        <el-button size="small" @click="clearSelection">{{ $t('users.batch.cancel') }}</el-button>
      </div>
    </el-card>

    <!-- 工具栏 -->
    <el-card class="toolbar-card">
      <div class="toolbar">
        <el-button type="primary" plain @click="handleExport" :loading="exportLoading">
          <el-icon><Download /></el-icon>
          {{ $t('users.batch.export_csv') }}
        </el-button>
      </div>
    </el-card>

    <!-- 数据表格 -->
    <el-card class="table-card">
      <el-table 
        :data="users" 
        v-loading="loading" 
        stripe 
        @selection-change="handleSelectionChange"
        ref="tableRef"
      >
        <el-table-column type="selection" width="55" />
        <el-table-column prop="id" label="ID" width="80" />
        <el-table-column prop="address" :label="$t('users.table.address')" min-width="200">
          <template #default="{ row }">
            <span class="address">{{ formatAddress(row.address) }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="balance" :label="$t('users.table.balance')" width="120">
          <template #default="{ row }">
            {{ Number(row.balance || 0).toFixed(2) }}
          </template>
        </el-table-column>
        <el-table-column prop="status" :label="$t('users.table.status')" width="100">
          <template #default="{ row }">
            <el-tag :type="row.status === 'active' ? 'success' : 'danger'">
              {{ row.status === 'active' ? $t('users.table.status_active') : $t('users.table.status_disabled') }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column :label="$t('users.table.tags')" width="120">
          <template #default="{ row }">
            <el-tag v-if="row.blacklisted" type="danger" size="small">{{ $t('users.table.blacklist') }}</el-tag>
            <el-tag v-if="row.whitelisted" type="success" size="small">{{ $t('users.table.whitelist') }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="created_at" :label="$t('users.table.created_at')" width="180">
          <template #default="{ row }">
            {{ formatDate(row.created_at) }}
          </template>
        </el-table-column>
        <el-table-column :label="$t('users.table.action')" width="200" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" link @click="viewDetail(row.id)">{{ $t('users.table.detail') }}</el-button>
            <el-button
              :type="row.status === 'active' ? 'danger' : 'success'"
              link
              @click="toggleStatus(row)"
            >
              {{ row.status === 'active' ? $t('users.table.disable') : $t('users.table.enable') }}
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
        @change="loadUsers"
      />
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Download } from '@element-plus/icons-vue'
import { getUsers, updateUserStatus, batchUpdateStatus, exportUsersCSV } from '@/api/users'
import type { User } from '@/types/user'

const router = useRouter()
const { t } = useI18n()
const loading = ref(false)
const batchLoading = ref(false)
const exportLoading = ref(false)
const users = ref<User[]>([])
const selectedUsers = ref<User[]>([])
const tableRef = ref()

const searchForm = reactive({
  search: '',
  status: '',
})

const pagination = reactive({
  page: 1,
  limit: 20,
  total: 0,
})

const formatAddress = (address: string) => {
  if (!address) return '-'
  return `${address.slice(0, 6)}...${address.slice(-4)}`
}

const formatDate = (date: string) => {
  return new Date(date).toLocaleString('zh-CN')
}

const loadUsers = async () => {
  loading.value = true
  try {
    const res = await getUsers({
      page: pagination.page,
      limit: pagination.limit,
      search: searchForm.search || undefined,
      status: searchForm.status || undefined,
    })
    if (res.data) {
      users.value = res.data.items
      pagination.total = res.data.pagination.total
    }
  } catch (e) {
    console.error(e)
  } finally {
    loading.value = false
  }
}

const handleSearch = () => {
  pagination.page = 1
  loadUsers()
}

const handleReset = () => {
  searchForm.search = ''
  searchForm.status = ''
  handleSearch()
}

const viewDetail = (id: number) => {
  router.push(`/users/${id}`)
}

const toggleStatus = async (user: User) => {
  const newStatus = user.status === 'active' ? 'disabled' : 'active'
  const action = newStatus === 'active' ? t('users.table.enable') : t('users.table.disable')
  
  try {
    await ElMessageBox.confirm(t('users.messages.confirm_action', { action }), '提示', {
      type: 'warning',
    })
    await updateUserStatus(user.id, newStatus)
    ElMessage.success(t('users.messages.action_success', { action }))
    loadUsers()
  } catch (e) {
    // 用户取消
  }
}

// 选择处理
const handleSelectionChange = (selection: User[]) => {
  selectedUsers.value = selection
}

const clearSelection = () => {
  tableRef.value?.clearSelection()
  selectedUsers.value = []
}

// 批量禁用
const handleBatchDisable = async () => {
  if (selectedUsers.value.length === 0) return
  
  try {
    await ElMessageBox.confirm(
      t('users.messages.confirm_batch_action', { action: t('users.batch.disable'), count: selectedUsers.value.length }),
      t('users.batch.disable'),
      { type: 'warning' }
    )
    
    batchLoading.value = true
    const userIds = selectedUsers.value.map(u => u.id)
    const res = await batchUpdateStatus(userIds, 'disabled')
    
    if (res.data) {
      ElMessage.success(t('users.messages.batch_action_success', { action: t('users.table.disable'), count: res.data.updated }))
      clearSelection()
      loadUsers()
    }
  } catch (e) {
    // 用户取消
  } finally {
    batchLoading.value = false
  }
}

// 批量启用
const handleBatchEnable = async () => {
  if (selectedUsers.value.length === 0) return
  
  try {
    await ElMessageBox.confirm(
      t('users.messages.confirm_batch_action', { action: t('users.batch.enable'), count: selectedUsers.value.length }),
      t('users.batch.enable'),
      { type: 'warning' }
    )
    
    batchLoading.value = true
    const userIds = selectedUsers.value.map(u => u.id)
    const res = await batchUpdateStatus(userIds, 'active')
    
    if (res.data) {
      ElMessage.success(t('users.messages.batch_action_success', { action: t('users.table.enable'), count: res.data.updated }))
      clearSelection()
      loadUsers()
    }
  } catch (e) {
    // 用户取消
  } finally {
    batchLoading.value = false
  }
}

// 导出 CSV
const handleExport = () => {
  exportLoading.value = true
  try {
    exportUsersCSV({
      search: searchForm.search || undefined,
      status: searchForm.status || undefined,
    })
    ElMessage.success(t('users.messages.export_start'))
  } finally {
    setTimeout(() => {
      exportLoading.value = false
    }, 1000)
  }
}

onMounted(() => {
  loadUsers()
})
</script>

<style scoped>
.page-header {
  margin-bottom: 20px;
}

.page-header h2 {
  margin: 0;
  font-size: 20px;
  color: #303133;
}

.search-card {
  margin-bottom: 20px;
}

.batch-card {
  margin-bottom: 20px;
  background: #fef0f0;
  border-color: #fab6b6;
}

.batch-actions {
  display: flex;
  align-items: center;
  gap: 12px;
}

.selected-count {
  font-weight: 600;
  color: #f56c6c;
}

.toolbar-card {
  margin-bottom: 20px;
}

.toolbar {
  display: flex;
  justify-content: flex-end;
}

.table-card {
  background: #fff;
}

.address {
  font-family: monospace;
}

.pagination {
  margin-top: 20px;
  justify-content: flex-end;
}
</style>
