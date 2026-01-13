<template>
  <div class="user-list">
    <div class="page-header">
      <h2>用户管理</h2>
    </div>

    <!-- 搜索栏 -->
    <el-card class="search-card">
      <el-form :inline="true" :model="searchForm">
        <el-form-item label="搜索">
          <el-input v-model="searchForm.search" placeholder="用户ID/地址 (回车搜索)" clearable @keyup.enter="handleSearch" />
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="searchForm.status" placeholder="全部状态" clearable>
            <el-option label="正常" value="active" />
            <el-option label="禁用" value="disabled" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleSearch">搜索</el-button>
          <el-button @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <!-- 批量操作栏 -->
    <el-card v-if="selectedUsers.length > 0" class="batch-card">
      <div class="batch-actions">
        <span class="selected-count">已选择 {{ selectedUsers.length }} 个用户</span>
        <el-button type="danger" size="small" @click="handleBatchDisable" :loading="batchLoading">
          批量禁用
        </el-button>
        <el-button type="success" size="small" @click="handleBatchEnable" :loading="batchLoading">
          批量启用
        </el-button>
        <el-button size="small" @click="clearSelection">取消选择</el-button>
      </div>
    </el-card>

    <!-- 工具栏 -->
    <el-card class="toolbar-card">
      <div class="toolbar">
        <el-button type="primary" plain @click="handleExport" :loading="exportLoading">
          <el-icon><Download /></el-icon>
          导出 CSV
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
        <el-table-column prop="address" label="钱包地址" min-width="200">
          <template #default="{ row }">
            <span class="address">{{ formatAddress(row.address) }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="balance" label="余额" width="120">
          <template #default="{ row }">
            {{ Number(row.balance || 0).toFixed(2) }}
          </template>
        </el-table-column>
        <el-table-column prop="status" label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="row.status === 'active' ? 'success' : 'danger'">
              {{ row.status === 'active' ? '正常' : '禁用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="标记" width="120">
          <template #default="{ row }">
            <el-tag v-if="row.blacklisted" type="danger" size="small">黑名单</el-tag>
            <el-tag v-if="row.whitelisted" type="success" size="small">白名单</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="created_at" label="注册时间" width="180">
          <template #default="{ row }">
            {{ formatDate(row.created_at) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="200" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" link @click="viewDetail(row.id)">详情</el-button>
            <el-button
              :type="row.status === 'active' ? 'danger' : 'success'"
              link
              @click="toggleStatus(row)"
            >
              {{ row.status === 'active' ? '禁用' : '启用' }}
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
import { ElMessage, ElMessageBox } from 'element-plus'
import { Download } from '@element-plus/icons-vue'
import { getUsers, updateUserStatus, batchUpdateStatus, exportUsersCSV } from '@/api/users'
import type { User } from '@/types/user'

const router = useRouter()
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
  const action = newStatus === 'active' ? '启用' : '禁用'
  
  try {
    await ElMessageBox.confirm(`确定要${action}该用户吗？`, '提示', {
      type: 'warning',
    })
    await updateUserStatus(user.id, newStatus)
    ElMessage.success(`${action}成功`)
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
      `确定要禁用选中的 ${selectedUsers.value.length} 个用户吗？`,
      '批量禁用',
      { type: 'warning' }
    )
    
    batchLoading.value = true
    const userIds = selectedUsers.value.map(u => u.id)
    const res = await batchUpdateStatus(userIds, 'disabled')
    
    if (res.data) {
      ElMessage.success(`成功禁用 ${res.data.updated} 个用户`)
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
      `确定要启用选中的 ${selectedUsers.value.length} 个用户吗？`,
      '批量启用',
      { type: 'warning' }
    )
    
    batchLoading.value = true
    const userIds = selectedUsers.value.map(u => u.id)
    const res = await batchUpdateStatus(userIds, 'active')
    
    if (res.data) {
      ElMessage.success(`成功启用 ${res.data.updated} 个用户`)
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
    ElMessage.success('导出已开始，请检查下载')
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
