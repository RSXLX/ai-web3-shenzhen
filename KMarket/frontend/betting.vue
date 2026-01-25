<template>
  <!-- KMarket 前端 - 投注面板核心组件 (精简版) -->
  <!-- 完整代码见 apps/web/src/views/sport/SportDetailView.vue -->
  
  <div class="betting-panel" :class="{ 'is-betting': isBetting }">
    
    <!-- 赔率选择 -->
    <div class="odds-display">
      <div 
        class="odd-item" 
        :class="{ 
          selected: selectedOption === 1,
          'odds-up': oddsChange.home > 0,
          'odds-down': oddsChange.home < 0 
        }"
        @click="!isBetting && (selectedOption = 1)"
      >
        <span class="odd-label">{{ matchData.homeTeam.name }}</span>
        <span class="odd-value">{{ matchData.odds.home.toFixed(2) }}</span>
        <span v-if="oddsChange.home !== 0" class="odds-indicator">
          {{ oddsChange.home > 0 ? '▲' : '▼' }}
        </span>
      </div>
      
      <div 
        class="odd-item" 
        :class="{ selected: selectedOption === 2 }"
        @click="!isBetting && (selectedOption = 2)"
      >
        <span class="odd-label">{{ matchData.awayTeam.name }}</span>
        <span class="odd-value">{{ matchData.odds.away.toFixed(2) }}</span>
      </div>
    </div>
    
    <!-- 金额输入 -->
    <div class="bet-amount-section">
      <label>{{ t('common.betAmount') }}</label>
      <input 
        v-model="betAmount" 
        type="number" 
        :placeholder="t('common.enterAmount')"
        :disabled="isBetting"
        :class="{ 'input-error': betAmount * leverage > kmarkBalance }"
      />
      
      <!-- 快捷选择 -->
      <div class="amount-shortcuts">
        <button @click="betAmount = 10">$10</button>
        <button @click="betAmount = 50">$50</button>
        <button @click="betAmount = 100">$100</button>
        <button @click="betAmount = Math.floor(kmarkBalance / leverage)">Max</button>
      </div>
    </div>
    
    <!-- 杠杆调节 -->
    <div class="leverage-section">
      <label>{{ t('common.leverage') }}: {{ leverage }}x</label>
      <input v-model="leverage" type="range" min="1" max="10" step="0.5" />
      <div class="actual-invest">
        实际投入: <strong>{{ (betAmount * leverage).toFixed(2) }} KMARK</strong>
      </div>
    </div>
    
    <!-- 止盈止损 -->
    <TpSlPanel 
      :currentOdds="selectedTeam === 'home' ? matchData.odds.home : matchData.odds.away"
      :betAmount="betAmount"
      :leverage="leverage"
      @update:tpsl="handleTpSlUpdate"
    />
    
    <!-- 确认下注 -->
    <button 
      class="btn-confirm" 
      @click="confirmBet"
      :disabled="isBetting || betAmount <= 0 || betAmount * leverage > kmarkBalance"
    >
      <span v-if="isBetting" class="btn-loading">
        <span class="spinner"></span>
        {{ bettingStatus }}
      </span>
      <span v-else>{{ t('common.confirmBet') }}</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useUserStore } from '@/stores/user'
import { placeBet, getKmarkBalance } from '@/api/orders'

// ============ 响应式状态 ============

const selectedOption = ref<1 | 2>(1)
const betAmount = ref(0)
const leverage = ref(1)
const isBetting = ref(false)
const bettingStatus = ref('')
const kmarkBalance = ref(0)
const oddsChange = ref({ home: 0, away: 0 })

// ============ 核心方法：确认下注 ============

async function confirmBet() {
  if (isBetting.value || betAmount.value <= 0) return
  
  const userStore = useUserStore()
  if (!userStore.isLoggedIn) {
    userStore.showConnectModal()
    return
  }
  
  isBetting.value = true
  bettingStatus.value = '正在签名...'
  
  try {
    // 1. 获取签名消息
    const signMessage = await getSignMessageTemplate({
      market_id: matchData.value.id,
      amount: betAmount.value * leverage.value,
      option: selectedOption.value,
      wallet_address: userStore.walletAddress
    })
    
    // 2. 钱包签名
    bettingStatus.value = '等待钱包确认...'
    const signature = await userStore.signMessage(signMessage.message)
    
    // 3. 提交订单
    bettingStatus.value = '提交订单...'
    const result = await placeBet({
      wallet_address: userStore.walletAddress,
      market_id: matchData.value.id,
      amount: betAmount.value * leverage.value,
      odds: selectedOption.value === 1 
        ? matchData.value.odds.home 
        : matchData.value.odds.away,
      option: selectedOption.value,
      leverage: leverage.value,
      signature,
      take_profit_odds: tpslSettings.value.takeProfit,
      stop_loss_odds: tpslSettings.value.stopLoss
    })
    
    bettingStatus.value = '成功!'
    showSuccessToast(`订单已提交: #${result.order_id}`)
    
    // 刷新余额和订单列表
    await fetchKmarkBalance()
    await fetchUserOrders()
    
    // 重置表单
    betAmount.value = 0
    
  } catch (error: any) {
    showErrorToast(error.message || '下注失败')
  } finally {
    isBetting.value = false
    bettingStatus.value = ''
  }
}

// ============ SSE 实时赔率订阅 ============

let eventSource: EventSource | null = null

function subscribeOddsStream() {
  eventSource = new EventSource(
    `${API_BASE}/api/v1/sports/live/stream?fixture_id=${matchData.value.id}`
  )
  
  eventSource.addEventListener('odds_update', (e) => {
    const data = JSON.parse(e.data)
    
    // 计算赔率变化方向
    oddsChange.value.home = data.home_odds - matchData.value.odds.home
    oddsChange.value.away = data.away_odds - matchData.value.odds.away
    
    // 更新当前赔率
    matchData.value.odds.home = data.home_odds
    matchData.value.odds.away = data.away_odds
    
    // 2秒后清除变化指示
    setTimeout(() => {
      oddsChange.value = { home: 0, away: 0 }
    }, 2000)
  })
}

onMounted(() => {
  subscribeOddsStream()
  fetchKmarkBalance()
})

onUnmounted(() => {
  eventSource?.close()
})
</script>
