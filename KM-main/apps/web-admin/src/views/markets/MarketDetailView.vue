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
            <el-descriptions-item label="主队">{{ market.home_name }}</el-descriptions-item>
            <el-descriptions-item label="客队">{{ market.away_name }}</el-descriptions-item>
            <el-descriptions-item label="比分">{{ market.home_score }} : {{ market.away_score }}</el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag>{{ market.status }}</el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="初始赔率">
              {{ (market.odds_home_bps / 100).toFixed(2) }} / {{ (market.odds_away_bps / 100).toFixed(2) }}
            </el-descriptions-item>
            <el-descriptions-item label="比赛时间">{{ formatDate(market.start_time) }}</el-descriptions-item>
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

    <!-- 结算弹窗 -->
    <el-dialog v-model="settleVisible" title="结算市场" width="500px">
      <div class="settle-dialog-content">
        <p class="settle-tip">请选择获胜方，此操作将触发链上和数据库的结算流程，不可撤销。</p>
        <div class="team-choices">
          <el-radio-group v-model="settleOption" size="large">
            <el-radio :value="0" border>{{ market.home_name }} (主) 胜</el-radio>
            <el-radio :value="1" border>{{ market.away_name }} (客) 胜</el-radio>
          </el-radio-group>
        </div>
        <div v-if="settleOption !== undefined" class="settle-confirm-tip">
          即将结算为：<span class="highlight">{{ settleOption === 0 ? market.home_name : market.away_name }}</span> 胜
        </div>
      </div>
      <template #footer>
        <span class="dialog-footer">
          <el-button @click="settleVisible = false">取消</el-button>
          <el-button type="primary" :loading="settling" :disabled="settleOption === undefined" @click="confirmSettle">
            确认结算
          </el-button>
        </span>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getMarketDetail, settleMarket, deactivateMarket, bindOnchain } from '@/api/markets'
import type { Market } from '@/types/market'

const route = useRoute()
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
    ElMessage.success('结算成功')
    settleVisible.value = false
    loadMarket()
  } finally {
    settling.value = false
  }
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
.settle-tip { margin-bottom: 20px; color: #606266; }
.team-choices { display: flex; justify-content: center; margin-bottom: 20px; }
.settle-confirm-tip { text-align: center; margin-top: 10px; font-weight: bold; }
.highlight { color: #f56c6c; font-size: 1.2em; }
</style>
