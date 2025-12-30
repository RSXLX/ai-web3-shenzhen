<template>
  <div class="market-detail">
    <div class="page-header">
      <el-button icon="ArrowLeft" @click="$router.back()">返回</el-button>
      <h2>市场详情 #{{ market.id }}</h2>
    </div>

    <el-row :gutter="20">
      <el-col :span="16">
        <el-card class="info-card">
          <template #header>基本信息</template>
          <el-descriptions :column="2" border>
            <el-descriptions-item label="市场ID">{{ market.market_id }}</el-descriptions-item>
            <el-descriptions-item label="运动类型">{{ market.sport }}</el-descriptions-item>
            <el-descriptions-item label="主队">{{ market.home_team }}</el-descriptions-item>
            <el-descriptions-item label="客队">{{ market.away_team }}</el-descriptions-item>
            <el-descriptions-item label="比分">{{ market.home_score }} : {{ market.away_score }}</el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag>{{ market.status }}</el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="初始赔率">
              {{ (market.odds_home_bps / 100).toFixed(2) }} / {{ (market.odds_away_bps / 100).toFixed(2) }}
            </el-descriptions-item>
            <el-descriptions-item label="实时赔率">
              {{ (market.live_odds_home_bps / 100).toFixed(2) }} / {{ (market.live_odds_away_bps / 100).toFixed(2) }}
            </el-descriptions-item>
            <el-descriptions-item label="比赛时间">{{ formatDate(market.game_time) }}</el-descriptions-item>
            <el-descriptions-item label="链上市场ID">{{ market.onchain_market_id || '-' }}</el-descriptions-item>
          </el-descriptions>
        </el-card>
      </el-col>

      <el-col :span="8">
        <el-card>
          <template #header>操作</template>
          <div class="action-buttons">
            <el-button type="primary" @click="$router.push(`/markets/${market.id}/edit`)">编辑市场</el-button>
            <el-button v-if="market.status === 'active'" type="success" @click="handleSettle">结算市场</el-button>
            <el-button v-if="market.status === 'pending'" type="warning" @click="handleDeactivate">停用市场</el-button>
            <el-button v-if="!market.onchain_market_id" type="info" @click="handleBind">绑定链上</el-button>
          </div>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getMarketDetail, settleMarket, deactivateMarket, bindOnchain } from '@/api/markets'
import type { Market } from '@/types/market'

const route = useRoute()
const router = useRouter()
const market = ref<Market>({} as Market)

const formatDate = (d: string) => d ? new Date(d).toLocaleString('zh-CN') : '-'

const loadMarket = async () => {
  const res = await getMarketDetail(Number(route.params.id))
  if (res.data) market.value = res.data
}

const handleSettle = async () => {
  const { value } = await ElMessageBox.prompt('请输入获胜方（0=主队, 1=客队）', '结算')
  await settleMarket(market.value.id, Number(value))
  ElMessage.success('结算成功')
  loadMarket()
}

const handleDeactivate = async () => {
  await ElMessageBox.confirm('确定停用该市场吗？')
  await deactivateMarket(market.value.id)
  ElMessage.success('已停用')
  loadMarket()
}

const handleBind = async () => {
  const { value } = await ElMessageBox.prompt('请输入链上市场ID', '绑定')
  await bindOnchain(market.value.id, value)
  ElMessage.success('绑定成功')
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
</style>
