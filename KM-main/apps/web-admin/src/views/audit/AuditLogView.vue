<template>
  <div class="audit-log">
    <div class="page-header"><h2>{{ $t('audit.title') }}</h2></div>

    <el-card class="search-card">
      <el-form :inline="true" :model="searchForm">
        <el-form-item :label="$t('audit.search.actor')">
          <el-input v-model="searchForm.actor" :placeholder="$t('audit.search.actor_placeholder')" clearable @keyup.enter="handleSearch" />
        </el-form-item>
        <el-form-item :label="$t('audit.search.resource')">
          <el-select v-model="searchForm.resource" :placeholder="$t('audit.search.all')" clearable style="width: 140px">
            <el-option :label="$t('audit.search.users')" value="users" />
            <el-option :label="$t('audit.search.orders')" value="orders" />
            <el-option :label="$t('audit.search.markets')" value="markets" />
            <el-option :label="$t('audit.search.admins')" value="admin_users" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" @click="handleSearch">{{ $t('users.search.submit') }}</el-button>
          <el-button @click="resetSearch">{{ $t('users.search.reset') }}</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card>
      <el-table :data="logs" v-loading="loading" stripe>
        <el-table-column prop="id" :label="$t('audit.table.id')" width="80" />
        <el-table-column prop="actor_id" :label="$t('audit.table.actor')" width="100" />
        <el-table-column prop="action" :label="$t('audit.table.action')" width="180" />
        <el-table-column prop="resource" :label="$t('audit.table.resource')" width="120" />
        <el-table-column prop="resource_id" :label="$t('audit.table.resource_id')" width="100" />
        <el-table-column :label="$t('audit.table.detail')">
          <template #default="{ row }">
            <el-button type="primary" link @click="showPayload(row)">{{ $t('audit.table.view') }}</el-button>
          </template>
        </el-table-column>
        <el-table-column prop="created_at" :label="$t('audit.table.time')" width="180">
          <template #default="{ row }">{{ formatDate(row.created_at) }}</template>
        </el-table-column>
      </el-table>

      <el-pagination
        v-model:current-page="pagination.page"
        :total="pagination.total"
        layout="total, prev, pager, next"
        class="pagination"
        @change="loadLogs"
      />
    </el-card>

    <el-dialog v-model="dialogVisible" :title="$t('audit.dialog.title')" width="600">
      <pre>{{ JSON.stringify(selectedPayload, null, 2) }}</pre>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { getAuditLogs, type AuditLog } from '@/api/audit'

const loading = ref(false)
const logs = ref<AuditLog[]>([])
const dialogVisible = ref(false)
const selectedPayload = ref<unknown>(null)

const searchForm = reactive({ actor: '', resource: '' })
const pagination = reactive({ page: 1, limit: 20, total: 0 })

const formatDate = (d: string) => new Date(d).toLocaleString('zh-CN')

const loadLogs = async () => {
  loading.value = true
  try {
    const res = await getAuditLogs({
      page: pagination.page,
      limit: pagination.limit,
      actor: searchForm.actor ? Number(searchForm.actor) : undefined,
      resource: searchForm.resource || undefined,
    })
    if (res.data) { logs.value = res.data.items; pagination.total = res.data.pagination.total }
  } finally { loading.value = false }
}

const handleSearch = () => { pagination.page = 1; loadLogs() }
const resetSearch = () => { searchForm.actor = ''; searchForm.resource = ''; handleSearch() }
const showPayload = (log: AuditLog) => { selectedPayload.value = log.payload; dialogVisible.value = true }

onMounted(loadLogs)
</script>

<style scoped>
.page-header { margin-bottom: 20px; }
.page-header h2 { margin: 0; }
.search-card { margin-bottom: 20px; }
.pagination { margin-top: 20px; justify-content: flex-end; }
pre { background: #f5f7fa; padding: 16px; border-radius: 4px; overflow: auto; max-height: 400px; }
</style>
