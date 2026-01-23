<template>
  <div class="betting-panel" :class="{ 'is-betting': isBetting }">
    <h3 class="panel-title">{{ t('common.bettingPanel') }}</h3>

    <!-- 余额显示 -->
    <div class="balance-display" v-if="isLoggedIn">
      <span class="balance-label">💰 {{ t('common.balance') || '余额' }}:</span>
      <span class="balance-value">{{ kmarkBalance.toFixed(2) }} KMARK</span>
      <button class="refresh-btn" @click="$emit('refresh-balance')" :disabled="isLoadingBalance">
        {{ isLoadingBalance ? '...' : '↻' }}
      </button>
    </div>

    <!-- 连接状态指示器 -->
    <div class="connection-status" :class="connectionStatus">
      <span class="status-dot"></span>
      <span class="status-text">{{ connectionStatusText }}</span>
    </div>

    <!-- 赔率选择 -->
    <div class="odds-display">
      <div 
        class="odd-item" 
        :class="{ 
          'selected': selectedOption === 1,
          'odds-up': oddsChange.home > 0,
          'odds-down': oddsChange.home < 0
        }"
        @click="!isBetting && (internalSelectedOption = 1)"
      >
        <span class="odd-label">{{ homeTeamName }}</span>
        <span class="odd-value">{{ homeOdds.toFixed(2) }}</span>
        <span v-if="oddsChange.home !== 0" class="odds-indicator">
          {{ oddsChange.home > 0 ? '▲' : '▼' }}
        </span>
      </div>
      <div class="odd-item disabled">
        <span class="odd-label">{{ t('common.draw') }}</span>
        <span class="odd-value">--</span>
      </div>
      <div 
        class="odd-item" 
        :class="{ 
          'selected': selectedOption === 2,
          'odds-up': oddsChange.away > 0,
          'odds-down': oddsChange.away < 0
        }"
        @click="!isBetting && (internalSelectedOption = 2)"
      >
        <span class="odd-label">{{ awayTeamName }}</span>
        <span class="odd-value">{{ awayOdds.toFixed(2) }}</span>
        <span v-if="oddsChange.away !== 0" class="odds-indicator">
          {{ oddsChange.away > 0 ? '▲' : '▼' }}
        </span>
      </div>
    </div>

    <!-- 订单类型切换 -->
    <div class="order-type-section">
      <div class="order-type-tabs">
        <button 
          class="type-tab" 
          :class="{ active: orderType === 'market' }"
          @click="orderType = 'market'"
          :disabled="isBetting"
        >{{ t('common.marketOrder') || '市价单' }}</button>
        <button 
          class="type-tab" 
          :class="{ active: orderType === 'limit' }"
          @click="orderType = 'limit'"
          :disabled="isBetting"
        >{{ t('common.limitOrder') || '限价单' }}</button>
      </div>
    </div>

    <!-- 限价单目标赔率 -->
    <div v-if="orderType === 'limit'" class="limit-odds-section">
      <label class="input-label">{{ t('common.targetOdds') || '目标赔率' }}</label>
      <input 
        v-model.number="limitOdds" 
        type="number" 
        step="0.01"
        min="1.01"
        class="bet-input"
        :placeholder="t('common.enterTargetOdds') || '输入目标赔率'"
        :disabled="isBetting"
      />
      <div class="limit-hint">{{ t('common.limitHint') || '当赔率达到' }} {{ limitOdds.toFixed(2) }} {{ t('common.autoPlaceBet') || '时自动下注' }}</div>
    </div>

    <!-- 下注金额 -->
    <div class="bet-amount-section">
      <label class="input-label">{{ t('common.betAmount') }}</label>
      <input 
        v-model="betAmount" 
        type="number" 
        class="bet-input" 
        :placeholder="t('common.enterAmount')"
        :disabled="isBetting"
        :class="{ 'input-error': actualInvestment > kmarkBalance }"
      />
      <div v-if="actualInvestment > kmarkBalance" class="amount-warning">
        ⚠️ {{ t('common.exceedsBalance') || '超过可用余额' }} ({{ t('common.actualInvestment') || '实际投入' }}: {{ actualInvestment.toFixed(2) }} KMARK)
      </div>
    </div>

    <!-- 杠杆选择 -->
    <div class="leverage-section">
      <label class="input-label">{{ t('common.leverage') }}: {{ leverage }}x</label>
      <input v-model="leverage" type="range" min="1" max="10" step="0.5" class="leverage-slider" :disabled="isBetting" />
      <div v-if="leverage >= 5" class="leverage-warning">
        ⚠️ {{ t('common.highLeverageWarning') || '高杠杆交易风险较大，请谨慎操作' }}
      </div>
      <div class="leverage-marks">
        <span>1x</span>
        <span>5x</span>
        <span>10x</span>
      </div>
      <div class="actual-invest">
        {{ t('common.actualInvestment') || '实际投入' }}: <strong>{{ actualInvestment.toFixed(2) }} KMARK</strong>
      </div>
    </div>

    <!-- 潜在收益 -->
    <div class="potential-profit">
      <span>{{ t('common.potentialProfit') }}:</span>
      <span class="profit-amount">${{ potentialProfit }}</span>
    </div>

    <!-- 下注进度指示器 -->
    <div v-if="isBetting" class="betting-progress">
      <div class="progress-step" :class="{ active: bettingStep >= 1, done: bettingStep > 1 }">
        <span class="step-icon">1</span>
        <span class="step-text">{{ t('common.getSignature') || '获取签名' }}</span>
      </div>
      <div class="progress-step" :class="{ active: bettingStep >= 2, done: bettingStep > 2 }">
        <span class="step-icon">2</span>
        <span class="step-text">{{ t('common.walletSign') || '钱包签名' }}</span>
      </div>
      <div class="progress-step" :class="{ active: bettingStep >= 3, done: bettingStep > 3 }">
        <span class="step-icon">3</span>
        <span class="step-text">{{ t('common.submitOrder') || '提交订单' }}</span>
      </div>
    </div>

    <!-- 确认按钮 -->
    <div class="action-buttons">
      <button 
        class="btn-confirm" 
        @click="handleConfirmBet"
        :disabled="isBetting || betAmount <= 0 || actualInvestment > kmarkBalance"
      >
        <span v-if="isBetting" class="btn-loading">
          <span class="spinner"></span>
          {{ bettingStatus }}
        </span>
        <span v-else>{{ orderType === 'limit' ? (t('common.submitLimitOrder') || '提交限价单') : t('common.confirmBet') }}</span>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import { useI18n } from 'vue-i18n';

const { t } = useI18n();

// Props
const props = defineProps<{
  homeTeamName: string;
  awayTeamName: string;
  homeOdds: number;
  awayOdds: number;
  kmarkBalance: number;
  isLoggedIn: boolean;
  isLoadingBalance: boolean;
  connectionStatus: 'connecting' | 'connected' | 'disconnected' | 'reconnecting';
  oddsChange: { home: number; away: number };
  selectedOption: 1 | 2;
  isBetting: boolean;
  bettingStatus: string;
  bettingStep: number;
}>();

// Events
const emit = defineEmits<{
  (e: 'update:selectedOption', value: 1 | 2): void;
  (e: 'confirm-bet', data: {
    option: 1 | 2;
    amount: number;
    leverage: number;
    orderType: 'market' | 'limit';
    limitOdds?: number;
  }): void;
  (e: 'refresh-balance'): void;
}>();

// 内部状态
const betAmount = ref(100);
const leverage = ref(1);
const orderType = ref<'market' | 'limit'>('market');
const limitOdds = ref(2.0);

// 双向绑定 selectedOption
const internalSelectedOption = computed({
  get: () => props.selectedOption,
  set: (val: 1 | 2) => emit('update:selectedOption', val)
});

// 计算属性
const actualInvestment = computed(() => betAmount.value * leverage.value);

const potentialProfit = computed(() => {
  const odds = props.selectedOption === 1 ? props.homeOdds : props.awayOdds;
  const profit = betAmount.value * leverage.value * (odds - 1);
  return profit.toFixed(2);
});

const connectionStatusText = computed(() => {
  const statusMap: Record<string, string> = {
    'connected': t('common.realTimeUpdate') || '实时更新',
    'connecting': t('common.connecting') || '连接中...',
    'reconnecting': t('common.reconnecting') || '重连中...',
    'disconnected': t('common.disconnected') || '已断开'
  };
  return statusMap[props.connectionStatus] || '';
});

// 确认下注
function handleConfirmBet() {
  emit('confirm-bet', {
    option: props.selectedOption,
    amount: betAmount.value,
    leverage: leverage.value,
    orderType: orderType.value,
    limitOdds: orderType.value === 'limit' ? limitOdds.value : undefined
  });
}
</script>

<style scoped>
.betting-panel {
  background: linear-gradient(145deg, var(--bg-card, #141517), var(--bg-app, #0A0B0C));
  border: 1px solid var(--border-main, #2D2E30);
  border-radius: 12px;
  padding: 1.5rem;
}

.betting-panel.is-betting {
  opacity: 0.8;
  pointer-events: none;
}

.betting-panel.is-betting .btn-confirm {
  pointer-events: auto;
}

.panel-title {
  font-size: 1.25rem;
  font-weight: 600;
  color: var(--text-primary, #FFFFFF);
  margin-bottom: 1.5rem;
  padding-bottom: 0.75rem;
  border-bottom: 1px solid var(--border-main, #2D2E30);
}

/* 余额显示 */
.balance-display {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem;
  background: rgba(16, 185, 129, 0.1);
  border: 1px solid rgba(16, 185, 129, 0.3);
  border-radius: 8px;
  margin-bottom: 1rem;
}

.balance-label {
  color: var(--text-secondary, #9AA0A6);
  font-size: 0.9rem;
}

.balance-value {
  color: #10B981;
  font-weight: 700;
  font-size: 1rem;
}

.refresh-btn {
  background: none;
  border: none;
  color: var(--text-secondary, #9AA0A6);
  cursor: pointer;
  font-size: 1rem;
  padding: 0.25rem;
  transition: color 0.2s;
  margin-left: auto;
}

.refresh-btn:hover { color: var(--color-brand, #DD9656); }
.refresh-btn:disabled { opacity: 0.5; cursor: not-allowed; }

/* 连接状态 */
.connection-status {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.25rem 0.75rem;
  border-radius: 9999px;
  font-size: 0.75rem;
  margin-bottom: 0.75rem;
  background: rgba(30, 41, 59, 0.6);
  border: 1px solid var(--border-main, #2D2E30);
}

.connection-status .status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #64748b;
}

.connection-status.connected {
  border-color: #22C55E;
}
.connection-status.connected .status-dot {
  background: #22C55E;
  box-shadow: 0 0 6px #22C55E;
  animation: pulse 2s infinite;
}
.connection-status.connected .status-text {
  color: #22C55E;
}

.connection-status.connecting,
.connection-status.reconnecting {
  border-color: #F59E0B;
}
.connection-status.connecting .status-dot,
.connection-status.reconnecting .status-dot {
  background: #F59E0B;
  animation: pulse 1s infinite;
}
.connection-status.connecting .status-text,
.connection-status.reconnecting .status-text {
  color: #F59E0B;
}

.connection-status.disconnected {
  border-color: #EF4444;
}
.connection-status.disconnected .status-dot {
  background: #EF4444;
}
.connection-status.disconnected .status-text {
  color: #EF4444;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
}

/* 赔率选择 */
.odds-display {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  margin-bottom: 1.5rem;
}

.odd-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.875rem 1rem;
  background-color: var(--bg-app, #0A0B0C);
  border: 1px solid var(--border-main, #2D2E30);
  border-radius: 8px;
  transition: all 0.2s;
  cursor: pointer;
}

.odd-item:hover:not(.disabled) {
  border-color: var(--color-brand, #DD9656);
  background-color: rgba(221, 150, 86, 0.1);
}

.odd-item.selected {
  border-color: var(--color-brand, #DD9656);
  background-color: rgba(221, 150, 86, 0.2);
  box-shadow: 0 0 12px rgba(221, 150, 86, 0.3);
}

.odd-item.disabled {
  opacity: 0.5;
  cursor: not-allowed;
  pointer-events: none;
}

.odd-label {
  color: var(--text-secondary, #9AA0A6);
  font-size: 0.9rem;
}

.odd-value {
  color: var(--color-brand, #DD9656);
  font-size: 1.25rem;
  font-weight: 700;
  transition: color 0.3s;
}

/* 赔率变化动画 */
.odd-item.odds-up .odd-value {
  color: #10B981;
  animation: flash-green 0.5s ease;
}

.odd-item.odds-down .odd-value {
  color: #EF4444;
  animation: flash-red 0.5s ease;
}

.odds-indicator {
  font-size: 0.75rem;
  margin-left: 4px;
}

.odd-item.odds-up .odds-indicator { color: #10B981; }
.odd-item.odds-down .odds-indicator { color: #EF4444; }

@keyframes flash-green {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.6; transform: scale(1.1); }
}

@keyframes flash-red {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.6; transform: scale(1.1); }
}

/* 订单类型切换 */
.order-type-section {
  margin-bottom: 1rem;
}

.order-type-tabs {
  display: flex;
  gap: 0.5rem;
}

.type-tab {
  flex: 1;
  padding: 0.625rem 1rem;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 8px;
  color: var(--text-secondary, #9AA0A6);
  cursor: pointer;
  transition: all 0.2s;
  font-size: 0.9rem;
  font-weight: 500;
}

.type-tab:hover {
  background: rgba(255, 255, 255, 0.1);
}

.type-tab.active {
  background: linear-gradient(135deg, var(--color-brand, #DD9656), #C47F42);
  border-color: var(--color-brand, #DD9656);
  color: #FFFFFF;
}

.type-tab:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* 限价单 */
.limit-odds-section {
  margin-bottom: 1rem;
}

.limit-hint {
  font-size: 0.8rem;
  color: var(--text-tertiary, #5F6368);
  margin-top: 0.5rem;
}

/* 输入框 */
.input-label {
  display: block;
  color: var(--text-secondary, #9AA0A6);
  font-size: 0.9rem;
  margin-bottom: 0.5rem;
}

.bet-input {
  width: 100%;
  padding: 0.75rem 1rem;
  background-color: var(--bg-app, #0A0B0C);
  border: 1px solid var(--border-main, #2D2E30);
  border-radius: 8px;
  color: var(--text-primary, #FFFFFF);
  font-size: 1rem;
  transition: border-color 0.2s;
}

.bet-input:focus {
  outline: none;
  border-color: var(--color-brand, #DD9656);
  box-shadow: 0 0 0 3px rgba(221, 150, 86, 0.1);
}

.bet-input.input-error {
  border-color: #EF4444;
  background-color: rgba(239, 68, 68, 0.05);
}

.bet-amount-section,
.leverage-section {
  margin-bottom: 1.5rem;
}

/* 警告样式 */
.amount-warning,
.leverage-warning {
  margin-top: 0.5rem;
  padding: 0.5rem 0.75rem;
  border-radius: 6px;
  font-size: 0.85rem;
}

.amount-warning {
  background: rgba(245, 158, 11, 0.1);
  border: 1px solid rgba(245, 158, 11, 0.3);
  color: #F59E0B;
}

.leverage-warning {
  background: rgba(239, 68, 68, 0.1);
  border: 1px solid rgba(239, 68, 68, 0.3);
  color: #F87171;
}

/* 杠杆滑块 */
.leverage-slider {
  width: 100%;
  height: 6px;
  background: var(--border-main, #2D2E30);
  border-radius: 3px;
  outline: none;
  appearance: none;
  -webkit-appearance: none;
}

.leverage-slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  width: 20px;
  height: 20px;
  background: var(--color-brand, #DD9656);
  border-radius: 50%;
  cursor: pointer;
  box-shadow: 0 2px 6px rgba(221, 150, 86, 0.4);
}

.leverage-slider::-moz-range-thumb {
  width: 20px;
  height: 20px;
  background: var(--color-brand, #DD9656);
  border-radius: 50%;
  cursor: pointer;
  border: none;
}

.leverage-marks {
  display: flex;
  justify-content: space-between;
  margin-top: 0.5rem;
  color: var(--text-tertiary, #5F6368);
  font-size: 0.8rem;
}

.actual-invest {
  margin-top: 0.75rem;
  padding: 0.5rem 0.75rem;
  background: rgba(221, 150, 86, 0.1);
  border-radius: 6px;
  font-size: 0.9rem;
  color: var(--color-brand, #DD9656);
}

/* 潜在收益 */
.potential-profit {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem;
  background-color: rgba(221, 150, 86, 0.1);
  border: 1px solid var(--color-brand, #DD9656);
  border-radius: 8px;
  margin-bottom: 1.5rem;
  color: var(--text-primary, #FFFFFF);
}

.profit-amount {
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--color-brand, #DD9656);
}

/* 下注进度 */
.betting-progress {
  display: flex;
  justify-content: space-between;
  margin-bottom: 1rem;
  padding: 1rem;
  background: rgba(30, 41, 59, 0.5);
  border-radius: 8px;
}

.progress-step {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  flex: 1;
}

.step-icon {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: var(--border-main, #2D2E30);
  color: var(--text-tertiary, #5F6368);
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 600;
  font-size: 0.875rem;
}

.progress-step.active .step-icon {
  background: var(--color-brand, #DD9656);
  color: #FFFFFF;
  animation: pulse 1s infinite;
}

.progress-step.done .step-icon {
  background: #22C55E;
  color: #FFFFFF;
}

.step-text {
  font-size: 0.75rem;
  color: var(--text-tertiary, #5F6368);
  text-align: center;
}

.progress-step.active .step-text,
.progress-step.done .step-text {
  color: var(--text-primary, #FFFFFF);
}

/* 确认按钮 */
.action-buttons {
  display: flex;
  gap: 1rem;
}

.btn-confirm {
  flex: 1;
  padding: 1rem;
  border: none;
  border-radius: 8px;
  font-size: 1rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
  background: linear-gradient(135deg, var(--color-brand, #DD9656), #C47F42);
  color: #FFFFFF;
  box-shadow: 0 4px 12px rgba(221, 150, 86, 0.3);
}

.btn-confirm:hover:not(:disabled) {
  transform: translateY(-2px);
  box-shadow: 0 6px 16px rgba(221, 150, 86, 0.4);
}

.btn-confirm:disabled {
  opacity: 0.6;
  cursor: not-allowed;
  transform: none;
  box-shadow: none;
}

.btn-loading {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
}

.spinner {
  width: 16px;
  height: 16px;
  border: 2px solid rgba(255, 255, 255, 0.3);
  border-top-color: #FFFFFF;
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}
</style>
