<template>
  <div class="maintenance-view">
    <div class="page-header"><h2>{{ $t('maintenance.title') }}</h2></div>

    <el-row :gutter="20">
      <el-col :span="12">
        <el-card>
          <template #header>{{ $t('maintenance.dedupe.title') }}</template>
          <el-form :inline="true">
            <el-form-item :label="$t('maintenance.dedupe.market_id')">
              <el-input v-model="dedupeId" :placeholder="$t('maintenance.dedupe.placeholder')" />
            </el-form-item>
            <el-form-item>
              <el-button type="warning" @click="handleDedupe">{{ $t('maintenance.dedupe.btn') }}</el-button>
            </el-form-item>
          </el-form>
          <div v-if="dedupeResult" class="result">
            <p>{{ $t('maintenance.dedupe.kept') }}: {{ dedupeResult.kept }}</p>
            <p>{{ $t('maintenance.dedupe.deleted') }}: {{ dedupeResult.deleted?.join(', ') || $t('maintenance.dedupe.none') }}</p>
          </div>
        </el-card>
      </el-col>

      <el-col :span="12">
        <el-card>
          <template #header>{{ $t('maintenance.inspect.title') }}</template>
          <el-form :inline="true">
            <el-form-item :label="$t('maintenance.dedupe.market_id')">
              <el-input v-model="inspectId" :placeholder="$t('maintenance.dedupe.placeholder')" />
            </el-form-item>
            <el-form-item>
              <el-button type="primary" @click="handleInspect">{{ $t('maintenance.inspect.btn') }}</el-button>
            </el-form-item>
          </el-form>
          <div v-if="inspectResult" class="result">
            <pre>{{ JSON.stringify(inspectResult, null, 2) }}</pre>
          </div>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage } from 'element-plus'
import { dedupeMarkets, inspectMarkets } from '@/api/maintenance'

const dedupeId = ref('')
const inspectId = ref('')
const dedupeResult = ref<{ kept: number | null; deleted: number[] } | null>(null)
const inspectResult = ref<unknown>(null)
const { t } = useI18n()

const handleDedupe = async () => {
  const res = await dedupeMarkets(Number(dedupeId.value))
  dedupeResult.value = res.data || null
  ElMessage.success(t('maintenance.dedupe.success'))
}

const handleInspect = async () => {
  const res = await inspectMarkets(Number(inspectId.value))
  inspectResult.value = res.data?.items || []
}
</script>

<style scoped>
.page-header { margin-bottom: 20px; }
.page-header h2 { margin: 0; }
.result { margin-top: 16px; padding: 12px; background: #f5f7fa; border-radius: 4px; }
pre { margin: 0; overflow: auto; }
</style>
