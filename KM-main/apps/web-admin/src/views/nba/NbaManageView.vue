<template>
  <div class="nba-manage">
    <div class="page-header"><h2>NBA 数据管理</h2></div>

    <el-row :gutter="20">
      <el-col :span="8">
        <el-card>
          <template #header>导入球队</template>
          <el-button type="primary" @click="handleImportTeams">导入球队数据</el-button>
        </el-card>
      </el-col>
      <el-col :span="8">
        <el-card>
          <template #header>导入球员</template>
          <el-button type="primary" @click="handleImportPlayers">导入球员数据</el-button>
        </el-card>
      </el-col>
      <el-col :span="8">
        <el-card>
          <template #header>导入统计</template>
          <el-button type="primary" @click="handleImportStats">导入统计数据</el-button>
        </el-card>
      </el-col>
    </el-row>

    <el-card class="simulate-card">
      <template #header>模拟市场数据</template>
      <el-form :inline="true" :model="simForm">
        <el-form-item label="主队"><el-input v-model="simForm.home_team" /></el-form-item>
        <el-form-item label="客队"><el-input v-model="simForm.away_team" /></el-form-item>
        <el-form-item label="数量"><el-input-number v-model="simForm.count" :min="1" :max="10" /></el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleSimulate">生成</el-button>
        </el-form-item>
      </el-form>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { reactive } from 'vue'
import { ElMessage } from 'element-plus'
import { importTeams, importPlayers, importStats, simulateMarket } from '@/api/nba'

const simForm = reactive({ home_team: '', away_team: '', count: 1 })

const handleImportTeams = async () => { await importTeams([]); ElMessage.success('导入完成') }
const handleImportPlayers = async () => { await importPlayers([]); ElMessage.success('导入完成') }
const handleImportStats = async () => { await importStats(); ElMessage.success('导入完成') }
const handleSimulate = async () => { await simulateMarket(simForm); ElMessage.success('模拟完成') }
</script>

<style scoped>
.page-header { margin-bottom: 20px; }
.page-header h2 { margin: 0; }
.simulate-card { margin-top: 20px; }
</style>
