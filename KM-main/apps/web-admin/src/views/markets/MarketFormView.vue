<template>
  <div class="market-form">
    <div class="page-header">
      <el-button icon="ArrowLeft" @click="$router.back()">{{ $t('layout.back') }}</el-button>
      <h2>{{ isEdit ? $t('markets.edit') : $t('markets.create') }}</h2>
    </div>

    <el-card>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
        <el-form-item :label="$t('markets.form.league')" prop="league">
          <el-select v-model="form.league" :placeholder="$t('markets.form.select_league')">
            <el-option label="NBA" value="NBA" />
            <el-option label="NFL" value="NFL" />
            <el-option label="Soccer" value="Soccer" />
          </el-select>
        </el-form-item>
        <el-form-item :label="$t('markets.form.home_team')" prop="home_name">
          <el-input v-model="form.home_name" :placeholder="$t('markets.form.input_home')" />
        </el-form-item>
        <el-form-item :label="$t('markets.form.away_team')" prop="away_name">
          <el-input v-model="form.away_name" :placeholder="$t('markets.form.input_away')" />
        </el-form-item>
        <el-form-item :label="$t('markets.form.game_time')" prop="game_time">
          <el-date-picker v-model="form.game_time" type="datetime" :placeholder="$t('markets.form.select_time')" />
        </el-form-item>
        <el-form-item :label="$t('markets.form.odds_home')" prop="odds_home_decimal">
          <el-input-number v-model="form.odds_home_decimal" :min="1.01" :max="100.00" :precision="2" :step="0.01" />
          <span class="hint">{{ $t('markets.form.odds_hint') }}</span>
        </el-form-item>
        <el-form-item :label="$t('markets.form.odds_away')" prop="odds_away_decimal">
          <el-input-number v-model="form.odds_away_decimal" :min="1.01" :max="100.00" :precision="2" :step="0.01" />
          <span class="hint">{{ $t('markets.form.odds_hint') }}</span>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" @click="handleSubmit">
            {{ isEdit ? $t('markets.form.save') : $t('markets.form.create') }}
          </el-button>
        </el-form-item>
      </el-form>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { ElMessage } from 'element-plus'
import type { FormInstance, FormRules } from 'element-plus'
import { createMarket, updateMarket, getMarketDetail } from '@/api/markets'

const route = useRoute()
const router = useRouter()
const { t } = useI18n()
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

const rules = computed<FormRules>(() => ({
  league: [{ required: true, message: t('markets.form.select_league') }],
  home_name: [{ required: true, message: t('markets.form.input_home') }],
  away_name: [{ required: true, message: t('markets.form.input_away') }],
  game_time: [{ required: true, message: t('markets.form.select_time') }],
}))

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
      ElMessage.success(t('markets.messages.save_success'))
    } else {
      await createMarket({
        ...commonPayload,
        market_id: Date.now(),
      })
      ElMessage.success(t('users.messages.action_success', { action: t('markets.create') }))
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
