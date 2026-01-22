<template>
  <div class="market-detail">
    <div class="page-header">
      <el-button icon="ArrowLeft" @click="$router.back()">{{ $t('layout.back') }}</el-button>
      <h2>{{ $t('markets.detail') }} #{{ market.id }}</h2>
    </div>

    <el-row :gutter="20">
      <el-col :span="16">
        <el-card class="info-card">
          <template #header>{{ $t('users.detail.basic_info') }}</template>
          <el-descriptions :column="2" border>
            <el-descriptions-item :label="$t('markets.table.market_id')">{{ market.market_id }}</el-descriptions-item>
            <el-descriptions-item :label="$t('markets.detail_labels.sport')">{{ market.sport }}</el-descriptions-item>
            <el-descriptions-item :label="$t('markets.form.home_team')">{{ market.home_name }}</el-descriptions-item>
            <el-descriptions-item :label="$t('markets.form.away_team')">{{ market.away_name }}</el-descriptions-item>
            <el-descriptions-item :label="$t('markets.table.score')">{{ market.home_score }} : {{ market.away_score }}</el-descriptions-item>
            <el-descriptions-item :label="$t('markets.table.status')">
              <el-tag>{{ market.status }}</el-tag>
            </el-descriptions-item>
            <el-descriptions-item :label="$t('markets.detail_labels.initial_odds')">
              {{ (market.odds_home_bps / 100).toFixed(2) }} / {{ (market.odds_away_bps / 100).toFixed(2) }}
            </el-descriptions-item>
            <el-descriptions-item :label="$t('markets.table.start_time')">{{ formatDate(market.start_time) }}</el-descriptions-item>
            <el-descriptions-item :label="$t('markets.detail_labels.onchain_id')">{{ market.onchain_market_id || '-' }}</el-descriptions-item>
          </el-descriptions>
        </el-card>
      </el-col>

      <el-col :span="8">
        <el-card>
          <template #header>{{ $t('markets.table.action') }}</template>
          <div class="action-buttons">
            <el-button type="primary" @click="$router.push(`/markets/${market.id}/edit`)">{{ $t('markets.edit') }}</el-button>
            <el-button v-if="market.status === 'active'" type="success" @click="handleSettle">{{ $t('markets.table.settle') }}</el-button>
            <el-button v-if="market.status === 'pending'" type="warning" @click="handleDeactivate">{{ $t('markets.detail_labels.btn_deactivate') }}</el-button>
            <el-button v-if="!market.onchain_market_id" type="info" @click="handleBind">{{ $t('markets.detail_labels.btn_bind') }}</el-button>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <!-- 结算弹窗 -->
    <el-dialog v-model="settleVisible" :title="$t('markets.settle.title')" width="500px">
      <div class="settle-dialog-content">
        <p class="settle-tip">{{ $t('markets.detail_labels.settle_tip') }}</p>
        <div class="team-choices">
          <el-radio-group v-model="settleOption" size="large">
            <el-radio :value="0" border>{{ market.home_name }} ({{ $t('markets.form.home_team') }}) {{ $t('markets.detail_labels.win') }}</el-radio>
            <el-radio :value="1" border>{{ market.away_name }} ({{ $t('markets.form.away_team') }}) {{ $t('markets.detail_labels.win') }}</el-radio>
          </el-radio-group>
        </div>
        <div v-if="settleOption !== undefined" class="settle-confirm-tip">
          {{ $t('markets.detail_labels.confirm_settle') }}<span class="highlight">{{ settleOption === 0 ? market.home_name : market.away_name }}</span> {{ $t('markets.detail_labels.win') }}
        </div>
      </div>
      <template #footer>
        <span class="dialog-footer">
          <el-button @click="settleVisible = false">{{ $t('users.batch.cancel') }}</el-button>
          <el-button type="primary" :loading="settling" :disabled="settleOption === undefined" @click="confirmSettle">
            {{ $t('markets.detail_labels.btn_confirm_settle') }}
          </el-button>
        </span>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getMarketDetail, settleMarket, deactivateMarket, bindOnchain } from '@/api/markets'
import type { Market } from '@/types/market'

const route = useRoute()
const { t } = useI18n()
const market = ref<Market>({} as Market)
const settleVisible = ref(false)
const settleOption = ref<number>()
const settling = ref(false)

const formatDate = (d: string) => d ? new Date(d).toLocaleString('zh-CN') : '-'

const loadMarket = async () => {
  const res = await getMarketDetail(Number(route.params.id))
  if (res.data) market.value = res.data
}

const handleSettle = () => {
  settleOption.value = undefined
  settleVisible.value = true
}

const confirmSettle = async () => {
  if (settleOption.value === undefined) return
  settling.value = true
  try {
    await settleMarket(market.value.id, settleOption.value)
    ElMessage.success(t('markets.settle.success'))
    settleVisible.value = false
    loadMarket()
  } finally {
    settling.value = false
  }
}

const handleDeactivate = async () => {
  await ElMessageBox.confirm(t('markets.messages.confirm_deactivate'))
  await deactivateMarket(market.value.id)
  ElMessage.success(t('markets.messages.deactivate_success'))
  loadMarket()
}

const handleBind = async () => {
  const { value } = await ElMessageBox.prompt(t('markets.bind.prompt'), t('markets.bind.title'))
  await bindOnchain(market.value.id, value)
  ElMessage.success(t('markets.bind.success'))
  loadMarket()
}

onMounted(loadMarket)
</script>

<style scoped>
.page-header { display: flex; align-items: center; gap: 16px; margin-bottom: 20px; }
.page-header h2 { margin: 0; }
.info-card { margin-bottom: 20px; }
.action-buttons { display: flex; flex-direction: column; gap: 12px; }
.action-buttons .el-button { width: 100%; }
.settle-tip { margin-bottom: 20px; color: #606266; }
.team-choices { display: flex; justify-content: center; margin-bottom: 20px; }
.settle-confirm-tip { text-align: center; margin-top: 10px; font-weight: bold; }
.highlight { color: #f56c6c; font-size: 1.2em; }
</style>
