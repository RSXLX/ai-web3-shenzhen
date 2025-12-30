<template>
  <div class="maintenance-view">
    <div class="page-header"><h2>系统维护</h2></div>

    <el-row :gutter="20">
      <el-col :span="12">
        <el-card>
          <template #header>市场去重</template>
          <el-form :inline="true">
            <el-form-item label="市场ID">
              <el-input v-model="dedupeId" placeholder="输入市场ID" />
            </el-form-item>
            <el-form-item>
              <el-button type="warning" @click="handleDedupe">执行去重</el-button>
            </el-form-item>
          </el-form>
          <div v-if="dedupeResult" class="result">
            <p>保留ID: {{ dedupeResult.kept }}</p>
            <p>删除ID: {{ dedupeResult.deleted?.join(', ') || '无' }}</p>
          </div>
        </el-card>
      </el-col>

      <el-col :span="12">
        <el-card>
          <template #header>市场检查</template>
          <el-form :inline="true">
            <el-form-item label="市场ID">
              <el-input v-model="inspectId" placeholder="输入市场ID" />
            </el-form-item>
            <el-form-item>
              <el-button type="primary" @click="handleInspect">检查</el-button>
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
import { ElMessage } from 'element-plus'
import { dedupeMarkets, inspectMarkets } from '@/api/maintenance'

const dedupeId = ref('')
const inspectId = ref('')
const dedupeResult = ref<{ kept: number | null; deleted: number[] } | null>(null)
const inspectResult = ref<unknown>(null)

const handleDedupe = async () => {
  const res = await dedupeMarkets(Number(dedupeId.value))
  dedupeResult.value = res.data || null
  ElMessage.success('去重完成')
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
