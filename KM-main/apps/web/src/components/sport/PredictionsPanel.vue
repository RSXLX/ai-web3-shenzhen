<template>
  <div class="my-predictions-section">
    <h3 class="section-title">{{ t('common.myPredictions') }}</h3>
    
    <div v-if="orders.length > 0" class="predictions-list">
      <div 
        v-for="order in orders" 
        :key="order.id" 
        class="prediction-card" 
        :class="{ 'order-win': order.result === 'win', 'order-lose': order.result === 'lose' }"
      >
        <div class="prediction-header">
          <span class="prediction-type">{{ order.type }}</span>
          <span class="prediction-status" :class="order.status">{{ order.statusLabel || order.status }}</span>
          <span v-if="order.result" class="prediction-result" :class="order.result">
            {{ order.result === 'win' ? '🎉 获胜' : '❌ 落败' }}
          </span>
        </div>
        
        <div class="prediction-details">
          <div class="detail-row">
            <span>{{ t('common.betAmount') }}:</span>
            <span class="value">{{ order.amount }} KMARK</span>
          </div>
          <div class="detail-row">
            <span>{{ t('common.odds') }}:</span>
            <span class="value">{{ order.odds }}</span>
          </div>
          <div class="detail-row">
            <span>{{ t('common.leverage') }}:</span>
            <span class="value">{{ order.leverage }}x</span>
          </div>
          <div class="detail-row" v-if="order.result !== 'win'">
            <span>{{ t('common.potentialProfit') }}:</span>
            <span class="value profit">{{ order.potentialProfit }} KMARK</span>
          </div>
          <div class="detail-row" v-if="order.result === 'win'">
            <span>可领取收益:</span>
            <span class="value payout">{{ order.payout }} KMARK</span>
          </div>
        </div>
        
        <div class="prediction-footer">
          <span class="prediction-time">{{ order.time }}</span>
          
          <!-- 赛前/赛中显示取消按钮 -->
          <button 
            v-if="!isMatchFinished && order.status === 'placed'"
            class="btn-cancel"
            :disabled="cancellingOrderId === order.id"
            @click="$emit('cancel-order', order)"
          >
            <span v-if="cancellingOrderId === order.id">取消中...</span>
            <span v-else>❌ 取消订单</span>
          </button>
          
          <!-- 平仓按钮 -->
          <button 
            v-if="order.status === 'placed'"
            class="btn-cashout"
            @click="$emit('cashout', order)"
          >
            💹 平仓
          </button>
          
          <!-- 赛后获胜订单显示领取按钮 -->
          <button 
            v-if="isMatchFinished && order.result === 'win' && !order.claimed"
            class="btn-claim"
            :disabled="claimingOrderId === order.id"
            @click="$emit('claim', order.id)"
          >
            <span v-if="claimingOrderId === order.id">领取中...</span>
            <span v-else>💰 领取收益</span>
          </button>
          <span v-if="order.claimed" class="claimed-badge">✅ 已领取</span>
        </div>
      </div>
    </div>
    
    <div v-else class="no-predictions">
      <p>{{ t('common.noPredictions') }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n';

const { t } = useI18n();

interface Order {
  id: number;
  type: string;
  status: string;
  statusLabel?: string;
  result: string | null;
  amount: number;
  odds: number;
  leverage: number;
  potentialProfit: number;
  payout: number;
  claimed: boolean;
  time: string;
}

defineProps<{
  orders: Order[];
  isMatchFinished: boolean;
  cancellingOrderId: number | null;
  claimingOrderId: number | null;
}>();

defineEmits<{
  (e: 'cancel-order', order: Order): void;
  (e: 'cashout', order: Order): void;
  (e: 'claim', orderId: number): void;
}>();
</script>

<style scoped>
.my-predictions-section {
  background: linear-gradient(145deg, var(--bg-card, #141517), var(--bg-app, #0A0B0C));
  border: 1px solid var(--border-main, #2D2E30);
  border-radius: 12px;
  padding: 1.5rem;
  margin-top: 2rem;
}

.section-title {
  font-size: 1.25rem;
  font-weight: 600;
  color: var(--text-primary, #FFFFFF);
  margin-bottom: 1.5rem;
  padding-bottom: 0.75rem;
  border-bottom: 1px solid var(--border-main, #2D2E30);
}

.predictions-list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.prediction-card {
  background: var(--bg-app, #0A0B0C);
  border: 1px solid var(--border-main, #2D2E30);
  border-radius: 10px;
  padding: 1rem;
  transition: all 0.2s;
}

.prediction-card:hover {
  border-color: var(--color-brand, #DD9656);
}

.prediction-card.order-win {
  border-color: #22C55E;
  box-shadow: 0 0 12px rgba(34, 197, 94, 0.2);
}

.prediction-card.order-lose {
  border-color: #EF4444;
  opacity: 0.8;
}

.prediction-header {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 0.75rem;
  flex-wrap: wrap;
}

.prediction-type {
  font-weight: 600;
  color: var(--text-primary, #FFFFFF);
}

.prediction-status {
  padding: 0.25rem 0.5rem;
  border-radius: 4px;
  font-size: 0.75rem;
  font-weight: 500;
}

.prediction-status.placed {
  background: rgba(34, 197, 94, 0.15);
  color: #22C55E;
}

.prediction-status.pending {
  background: rgba(245, 158, 11, 0.15);
  color: #F59E0B;
}

.prediction-status.settled {
  background: rgba(107, 114, 128, 0.15);
  color: #6B7280;
}

.prediction-status.cancelled {
  background: rgba(107, 114, 128, 0.15);
  color: #9CA3AF;
}

.prediction-result {
  padding: 0.25rem 0.5rem;
  border-radius: 4px;
  font-size: 0.75rem;
  font-weight: 600;
}

.prediction-result.win {
  background: rgba(34, 197, 94, 0.15);
  color: #22C55E;
}

.prediction-result.lose {
  background: rgba(239, 68, 68, 0.15);
  color: #EF4444;
}

.prediction-details {
  margin-bottom: 0.75rem;
}

.detail-row {
  display: flex;
  justify-content: space-between;
  padding: 0.375rem 0;
  font-size: 0.9rem;
  color: var(--text-secondary, #9AA0A6);
}

.detail-row .value {
  color: var(--text-primary, #FFFFFF);
  font-weight: 500;
}

.detail-row .value.profit {
  color: var(--color-brand, #DD9656);
}

.detail-row .value.payout {
  color: #22C55E;
  font-weight: 700;
}

.prediction-footer {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding-top: 0.75rem;
  border-top: 1px solid var(--border-main, #2D2E30);
  flex-wrap: wrap;
}

.prediction-time {
  font-size: 0.8rem;
  color: var(--text-tertiary, #5F6368);
}

.btn-cancel,
.btn-cashout,
.btn-claim {
  padding: 0.5rem 0.75rem;
  border-radius: 6px;
  font-size: 0.8rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;
  border: none;
  margin-left: auto;
}

.btn-cancel {
  background: rgba(239, 68, 68, 0.1);
  color: #EF4444;
  border: 1px solid rgba(239, 68, 68, 0.3);
}

.btn-cancel:hover:not(:disabled) {
  background: rgba(239, 68, 68, 0.2);
}

.btn-cashout {
  background: rgba(59, 130, 246, 0.1);
  color: #3B82F6;
  border: 1px solid rgba(59, 130, 246, 0.3);
  margin-left: 0;
}

.btn-cashout:hover {
  background: rgba(59, 130, 246, 0.2);
}

.btn-claim {
  background: linear-gradient(135deg, #22C55E, #16A34A);
  color: #FFFFFF;
}

.btn-claim:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(34, 197, 94, 0.3);
}

.btn-cancel:disabled,
.btn-claim:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.claimed-badge {
  font-size: 0.8rem;
  color: #22C55E;
  margin-left: auto;
}

.no-predictions {
  text-align: center;
  color: var(--text-tertiary, #5F6368);
  padding: 2rem;
}
</style>
