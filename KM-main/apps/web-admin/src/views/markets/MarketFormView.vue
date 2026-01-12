<template>
  <div class="market-form">
    <div class="page-header">
      <el-button icon="ArrowLeft" @click="$router.back()">返回</el-button>
      <h2>{{ isEdit ? '编辑市场' : '创建市场' }}</h2>
    </div>

    <el-card>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
        <el-form-item label="联赛" prop="league">
          <el-select v-model="form.league" placeholder="请选择">
            <el-option label="NBA" value="NBA" />
            <el-option label="NFL" value="NFL" />
            <el-option label="Soccer" value="Soccer" />
          </el-select>
        </el-form-item>
        <el-form-item label="主队" prop="home_name">
          <el-input v-model="form.home_name" placeholder="主队名称" />
        </el-form-item>
        <el-form-item label="客队" prop="away_name">
          <el-input v-model="form.away_name" placeholder="客队名称" />
        </el-form-item>
        <el-form-item label="比赛时间" prop="game_time">
          <el-date-picker v-model="form.game_time" type="datetime" placeholder="选择时间" />
        </el-form-item>
        <el-form-item label="主队赔率" prop="odds_home_decimal">
          <el-input-number v-model="form.odds_home_decimal" :min="1.01" :max="100.00" :precision="2" :step="0.01" />
          <span class="hint">（例如：1.90）</span>
        </el-form-item>
        <el-form-item label="客队赔率" prop="odds_away_decimal">
          <el-input-number v-model="form.odds_away_decimal" :min="1.01" :max="100.00" :precision="2" :step="0.01" />
          <span class="hint">（例如：1.90）</span>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" @click="handleSubmit">
            {{ isEdit ? '保存' : '创建' }}
          </el-button>
        </el-form-item>
      </el-form>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import type { FormInstance, FormRules } from 'element-plus'
import { createMarket, updateMarket, getMarketDetail } from '@/api/markets'

const route = useRoute()
const router = useRouter()
const isEdit = computed(() => !!route.params.id)
const loading = ref(false)
const formRef = ref<FormInstance>()

const form = reactive({
  league: 'NBA',
  home_name: '',
  away_name: '',
  game_time: '',
  odds_home_decimal: 1.90,
  odds_away_decimal: 1.90,
})

const rules: FormRules = {
  league: [{ required: true, message: '请选择联赛' }],
  home_name: [{ required: true, message: '请输入主队名称' }],
  away_name: [{ required: true, message: '请输入客队名称' }],
  game_time: [{ required: true, message: '请选择比赛时间' }],
}

const loadMarket = async () => {
  if (!isEdit.value) return
  const res = await getMarketDetail(Number(route.params.id))
  if (res.data) {
    Object.assign(form, {
      league: res.data.league || 'NBA',
      home_name: res.data.home_name || res.data.option_a,
      away_name: res.data.away_name || res.data.option_b,
      game_time: res.data.start_time,
      odds_home_decimal: res.data.odds_home_bps ? res.data.odds_home_bps / 10000 : 1.90,
      odds_away_decimal: res.data.odds_away_bps ? res.data.odds_away_bps / 10000 : 1.90,
    })
  }
}

const handleSubmit = async () => {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return

  loading.value = true
  try {
    const commonPayload = {
      league: form.league,
      home_name: form.home_name,
      away_name: form.away_name,
      option_a: form.home_name,
      option_b: form.away_name,
      title: `${form.home_name} vs ${form.away_name}`,
      start_time: new Date(form.game_time).toISOString(),
      end_time: new Date(new Date(form.game_time).getTime() + 3 * 60 * 60 * 1000).toISOString(),
      odds_home_bps: Math.round(form.odds_home_decimal * 10000),
      odds_away_bps: Math.round(form.odds_away_decimal * 10000),
      status: 'pending',
    }

    if (isEdit.value) {
      await updateMarket(Number(route.params.id), commonPayload)
      ElMessage.success('保存成功')
    } else {
      await createMarket({
        ...commonPayload,
        market_id: Date.now(),
      })
      ElMessage.success('创建成功')
    }
    router.push('/markets')
  } finally {
    loading.value = false
  }
}

onMounted(loadMarket)
</script>

<style scoped>
.page-header { display: flex; align-items: center; gap: 16px; margin-bottom: 20px; }
.page-header h2 { margin: 0; }
.hint { margin-left: 8px; color: #909399; font-size: 12px; }
</style>
