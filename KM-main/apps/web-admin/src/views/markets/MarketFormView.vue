<template>
  <div class="market-form">
    <div class="page-header">
      <el-button icon="ArrowLeft" @click="$router.back()">返回</el-button>
      <h2>{{ isEdit ? '编辑市场' : '创建市场' }}</h2>
    </div>

    <el-card>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
        <el-form-item label="运动类型" prop="sport">
          <el-select v-model="form.sport" placeholder="请选择">
            <el-option label="NBA" value="nba" />
            <el-option label="NFL" value="nfl" />
            <el-option label="Soccer" value="soccer" />
          </el-select>
        </el-form-item>
        <el-form-item label="主队" prop="home_team">
          <el-input v-model="form.home_team" placeholder="主队名称" />
        </el-form-item>
        <el-form-item label="客队" prop="away_team">
          <el-input v-model="form.away_team" placeholder="客队名称" />
        </el-form-item>
        <el-form-item label="比赛时间" prop="game_time">
          <el-date-picker v-model="form.game_time" type="datetime" placeholder="选择时间" />
        </el-form-item>
        <el-form-item label="主队赔率" prop="odds_home_bps">
          <el-input-number v-model="form.odds_home_bps" :min="100" :max="10000" />
          <span class="hint">（基点，200 = 2.00 倍）</span>
        </el-form-item>
        <el-form-item label="客队赔率" prop="odds_away_bps">
          <el-input-number v-model="form.odds_away_bps" :min="100" :max="10000" />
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
  sport: 'nba',
  home_team: '',
  away_team: '',
  game_time: '',
  odds_home_bps: 200,
  odds_away_bps: 200,
})

const rules: FormRules = {
  sport: [{ required: true, message: '请选择运动类型' }],
  home_team: [{ required: true, message: '请输入主队名称' }],
  away_team: [{ required: true, message: '请输入客队名称' }],
  game_time: [{ required: true, message: '请选择比赛时间' }],
}

const loadMarket = async () => {
  if (!isEdit.value) return
  const res = await getMarketDetail(Number(route.params.id))
  if (res.data) {
    Object.assign(form, {
      sport: res.data.sport,
      home_team: res.data.home_team,
      away_team: res.data.away_team,
      game_time: res.data.game_time,
      odds_home_bps: res.data.odds_home_bps,
      odds_away_bps: res.data.odds_away_bps,
    })
  }
}

const handleSubmit = async () => {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return

  loading.value = true
  try {
    const payload = { ...form, game_time: new Date(form.game_time).toISOString() }
    if (isEdit.value) {
      await updateMarket(Number(route.params.id), payload)
      ElMessage.success('保存成功')
    } else {
      await createMarket(payload)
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
