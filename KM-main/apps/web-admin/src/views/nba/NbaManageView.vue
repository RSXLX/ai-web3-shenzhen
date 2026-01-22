<template>
  <div class="nba-manage">
    <div class="page-header"><h2>{{ $t('nba.title') }}</h2></div>

    <el-row :gutter="20">
      <el-col :span="8">
        <el-card>
          <template #header>{{ $t('nba.import.teams') }}</template>
          <el-button type="primary" @click="handleImportTeams">{{ $t('nba.import.teams_btn') }}</el-button>
        </el-card>
      </el-col>
      <el-col :span="8">
        <el-card>
          <template #header>{{ $t('nba.import.players') }}</template>
          <el-button type="primary" @click="handleImportPlayers">{{ $t('nba.import.players_btn') }}</el-button>
        </el-card>
      </el-col>
      <el-col :span="8">
        <el-card>
          <template #header>{{ $t('nba.import.stats') }}</template>
          <el-button type="primary" @click="handleImportStats">{{ $t('nba.import.stats_btn') }}</el-button>
        </el-card>
      </el-col>
    </el-row>

    <el-card class="simulate-card">
      <template #header>{{ $t('nba.simulate.title') }}</template>
      <el-form :inline="true" :model="simForm">
        <el-form-item :label="$t('nba.simulate.home')"><el-input v-model="simForm.home_team" /></el-form-item>
        <el-form-item :label="$t('nba.simulate.away')"><el-input v-model="simForm.away_team" /></el-form-item>
        <el-form-item :label="$t('nba.simulate.count')"><el-input-number v-model="simForm.count" :min="1" :max="10" /></el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleSimulate">{{ $t('nba.simulate.btn') }}</el-button>
        </el-form-item>
      </el-form>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { reactive } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage } from 'element-plus'
import { importTeams, importPlayers, importStats, simulateMarket } from '@/api/nba'

const simForm = reactive({ home_team: '', away_team: '', count: 1 })
const { t } = useI18n()

const handleImportTeams = async () => { await importTeams([]); ElMessage.success(t('nba.import.success')) }
const handleImportPlayers = async () => { await importPlayers([]); ElMessage.success(t('nba.import.success')) }
const handleImportStats = async () => { await importStats(); ElMessage.success(t('nba.import.success')) }
const handleSimulate = async () => { await simulateMarket(simForm); ElMessage.success(t('nba.simulate.success')) }
</script>

<style scoped>
.page-header { margin-bottom: 20px; }
.page-header h2 { margin: 0; }
.simulate-card { margin-top: 20px; }
</style>
