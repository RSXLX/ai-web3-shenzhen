<template>
  <Teleport to="body">
    <div v-if="visible && quote" class="cash-out-overlay" @click.self="handleClose">
      <div class="cash-out-dialog">
        <!-- 标题 -->
        <div class="dialog-header">
          <h3 class="dialog-title">💹 确认平仓</h3>
          <button class="close-btn" @click="handleClose">×</button>
        </div>

        <!-- 报价信息 -->
        <div class="quote-section">
          <!-- 订单信息 -->
          <div class="info-group">
            <div class="info-label">订单信息</div>
            <div class="info-row">
              <span>下注选项</span>
              <span class="info-value">{{ orderInfo.type }}</span>
            </div>
            <div class="info-row">
              <span>下注金额</span>
              <span class="info-value">{{ quote.amount?.toFixed(2) }} KMARK</span>
            </div>
            <div class="info-row">
              <span>杠杆</span>
              <span class="info-value">{{ quote.leverage }}x</span>
            </div>
            <div class="info-row">
              <span>保证金</span>
              <span class="info-value">{{ quote.margin?.toFixed(2) }} KMARK</span>
            </div>
          </div>

          <!-- 平仓报价 -->
          <div class="info-group highlight">
            <div class="info-label">平仓报价</div>
            <div class="info-row">
              <span>入场赔率</span>
              <span class="info-value">@ {{ quote.entry_odds?.toFixed(4) }}</span>
            </div>
            <div class="info-row">
              <span>当前赔率</span>
              <span class="info-value">@ {{ quote.current_odds?.toFixed(4) }}</span>
            </div>
            <div class="info-row main">
              <span>平仓可得</span>
              <span class="info-value cash-out-value">{{ quote.cash_out_value?.toFixed(2) }} KMARK</span>
            </div>
            <div class="info-row" :class="profitClass">
              <span>盈亏</span>
              <span class="info-value">{{ profitSign }}{{ quote.profit?.toFixed(2) }} KMARK ({{ profitSign }}{{ profitRate }}%)</span>
            </div>
            <div class="info-row">
              <span>手续费</span>
              <span class="info-value fee">{{ quote.fee_amount?.toFixed(2) }} KMARK ({{ (quote.fee_rate * 100) }}%)</span>
            </div>
          </div>
        </div>

        <!-- 滑点设置 -->
        <div class="slippage-section">
          <div class="slippage-label">滑点容忍度</div>
          <div class="slippage-options">
            <button 
              v-for="option in slippageOptions" 
              :key="option.value"
              class="slippage-btn"
              :class="{ active: selectedSlippage === option.value }"
              @click="selectedSlippage = option.value"
            >
              {{ option.label }}
            </button>
          </div>
        </div>

        <!-- 倒计时 -->
        <div class="countdown-section" :class="{ expired: isExpired }">
          <div class="countdown-bar">
            <div class="countdown-progress" :style="{ width: countdownPercent + '%' }"></div>
          </div>
          <div class="countdown-text">
            <span v-if="!isExpired">报价有效期: {{ countdown }}s</span>
            <span v-else class="expired-text">⚠️ 报价已过期，请重新获取</span>
          </div>
        </div>

        <!-- 操作按钮 -->
        <div class="dialog-actions">
          <button class="btn-cancel" @click="handleClose">取消</button>
          <button 
            class="btn-confirm" 
            :class="{ profit: isProfit, loss: !isProfit }"
            :disabled="isExpired || isSubmitting"
            @click="handleConfirm"
          >
            <span v-if="isSubmitting" class="loading-spinner"></span>
            <span v-else>{{ isProfit ? '✓ 确认平仓 (盈利)' : '确认平仓 (止损)' }}</span>
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { ref, computed, watch, onUnmounted } from 'vue';
import type { CashOutQuote } from '../api/orders';

// Props
const props = defineProps<{
  visible: boolean;
  quote: CashOutQuote | null;
  orderInfo: {
    id: number;
    type: string;
    amount: number;
  };
}>();

// Emits
const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'confirm', slippageBps: number): void;
}>();

// 滑点选项
const slippageOptions = [
  { label: '0.5%', value: 50 },
  { label: '1%', value: 100 },
  { label: '2%', value: 200 },
];

// 状态
const selectedSlippage = ref(100); // 默认 1%
const countdown = ref(5);
const isSubmitting = ref(false);
let countdownTimer: ReturnType<typeof setInterval> | null = null;

// 计算属性
const isExpired = computed(() => countdown.value <= 0);
const countdownPercent = computed(() => (countdown.value / 5) * 100);
const isProfit = computed(() => (props.quote?.profit ?? 0) >= 0);
const profitSign = computed(() => isProfit.value ? '+' : '');
const profitRate = computed(() => ((props.quote?.profit_rate ?? 0) * 100).toFixed(1));
const profitClass = computed(() => isProfit.value ? 'profit' : 'loss');

// 监听 visible 变化，启动/停止倒计时
watch(() => props.visible, (visible) => {
  if (visible) {
    countdown.value = 5;
    startCountdown();
  } else {
    stopCountdown();
  }
});

// 启动倒计时
function startCountdown() {
  stopCountdown();
  countdownTimer = setInterval(() => {
    if (countdown.value > 0) {
      countdown.value--;
    } else {
      stopCountdown();
    }
  }, 1000);
}

// 停止倒计时
function stopCountdown() {
  if (countdownTimer) {
    clearInterval(countdownTimer);
    countdownTimer = null;
  }
}

// 关闭弹窗
function handleClose() {
  emit('close');
}

// 确认平仓
function handleConfirm() {
  if (isExpired.value || isSubmitting.value) return;
  isSubmitting.value = true;
  emit('confirm', selectedSlippage.value);
}

// 清理
onUnmounted(() => {
  stopCountdown();
});

// 暴露方法供父组件重置状态
defineExpose({
  resetSubmitting: () => { isSubmitting.value = false; }
});
</script>

<style scoped>
.cash-out-overlay {
  position: fixed;
  inset: 0;
  background-color: rgba(0, 0, 0, 0.75);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  backdrop-filter: blur(4px);
}

.cash-out-dialog {
  background: linear-gradient(145deg, #1e293b, #0f172a);
  border: 1px solid #334155;
  border-radius: 1rem;
  width: 90%;
  max-width: 420px;
  max-height: 90vh;
  overflow-y: auto;
  box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5);
}

/* 标题 */
.dialog-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1.25rem 1.5rem;
  border-bottom: 1px solid #334155;
}

.dialog-title {
  font-size: 1.25rem;
  font-weight: 600;
  color: #f1f5f9;
  margin: 0;
}

.close-btn {
  background: none;
  border: none;
  color: #94a3b8;
  font-size: 1.5rem;
  cursor: pointer;
  padding: 0;
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  transition: all 0.2s;
}

.close-btn:hover {
  background-color: #334155;
  color: #f1f5f9;
}

/* 报价信息 */
.quote-section {
  padding: 1.5rem;
}

.info-group {
  margin-bottom: 1rem;
  padding: 1rem;
  background-color: rgba(0, 0, 0, 0.3);
  border-radius: 0.75rem;
}

.info-group.highlight {
  background: linear-gradient(135deg, rgba(221, 150, 86, 0.1), rgba(221, 150, 86, 0.05));
  border: 1px solid rgba(221, 150, 86, 0.3);
}

.info-label {
  font-size: 0.85rem;
  font-weight: 600;
  color: #94a3b8;
  margin-bottom: 0.75rem;
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.info-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.5rem 0;
  color: #94a3b8;
  font-size: 0.95rem;
}

.info-row.main {
  padding: 0.75rem 0;
  border-top: 1px solid #334155;
  margin-top: 0.5rem;
}

.info-value {
  color: #e2e8f0;
  font-weight: 500;
}

.cash-out-value {
  font-size: 1.1rem;
  font-weight: 700;
  color: var(--color-brand);
}

.info-row.profit .info-value {
  color: #22c55e;
}

.info-row.loss .info-value {
  color: #ef4444;
}

.fee {
  color: #64748b;
}

/* 滑点设置 */
.slippage-section {
  padding: 0 1.5rem 1rem;
}

.slippage-label {
  font-size: 0.85rem;
  color: #94a3b8;
  margin-bottom: 0.75rem;
}

.slippage-options {
  display: flex;
  gap: 0.5rem;
}

.slippage-btn {
  flex: 1;
  padding: 0.5rem;
  border: 1px solid #334155;
  background-color: transparent;
  border-radius: 0.5rem;
  color: #94a3b8;
  font-size: 0.9rem;
  cursor: pointer;
  transition: all 0.2s;
}

.slippage-btn:hover {
  border-color: var(--color-brand);
  color: var(--color-brand);
}

.slippage-btn.active {
  background-color: var(--color-brand);
  border-color: var(--color-brand);
  color: white;
}

/* 倒计时 */
.countdown-section {
  padding: 0 1.5rem 1rem;
}

.countdown-bar {
  height: 4px;
  background-color: #334155;
  border-radius: 2px;
  overflow: hidden;
  margin-bottom: 0.5rem;
}

.countdown-progress {
  height: 100%;
  background: linear-gradient(90deg, #22c55e, #16a34a);
  transition: width 1s linear;
}

.countdown-section.expired .countdown-progress {
  background-color: #ef4444;
}

.countdown-text {
  font-size: 0.85rem;
  color: #94a3b8;
  text-align: center;
}

.expired-text {
  color: #ef4444;
}

/* 操作按钮 */
.dialog-actions {
  display: flex;
  gap: 1rem;
  padding: 1rem 1.5rem 1.5rem;
  border-top: 1px solid #334155;
}

.btn-cancel,
.btn-confirm {
  flex: 1;
  padding: 0.875rem;
  border-radius: 0.5rem;
  font-size: 1rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-cancel {
  background-color: transparent;
  border: 1px solid #334155;
  color: #94a3b8;
}

.btn-cancel:hover {
  border-color: #64748b;
  color: #e2e8f0;
}

.btn-confirm {
  border: none;
  color: white;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
}

.btn-confirm.profit {
  background: linear-gradient(135deg, #22c55e, #16a34a);
}

.btn-confirm.profit:hover:not(:disabled) {
  background: linear-gradient(135deg, #16a34a, #15803d);
}

.btn-confirm.loss {
  background: linear-gradient(135deg, var(--color-brand), var(--color-brand-dark));
}

.btn-confirm.loss:hover:not(:disabled) {
  background: linear-gradient(135deg, #ea580c, #c2410c);
}

.btn-confirm:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* Loading spinner */
.loading-spinner {
  width: 18px;
  height: 18px;
  border: 2px solid rgba(255, 255, 255, 0.3);
  border-top-color: white;
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

/* 响应式 */
@media (max-width: 480px) {
  .cash-out-dialog {
    width: 95%;
    max-height: 85vh;
  }
  
  .dialog-actions {
    flex-direction: column;
  }
}
</style>
