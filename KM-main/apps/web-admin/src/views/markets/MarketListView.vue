<template>
  <div class="market-list">
    <div class="page-header">
      <h2>{{ $t('markets.title') }}</h2>
      <el-button type="primary" icon="Plus" @click="$router.push('/markets/create')">{{ $t('markets.create') }}</el-button>
    </div>

    <el-card class="search-card">
      <el-form :inline="true" :model="searchForm">
        <el-form-item :label="$t('markets.form.keyword')">
          <el-input v-model="searchForm.q" :placeholder="$t('markets.form.keyword_placeholder')" clearable @keyup.enter="handleSearch" />
        </el-form-item>
        <el-form-item :label="$t('markets.status.label')">
          <el-select v-model="searchForm.status" :placeholder="$t('markets.status.all')" clearable style="width: 120px">
            <el-option :label="$t('markets.status.pending')" value="pending" />
            <el-option :label="$t('markets.status.active')" value="active" />
            <el-option :label="$t('markets.status.settled')" value="settled" />
            <el-option :label="$t('markets.status.cancelled')" value="cancelled" />
          </el-select>
        </el-form-item>
        <el-form-item :label="$t('markets.form.league')">
          <el-select v-model="searchForm.league" :placeholder="$t('markets.status.all')" clearable style="width: 120px">
            <el-option label="NBA" value="NBA" />
            <el-option label="NFL" value="NFL" />
            <el-option label="Soccer" value="Soccer" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" @click="handleSearch">{{ $t('users.search.submit') }}</el-button>
          <el-button @click="resetSearch">{{ $t('users.search.reset') }}</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card>
      <el-table :data="markets" v-loading="loading" stripe>
        <el-table-column prop="id" label="ID" width="60" />
        <el-table-column prop="market_id" :label="$t('markets.table.market_id')" width="100" />
        <el-table-column :label="$t('markets.table.match')" min-width="200">
          <template #default="{ row }">
            <div class="match-info">
              <span class="home-team">{{ row.home_name || row.option_a }}</span>
              <span class="vs">vs</span>
              <span class="away-team">{{ row.away_name || row.option_b }}</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column :label="$t('markets.table.start_time')" width="160" sortable prop="start_time">
          <template #default="{ row }">{{ formatDate(row.start_time) }}</template>
        </el-table-column>
        <el-table-column :label="$t('markets.table.score')" width="80">
          <template #default="{ row }">{{ row.home_score }} : {{ row.away_score }}</template>
        </el-table-column>
        <el-table-column :label="$t('markets.table.odds')" width="120">
          <template #default="{ row }">
            {{ (row.odds_home_bps / 100).toFixed(2) }} / {{ (row.odds_away_bps / 100).toFixed(2) }}
          </template>
        </el-table-column>
        <el-table-column prop="status" :label="$t('markets.table.status')" width="100">
          <template #default="{ row }">
            <el-tag :type="statusType(row.status)">{{ statusLabel(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column :label="$t('markets.table.onchain')" width="80">
          <template #default="{ row }">
            <el-tag v-if="row.onchain_market_id" type="success" size="small">{{ $t('markets.table.onchain_bound') }}</el-tag>
            <el-tag v-else type="info" size="small">{{ $t('markets.table.onchain_unbound') }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column :label="$t('markets.table.action')" width="180" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" link @click="viewDetail(row.id)">{{ $t('markets.table.detail') }}</el-button>
            <el-button type="warning" link @click="$router.push(`/markets/${row.id}/edit`)">{{ $t('markets.table.edit') }}</el-button>
            <el-button v-if="row.status === 'active'" type="success" link @click="handleSettle(row)">{{ $t('markets.table.settle') }}</el-button>
          </template>
        </el-table-column>
      </el-table>

      <el-pagination
        v-model:current-page="pagination.page"
        :total="pagination.total"
        layout="total, prev, pager, next"
        class="pagination"
        @change="loadMarkets"
      />
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getMarkets, settleMarket } from '@/api/markets'
import type { Market } from '@/types/market'

const router = useRouter()
const { t } = useI18n()
const loading = ref(false)
const markets = ref<Market[]>([])
const searchForm = reactive({ status: '', q: '', league: '' })
const pagination = reactive({ page: 1, limit: 20, total: 0 })

const formatDate = (d: string) => d ? new Date(d).toLocaleString('zh-CN', { hour12: false }) : '-'

const statusType = (s: string) => ({ pending: 'info', active: 'primary', settled: 'success', cancelled: 'danger' }[s] || 'info')
const statusLabel = (s: string) => t(`markets.status.${s}`)

const loadMarkets = async () => {
  loading.value = true
  try {
    const res = await getMarkets({ 
      page: pagination.page, 
      status: searchForm.status || undefined,
      league: searchForm.league || undefined,
      q: searchForm.q || undefined
    })
    if (res.data) { markets.value = res.data.items; pagination.total = res.data.pagination.total }
  } finally { loading.value = false }
}

const handleSearch = () => { pagination.page = 1; loadMarkets() }
const resetSearch = () => { searchForm.status = ''; searchForm.league = ''; searchForm.q = ''; handleSearch() }
const viewDetail = (id: number) => router.push(`/markets/${id}`)

const handleSettle = async (market: Market) => {
  const { value } = await ElMessageBox.prompt(t('markets.settle.prompt'), t('markets.settle.title'))
  await settleMarket(market.id, Number(value))
  ElMessage.success(t('markets.settle.success'))
  loadMarkets()
}

onMounted(loadMarkets)
</script>

<style scoped>
.page-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; }
.page-header h2 { margin: 0; }
.search-card { margin-bottom: 20px; }
.pagination { margin-top: 20px; justify-content: flex-end; }
.match-info { font-weight: bold; }
.match-info .vs { margin: 0 8px; color: #909399; font-weight: normal; }
</style>
