<template>
  <div class="onchain-view">
    <div class="page-header"><h2>链上操作</h2></div>

    <el-row :gutter="20">
      <el-col :span="12">
        <el-card>
          <template #header>创建链上市场</template>
          <el-form :model="createForm" label-width="100px">
            <el-form-item label="市场ID"><el-input v-model="createForm.market_id" /></el-form-item>
            <el-form-item label="下注金额"><el-input v-model="createForm.bet_amount" /></el-form-item>
            <el-form-item>
              <el-button type="primary" :loading="createLoading" @click="handleCreate">创建</el-button>
            </el-form-item>
          </el-form>
        </el-card>
      </el-col>

      <el-col :span="12">
        <el-card>
          <template #header>NBA 市场一键创建</template>
          <el-form :model="nbaForm" label-width="100px">
            <el-form-item label="Fixture ID"><el-input v-model="nbaForm.fixture_id" /></el-form-item>
            <el-form-item label="主队"><el-input v-model="nbaForm.home_team" /></el-form-item>
            <el-form-item label="客队"><el-input v-model="nbaForm.away_team" /></el-form-item>
            <el-form-item label="比赛时间"><el-date-picker v-model="nbaForm.game_time" type="datetime" /></el-form-item>
            <el-form-item label="主队赔率"><el-input-number v-model="nbaForm.odds_home_bps" :min="100" /></el-form-item>
            <el-form-item label="客队赔率"><el-input-number v-model="nbaForm.odds_away_bps" :min="100" /></el-form-item>
            <el-form-item>
              <el-button type="primary" :loading="nbaLoading" @click="handleNbaCreate">创建并绑定</el-button>
            </el-form-item>
          </el-form>
        </el-card>
      </el-col>
    </el-row>

    <el-card class="result-card" v-if="result">
      <template #header>操作结果</template>
      <pre>{{ JSON.stringify(result, null, 2) }}</pre>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive } from 'vue'
import { ElMessage } from 'element-plus'
import { createMarketOnchain, createNbaMarketAndBind } from '@/api/onchain'

const createLoading = ref(false)
const nbaLoading = ref(false)
const result = ref<unknown>(null)

const createForm = reactive({ market_id: '', bet_amount: '' })
const nbaForm = reactive({ fixture_id: '', home_team: '', away_team: '', game_time: '', odds_home_bps: 200, odds_away_bps: 200 })

const handleCreate = async () => {
  createLoading.value = true
  try {
    const res = await createMarketOnchain(Number(createForm.market_id), { bet_amount: createForm.bet_amount })
    result.value = res.data
    ElMessage.success('创建成功')
  } finally { createLoading.value = false }
}

const handleNbaCreate = async () => {
  nbaLoading.value = true
  try {
    const res = await createNbaMarketAndBind({ ...nbaForm, game_time: new Date(nbaForm.game_time).toISOString() })
    result.value = res.data
    ElMessage.success('创建并绑定成功')
  } finally { nbaLoading.value = false }
}
</script>

<style scoped>
.page-header { margin-bottom: 20px; }
.page-header h2 { margin: 0; }
.result-card { margin-top: 20px; }
pre { background: #f5f7fa; padding: 16px; border-radius: 4px; overflow: auto; }
</style>
