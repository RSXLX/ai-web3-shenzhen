<template>
  <div class="tp-sl-panel" v-if="!isMatchFinished">
    <div class="panel-header" @click="isExpanded = !isExpanded">
      <span class="panel-title">{{ t('common.tpSlSettings') }}</span>
      <svg 
        class="expand-icon" 
        :class="{ rotated: isExpanded }"
        xmlns="http://www.w3.org/2000/svg" 
        width="16" 
        height="16" 
        viewBox="0 0 24 24" 
        fill="none" 
        stroke="currentColor" 
        stroke-width="2"
      >
        <polyline points="6 9 12 15 18 9"></polyline>
      </svg>
    </div>

    <div v-show="isExpanded" class="panel-content">
      <!-- 止盈设置 -->
      <div class="tp-sl-row">
        <div class="row-header">
          <label class="toggle-wrapper">
            <input 
              type="checkbox" 
              v-model="enableTakeProfit"
              class="toggle-input"
            />
            <span class="toggle-slider"></span>
          </label>
          <span class="row-label tp">{{ t('common.takeProfit') }}</span>
        </div>
        <div class="row-input" v-if="enableTakeProfit">
          <input 
            v-model.number="takeProfitOdds"
            type="number"
            step="0.01"
            min="1.01"
            :placeholder="'e.g. ' + (currentOdds * 1.2).toFixed(2)"
            class="odds-input"
          />
          <span class="input-hint">
            {{ t('common.targetOdds') }} ≥ {{ (currentOdds * 1.05).toFixed(2) }}
          </span>
        </div>
      </div>

      <!-- 止损设置 -->
      <div class="tp-sl-row">
        <div class="row-header">
          <label class="toggle-wrapper">
            <input 
              type="checkbox" 
              v-model="enableStopLoss"
              class="toggle-input"
            />
            <span class="toggle-slider"></span>
          </label>
          <span class="row-label sl">{{ t('common.stopLoss') }}</span>
        </div>
        <div class="row-input" v-if="enableStopLoss">
          <input 
            v-model.number="stopLossOdds"
            type="number"
            step="0.01"
            min="1.01"
            :placeholder="'e.g. ' + (currentOdds * 0.8).toFixed(2)"
            class="odds-input"
          />
          <span class="input-hint">
            {{ t('common.targetOdds') }} ≤ {{ (currentOdds * 0.95).toFixed(2) }}
          </span>
        </div>
      </div>

      <!-- 预估结果 -->
      <div v-if="enableTakeProfit || enableStopLoss" class="estimate-section">
        <div v-if="enableTakeProfit && takeProfitOdds" class="estimate-row tp">
          <span>{{ t('common.takeProfit') }}:</span>
          <span class="estimate-value">
            +{{ calculateProfit(takeProfitOdds) }} KMARK
          </span>
        </div>
        <div v-if="enableStopLoss && stopLossOdds" class="estimate-row sl">
          <span>{{ t('common.stopLoss') }}:</span>
          <span class="estimate-value">
            {{ calculateProfit(stopLossOdds) }} KMARK
          </span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

const { t } = useI18n();

const props = defineProps<{
  currentOdds: number;
  betAmount: number;
  leverage: number;
  isMatchFinished: boolean;
}>();

const emit = defineEmits<{
  (e: 'update:tpsl', value: { 
    takeProfitOdds: number | null; 
    stopLossOdds: number | null 
  }): void;
}>();

const isExpanded = ref(false);
const enableTakeProfit = ref(false);
const enableStopLoss = ref(false);
const takeProfitOdds = ref<number | null>(null);
const stopLossOdds = ref<number | null>(null);

// 计算预估收益/亏损
const calculateProfit = (targetOdds: number) => {
  const entryOdds = props.currentOdds;
  const amount = props.betAmount * props.leverage;
  // 修复: KMarket使用赔率差模型
  // 收益 = 名义价值 × (目标赔率 - 入场赔率)
  const profit = amount * (targetOdds - entryOdds);
  return profit.toFixed(2);
};

// 监听变化并通知父组件
watch(
  [enableTakeProfit, enableStopLoss, takeProfitOdds, stopLossOdds],
  () => {
    emit('update:tpsl', {
      takeProfitOdds: enableTakeProfit.value ? takeProfitOdds.value : null,
      stopLossOdds: enableStopLoss.value ? stopLossOdds.value : null
    });
  }
);
</script>

<style scoped>
.tp-sl-panel {
  background: var(--bg-app);
  border-radius: var(--radius-md);
  margin-top: 1rem;
  border: 1px solid var(--border-light);
  overflow: hidden;
}

.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem 1rem;
  cursor: pointer;
  transition: background-color 0.2s;
}

.panel-header:hover {
  background: rgba(255, 255, 255, 0.03);
}

.panel-title {
  font-size: 0.9rem;
  font-weight: 500;
  color: var(--text-secondary);
}

.expand-icon {
  color: var(--text-tertiary);
  transition: transform 0.2s;
}

.expand-icon.rotated {
  transform: rotate(180deg);
}

.panel-content {
  padding: 0 1rem 1rem;
}

.tp-sl-row {
  padding: 0.75rem 0;
  border-bottom: 1px solid var(--border-light);
}

.tp-sl-row:last-of-type {
  border-bottom: none;
}

.row-header {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 0.5rem;
}

.row-label {
  font-size: 0.9rem;
  font-weight: 500;
}

.row-label.tp {
  color: #4CAF50;
}

.row-label.sl {
  color: #f44336;
}

/* Toggle Switch */
.toggle-wrapper {
  position: relative;
  width: 36px;
  height: 20px;
}

.toggle-input {
  opacity: 0;
  width: 0;
  height: 0;
}

.toggle-slider {
  position: absolute;
  cursor: pointer;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background-color: #333;
  transition: 0.3s;
  border-radius: 20px;
}

.toggle-slider:before {
  position: absolute;
  content: "";
  height: 14px;
  width: 14px;
  left: 3px;
  bottom: 3px;
  background-color: white;
  transition: 0.3s;
  border-radius: 50%;
}

.toggle-input:checked + .toggle-slider {
  background-color: var(--color-brand);
}

.toggle-input:checked + .toggle-slider:before {
  transform: translateX(16px);
}

.row-input {
  margin-top: 0.5rem;
}

.odds-input {
  width: 100%;
  padding: 0.6rem 0.75rem;
  background: var(--bg-card);
  border: 1px solid var(--border-light);
  border-radius: var(--radius-sm);
  color: var(--text-primary);
  font-size: 0.95rem;
  outline: none;
  transition: border-color 0.2s;
}

.odds-input:focus {
  border-color: var(--color-brand);
}

.input-hint {
  display: block;
  margin-top: 0.35rem;
  font-size: 0.75rem;
  color: var(--text-tertiary);
}

.estimate-section {
  background: rgba(221, 150, 86, 0.08);
  border-radius: var(--radius-sm);
  padding: 0.75rem;
  margin-top: 0.75rem;
}

.estimate-row {
  display: flex;
  justify-content: space-between;
  font-size: 0.85rem;
  padding: 0.25rem 0;
}

.estimate-row.tp .estimate-value {
  color: #4CAF50;
  font-weight: 600;
}

.estimate-row.sl .estimate-value {
  color: #f44336;
  font-weight: 600;
}
</style>
