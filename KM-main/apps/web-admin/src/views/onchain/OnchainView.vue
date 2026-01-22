<template>
  <div class="onchain-view">
    <div class="page-header"><h2>{{ $t('onchain.title') }}</h2></div>

    <el-row :gutter="20">
      <el-col :span="12">
        <el-card>
          <template #header>{{ $t('onchain.create.title') }}</template>
          <el-form :model="createForm" label-width="100px">
            <el-form-item label="Title"><el-input v-model="createForm.title" /></el-form-item>
            <el-form-item label="Desc"><el-input v-model="createForm.description" /></el-form-item>
            <el-form-item label="Op A"><el-input v-model="createForm.option_a" /></el-form-item>
            <el-form-item label="Op B"><el-input v-model="createForm.option_b" /></el-form-item>
            <el-form-item label="Start"><el-date-picker v-model="createForm.start_time" type="datetime" /></el-form-item>
            <el-form-item label="End"><el-date-picker v-model="createForm.end_time" type="datetime" /></el-form-item>
            <el-form-item>
              <el-button type="primary" :loading="createLoading" @click="handleCreate">{{ $t('onchain.create.btn') }}</el-button>
            </el-form-item>
          </el-form>
        </el-card>
      </el-col>

      <el-col :span="12">
        <el-card>
          <template #header>{{ $t('onchain.nba.title') }}</template>
          <el-form :model="nbaForm" label-width="100px">
            <el-form-item :label="$t('onchain.nba.fixture_id')"><el-input v-model="nbaForm.fixture_id" /></el-form-item>
            <el-form-item :label="$t('onchain.nba.home')"><el-input v-model="nbaForm.home_team" /></el-form-item>
            <el-form-item :label="$t('onchain.nba.away')"><el-input v-model="nbaForm.away_team" /></el-form-item>
            <el-form-item :label="$t('onchain.nba.time')"><el-date-picker v-model="nbaForm.game_time" type="datetime" /></el-form-item>
            <el-form-item :label="$t('onchain.nba.odds_home')"><el-input-number v-model="nbaForm.odds_home_bps" :min="100" /></el-form-item>
            <el-form-item :label="$t('onchain.nba.odds_away')"><el-input-number v-model="nbaForm.odds_away_bps" :min="100" /></el-form-item>
            <el-form-item>
              <el-button type="primary" :loading="nbaLoading" @click="handleNbaCreate">{{ $t('onchain.nba.btn') }}</el-button>
            </el-form-item>
          </el-form>
        </el-card>
      </el-col>
    </el-row>

    <el-card class="result-card" v-if="result">
      <template #header>{{ $t('onchain.result.title') }}</template>
      <pre>{{ JSON.stringify(result, null, 2) }}</pre>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage } from 'element-plus'
import { createMarketOnchain, createNbaMarketAndBind } from '@/api/onchain'

const createLoading = ref(false)
const nbaLoading = ref(false)
const result = ref<unknown>(null)
const { t } = useI18n()

const createForm = reactive({
  title: '',
  description: '',
  option_a: 'Yes',
  option_b: 'No',
  start_time: '',
  end_time: ''
})
const nbaForm = reactive({ fixture_id: '', home_team: '', away_team: '', game_time: '', odds_home_bps: 200, odds_away_bps: 200 })

const handleCreate = async () => {
  createLoading.value = true
  try {
    const res = await createMarketOnchain({
      title: createForm.title,
      description: createForm.description,
      option_a: createForm.option_a,
      option_b: createForm.option_b,
      start_time: Math.floor(new Date(createForm.start_time).getTime() / 1000),
      end_time: Math.floor(new Date(createForm.end_time).getTime() / 1000)
    })
    result.value = res.data
    ElMessage.success(t('onchain.create.success'))
  } finally { createLoading.value = false }
}

const handleNbaCreate = async () => {
  nbaLoading.value = true
  try {
    const res = await createNbaMarketAndBind({ ...nbaForm, game_time: new Date(nbaForm.game_time).toISOString() })
    result.value = res.data
    ElMessage.success(t('onchain.nba.success'))
  } finally { nbaLoading.value = false }
}
</script>

<style scoped>
.page-header { margin-bottom: 20px; }
.page-header h2 { margin: 0; }
.result-card { margin-top: 20px; }
pre { background: #f5f7fa; padding: 16px; border-radius: 4px; overflow: auto; }
</style>
