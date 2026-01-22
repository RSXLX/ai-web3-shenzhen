<template>
  <!-- 交易面板 -->
  <div class="trade-panel" :class="{ 'is-betting': isBetting, 'is-finished': isMatchFinished }">
      <!-- 赛后结果面板 -->
      <template v-if="isMatchFinished">
        <div class="match-result-badge">
          <span class="result-icon">🏆</span>
          <span>{{ t('sport.matchEnded') || '比赛已结束' }}</span>
        </div>
        <div class="final-score">
          <span class="team-name">{{ homeTeamName }}</span>
          <span class="score" :class="{ winner: (homeScore ?? 0) > (awayScore ?? 0) }">{{ homeScore ?? 0 }}</span>
          <span class="divider">:</span>
          <span class="score" :class="{ winner: (awayScore ?? 0) > (homeScore ?? 0) }">{{ awayScore ?? 0 }}</span>
          <span class="team-name">{{ awayTeamName }}</span>
        </div>
      </template>

      <!-- 赛前/赛中交易面板 -->
      <template v-else>
        <!-- 头部：市场标题 + LIVE 徽章 -->
        <div class="trade-panel-header">
          <div class="market-info">
            <span class="market-title">{{ homeTeamName }} vs {{ awayTeamName }}</span>
            <span v-if="isLive" class="live-badge">
              <span class="live-dot"></span>
              LIVE
            </span>
          </div>
        </div>

        <!-- 买入/卖出切换 (Pill 形状) -->
        <div class="trade-type-tabs">
          <button 
            class="trade-type-btn"
            :class="{ active: tradeType === 'buy' }"
            @click="tradeType = 'buy'"
            :disabled="isBetting"
          >
            {{ t('sport.buy') || '买入' }}
          </button>
          <button 
            class="trade-type-btn"
            :class="{ active: tradeType === 'sell' }"
            @click="tradeType = 'sell'"
            :disabled="isBetting"
          >
            {{ t('sport.sell') || '卖出' }}
          </button>
        </div>

        <!-- 超大赔率按钮 -->
        <div class="odds-buttons">
          <button 
            class="odds-btn"
            :class="{ 
              selected: selectedOption === 1,
              'odds-up': oddsChange.home > 0,
              'odds-down': oddsChange.home < 0
            }"
            @click="!isBetting && selectOption(1)"
          >
            <span class="odds-team">{{ homeTeamName }}</span>
            <span class="odds-value">{{ homeOdds.toFixed(2) }}</span>
            <span v-if="oddsChange.home !== 0" class="odds-change" :class="oddsChange.home > 0 ? 'up' : 'down'">
              {{ oddsChange.home > 0 ? '▲' : '▼' }}
            </span>
          </button>
          <button 
            class="odds-btn"
            :class="{ 
              selected: selectedOption === 2,
              'odds-up': oddsChange.away > 0,
              'odds-down': oddsChange.away < 0
            }"
            @click="!isBetting && selectOption(2)"
          >
            <span class="odds-team">{{ awayTeamName }}</span>
            <span class="odds-value">{{ awayOdds.toFixed(2) }}</span>
            <span v-if="oddsChange.away !== 0" class="odds-change" :class="oddsChange.away > 0 ? 'up' : 'down'">
              {{ oddsChange.away > 0 ? '▲' : '▼' }}
            </span>
          </button>
        </div>

        <!-- 金额输入区 -->
        <div class="amount-section">
          <label class="amount-label">{{ t('sport.amount') || '金额' }}</label>
          <div class="amount-input-wrapper">
            <span class="currency-symbol">$</span>
            <input 
              v-model.number="betAmount"
              type="number"
              class="amount-input"
              :placeholder="t('sport.enterAmount') || '输入金额'"
              :disabled="isBetting"
              @input="validateAmount"
            />
          </div>
          
          <!-- 快捷金额按钮 -->
          <div class="amount-shortcuts">
            <button 
              v-for="amount in quickAmounts" 
              :key="amount.value"
              class="shortcut-btn"
              :class="{ active: betAmount === amount.value }"
              @click="!isBetting && setAmount(amount.value)"
            >
              {{ amount.label }}
            </button>
            <button 
              class="shortcut-btn max"
              @click="!isBetting && setMaxAmount()"
            >
              Max
            </button>
          </div>

          <!-- 余额显示 -->
          <div v-if="isLoggedIn" class="balance-row">
            <span class="balance-label">{{ t('sport.balance') || '余额' }}:</span>
            <span class="balance-value">{{ kmarkBalance.toFixed(2) }} KMARK</span>
          </div>
        </div>

        <!-- 杠杆选择 -->
        <div class="leverage-section">
          <div class="leverage-header">
            <label class="leverage-label">{{ t('sport.leverage') || '杠杆' }}</label>
            <span class="leverage-value">{{ leverage }}x</span>
          </div>
          <input 
            v-model="leverage" 
            type="range" 
            min="1" 
            max="10" 
            step="0.5" 
            class="leverage-slider"
            :disabled="isBetting"
          />
          <div class="leverage-marks">
            <span>1x</span>
            <span>5x</span>
            <span>10x</span>
          </div>
        </div>

        <!-- 潜在收益 (金色高亮) -->
        <div class="profit-section">
          <div class="profit-row">
            <span class="profit-label">{{ t('sport.potentialProfit') || '潜在收益' }}</span>
            <span class="profit-value">${{ potentialProfit }}</span>
          </div>
          <div class="invest-row">
            <span class="invest-label">{{ t('sport.actualInvest') || '实际投入' }}</span>
            <span class="invest-value">{{ actualInvestment.toFixed(2) }} KMARK</span>
          </div>
        </div>

        <!-- 警告信息 -->
        <div v-if="leverage >= 5" class="warning-banner high-leverage">
          ⚠️ {{ t('sport.highLeverageWarning') || '高杠杆交易风险较大' }}
        </div>
        <div v-if="actualInvestment > kmarkBalance" class="warning-banner insufficient">
          ⚠️ {{ t('sport.insufficientBalance') || '余额不足' }}
        </div>

        <!-- 主 CTA 按钮 -->
        <button 
          class="trade-execute-btn"
          :class="{ 'is-sell': tradeType === 'sell' }"
          @click="handleConfirmBet"
          :disabled="!canSubmit"
        >
          <template v-if="isBetting">
            <span class="spinner"></span>
            {{ bettingStatus }}
          </template>
          <template v-else>
            {{ t('sport.confirmBet') || '确认下注' }}
          </template>
        </button>

        <!-- 连接状态 -->
        <div class="connection-indicator" :class="connectionStatus">
          <span class="status-dot"></span>
          <span class="status-text">{{ connectionStatusText }}</span>
        </div>
      </template>
    </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import { useI18n } from 'vue-i18n';

const { t } = useI18n();

// Props
const props = defineProps<{
  marketId: string;
  homeTeamName: string;
  awayTeamName: string;
  homeOdds: number;
  awayOdds: number;
  homeScore?: number;
  awayScore?: number;
  kmarkBalance: number;
  isLoggedIn: boolean;
  isLive: boolean;
  isMatchFinished: boolean;
  connectionStatus: 'connecting' | 'connected' | 'disconnected' | 'reconnecting';
  oddsChange: { home: number; away: number };
  selectedOption: 1 | 2;
  isBetting: boolean;
  bettingStatus: string;
  league?: string;
}>();

// Events
const emit = defineEmits<{
  (e: 'update:selectedOption', value: 1 | 2): void;
  (e: 'confirm-bet', data: {
    option: 1 | 2;
    amount: number;
    leverage: number;
    tradeType: 'buy' | 'sell';
  }): void;
}>();

// 内部状态
const betAmount = ref(100);
const leverage = ref(1);
const tradeType = ref<'buy' | 'sell'>('buy');

// 快捷金额选项
const quickAmounts = [
  { label: '+$1', value: 1 },
  { label: '+$20', value: 20 },
  { label: '+$100', value: 100 },
];

// 计算属性
const actualInvestment = computed(() => betAmount.value * leverage.value);

const potentialProfit = computed(() => {
  const odds = props.selectedOption === 1 ? props.homeOdds : props.awayOdds;
  const profit = betAmount.value * leverage.value * (odds - 1);
  return profit.toFixed(2);
});

const canSubmit = computed(() => {
  return !props.isBetting && 
         betAmount.value > 0 && 
         actualInvestment.value <= props.kmarkBalance &&
         props.isLoggedIn;
});

const connectionStatusText = computed(() => {
  const statusMap: Record<string, string> = {
    'connected': t('sport.realTimeUpdate') || '实时更新',
    'connecting': t('sport.connecting') || '连接中...',
    'reconnecting': t('sport.reconnecting') || '重连中...',
    'disconnected': t('sport.disconnected') || '已断开'
  };
  return statusMap[props.connectionStatus] || '';
});

// 方法
function selectOption(option: 1 | 2) {
  emit('update:selectedOption', option);
}

function setAmount(amount: number) {
  betAmount.value = amount;
}

function setMaxAmount() {
  betAmount.value = Math.floor(props.kmarkBalance / leverage.value);
}

function validateAmount() {
  if (betAmount.value < 0) betAmount.value = 0;
}

function handleConfirmBet() {
  emit('confirm-bet', {
    option: props.selectedOption,
    amount: betAmount.value,
    leverage: leverage.value,
    tradeType: tradeType.value
  });
}
</script>

<style scoped>
.trade-panel {
  background: var(--bg-card, #141517);
  border: 1px solid var(--border-main, #2D2E30);
  border-radius: var(--border-radius-lg, 12px);
  padding: 1.25rem;
}

.trade-panel.is-betting {
  opacity: 0.85;
}

.trade-panel.is-finished {
  background: linear-gradient(145deg, rgba(34, 197, 94, 0.1), var(--bg-card, #141517));
  border-color: var(--color-yes, #22C55E);
}

/* 赛后结果 */
.match-result-badge {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 0.75rem;
  background: var(--color-success-bg, rgba(34, 197, 94, 0.15));
  border-radius: var(--border-radius, 8px);
  color: var(--color-success, #22C55E);
  font-weight: 600;
  margin-bottom: 1rem;
}

.result-icon {
  font-size: 1.25rem;
}

.final-score {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 1rem;
  background: var(--bg-tertiary, #1E2023);
  border-radius: var(--border-radius, 8px);
}

.final-score .team-name {
  font-size: 0.875rem;
  color: var(--text-secondary, #9AA0A6);
}

.final-score .score {
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--text-primary, #FFFFFF);
}

.final-score .score.winner {
  color: var(--color-yes, #22C55E);
}

.final-score .divider {
  color: var(--text-tertiary, #5F6368);
  font-size: 1.25rem;
}

/* 头部 */
.trade-panel-header {
  margin-bottom: 1rem;
}

.market-info {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.market-title {
  font-size: 1rem;
  font-weight: 600;
  color: var(--text-primary, #FFFFFF);
}

.live-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.25rem 0.625rem;
  background: rgba(239, 68, 68, 0.15);
  border-radius: var(--border-radius-full, 9999px);
  color: #EF4444;
  font-size: 0.75rem;
  font-weight: 600;
}

.live-dot {
  width: 6px;
  height: 6px;
  background: #EF4444;
  border-radius: 50%;
  animation: pulse-live 1.5s infinite;
}

@keyframes pulse-live {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.4; }
}

/* 买入/卖出切换 - Pill 形状 */
.trade-type-tabs {
  display: flex;
  background: var(--bg-tertiary, #1E2023);
  border-radius: var(--border-radius, 8px);
  padding: 4px;
  margin-bottom: 1rem;
}

.trade-type-btn {
  flex: 1;
  padding: 0.5rem 1rem;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--text-secondary, #9AA0A6);
  font-size: 0.875rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
}

.trade-type-btn.active {
  background: var(--color-yes, #22C55E);
  color: #FFFFFF;
  box-shadow: 0 2px 8px rgba(34, 197, 94, 0.3);
}

.trade-type-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* 超大赔率按钮 */
.odds-buttons {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  margin-bottom: 1.25rem;
}

.odds-btn {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 56px;
  padding: 0 1.25rem;
  background: var(--bg-tertiary, #1E2023);
  border: 2px solid var(--border-main, #2D2E30);
  border-radius: var(--border-radius, 8px);
  cursor: pointer;
  transition: all 0.2s ease;
}

.odds-btn:hover:not(:disabled) {
  border-color: var(--color-yes, #22C55E);
  background: rgba(34, 197, 94, 0.05);
}

.odds-btn.selected {
  border-color: var(--color-yes, #22C55E);
  background: rgba(34, 197, 94, 0.15);
  box-shadow: 0 0 0 1px var(--color-yes, #22C55E);
}

.odds-team {
  font-size: 0.9375rem;
  font-weight: 500;
  color: var(--text-primary, #FFFFFF);
}

.odds-value {
  font-size: 2rem;
  font-weight: 700;
  color: var(--text-primary, #FFFFFF);
  transition: color 0.3s ease;
}

.odds-btn.selected .odds-value {
  color: var(--color-yes, #22C55E);
}

.odds-btn.odds-up .odds-value {
  color: var(--color-yes, #22C55E);
  animation: flash-up 0.5s ease;
}

.odds-btn.odds-down .odds-value {
  color: var(--color-no, #EF4444);
  animation: flash-down 0.5s ease;
}

.odds-change {
  font-size: 0.75rem;
  margin-left: 0.25rem;
}

.odds-change.up { color: var(--color-yes, #22C55E); }
.odds-change.down { color: var(--color-no, #EF4444); }

@keyframes flash-up {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.6; transform: scale(1.05); }
}

@keyframes flash-down {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.6; transform: scale(1.05); }
}

/* 金额输入区 */
.amount-section {
  margin-bottom: 1rem;
}

.amount-label {
  display: block;
  font-size: 0.875rem;
  color: var(--text-secondary, #9AA0A6);
  margin-bottom: 0.5rem;
}

.amount-input-wrapper {
  display: flex;
  align-items: center;
  background: var(--bg-tertiary, #1E2023);
  border: 1px solid var(--border-main, #2D2E30);
  border-radius: var(--border-radius, 8px);
  padding: 0 1rem;
  transition: border-color 0.2s ease;
}

.amount-input-wrapper:focus-within {
  border-color: var(--color-brand, #DD9656);
}

.currency-symbol {
  font-size: 1.25rem;
  font-weight: 600;
  color: var(--text-secondary, #9AA0A6);
  margin-right: 0.5rem;
}

.amount-input {
  flex: 1;
  height: 48px;
  background: transparent;
  border: none;
  color: var(--text-primary, #FFFFFF);
  font-size: 1.5rem;
  font-weight: 600;
  outline: none;
}

.amount-input::placeholder {
  color: var(--text-tertiary, #5F6368);
  font-size: 1rem;
  font-weight: 400;
}

/* 快捷金额按钮 */
.amount-shortcuts {
  display: flex;
  gap: 0.5rem;
  margin-top: 0.75rem;
}

.shortcut-btn {
  flex: 1;
  padding: 0.5rem;
  background: var(--bg-tertiary, #1E2023);
  border: 1px solid var(--border-main, #2D2E30);
  border-radius: 6px;
  color: var(--text-secondary, #9AA0A6);
  font-size: 0.8125rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.15s ease;
}

.shortcut-btn:hover {
  background: var(--bg-card-hover, #1A1C1E);
  border-color: var(--border-hover, #3D3E40);
}

.shortcut-btn.active {
  background: var(--color-brand, #DD9656);
  border-color: var(--color-brand, #DD9656);
  color: #FFFFFF;
}

.shortcut-btn.max {
  background: var(--color-brand-bg, rgba(221, 150, 86, 0.1));
  border-color: var(--color-brand, #DD9656);
  color: var(--color-brand, #DD9656);
}

/* 余额行 */
.balance-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 0.75rem;
  padding-top: 0.75rem;
  border-top: 1px solid var(--border-main, #2D2E30);
}

.balance-label {
  font-size: 0.8125rem;
  color: var(--text-tertiary, #5F6368);
}

.balance-value {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--color-yes, #22C55E);
}

/* 杠杆选择 */
.leverage-section {
  margin-bottom: 1rem;
  padding: 1rem;
  background: var(--bg-tertiary, #1E2023);
  border-radius: var(--border-radius, 8px);
}

.leverage-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.75rem;
}

.leverage-label {
  font-size: 0.875rem;
  color: var(--text-secondary, #9AA0A6);
}

.leverage-value {
  font-size: 1rem;
  font-weight: 700;
  color: var(--color-brand, #DD9656);
}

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

.leverage-marks {
  display: flex;
  justify-content: space-between;
  margin-top: 0.5rem;
  font-size: 0.75rem;
  color: var(--text-tertiary, #5F6368);
}

/* 收益显示 */
.profit-section {
  padding: 1rem;
  background: rgba(245, 158, 11, 0.1);
  border: 1px solid rgba(245, 158, 11, 0.3);
  border-radius: var(--border-radius, 8px);
  margin-bottom: 1rem;
}

.profit-row, .invest-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.profit-row {
  margin-bottom: 0.5rem;
}

.profit-label {
  font-size: 0.875rem;
  color: var(--text-secondary, #9AA0A6);
}

.profit-value {
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--color-warning, #F59E0B);
}

.invest-label {
  font-size: 0.8125rem;
  color: var(--text-tertiary, #5F6368);
}

.invest-value {
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--text-secondary, #9AA0A6);
}

/* 警告横幅 */
.warning-banner {
  padding: 0.625rem 0.875rem;
  border-radius: 6px;
  font-size: 0.8125rem;
  margin-bottom: 1rem;
}

.warning-banner.high-leverage {
  background: rgba(245, 158, 11, 0.1);
  border: 1px solid rgba(245, 158, 11, 0.3);
  color: var(--color-warning, #F59E0B);
}

.warning-banner.insufficient {
  background: rgba(239, 68, 68, 0.1);
  border: 1px solid rgba(239, 68, 68, 0.3);
  color: var(--color-no, #EF4444);
}

/* 主 CTA 按钮 */
.trade-execute-btn {
  width: 100%;
  height: 48px;
  background: var(--color-yes, #22C55E);
  border: none;
  border-radius: var(--border-radius, 8px);
  color: #FFFFFF;
  font-size: 1rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ease;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
}

.trade-execute-btn:hover:not(:disabled) {
  background: var(--color-yes-hover, #16A34A);
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(34, 197, 94, 0.3);
}

.trade-execute-btn.is-sell {
  background: var(--color-no, #EF4444);
}

.trade-execute-btn.is-sell:hover:not(:disabled) {
  background: var(--color-no-hover, #DC2626);
  box-shadow: 0 4px 12px rgba(239, 68, 68, 0.3);
}

.trade-execute-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
  transform: none;
  box-shadow: none;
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

/* 连接状态指示器 */
.connection-indicator {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.375rem;
  margin-top: 1rem;
  padding: 0.375rem;
  font-size: 0.75rem;
  color: var(--text-tertiary, #5F6368);
}

.connection-indicator .status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--text-tertiary, #5F6368);
}

.connection-indicator.connected .status-dot {
  background: var(--color-yes, #22C55E);
  box-shadow: 0 0 6px var(--color-yes, #22C55E);
}

.connection-indicator.connected .status-text {
  color: var(--color-yes, #22C55E);
}

.connection-indicator.connecting .status-dot,
.connection-indicator.reconnecting .status-dot {
  background: var(--color-warning, #F59E0B);
  animation: pulse-live 1s infinite;
}

.connection-indicator.connecting .status-text,
.connection-indicator.reconnecting .status-text {
  color: var(--color-warning, #F59E0B);
}

.connection-indicator.disconnected .status-dot {
  background: var(--color-no, #EF4444);
}

.connection-indicator.disconnected .status-text {
  color: var(--color-no, #EF4444);
}

/* 响应式 */
@media (max-width: 1024px) {
  .trade-sidebar {
    width: 100%;
    position: fixed;
    bottom: 0;
    left: 0;
    right: 0;
    z-index: 100;
    padding: 0.75rem;
    background: var(--bg-app, #0A0B0C);
    border-top: 1px solid var(--border-main, #2D2E30);
  }

  .trade-panel {
    position: static;
    padding: 1rem;
  }
}
</style>
