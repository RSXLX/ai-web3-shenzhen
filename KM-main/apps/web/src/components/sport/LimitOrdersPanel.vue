<template>
  <div class="limit-orders-section" v-if="orders.length > 0">
    <h3 class="section-title">📋 {{ t('common.myLimitOrders') || '我的挂单' }}</h3>
    <div class="limit-orders-list">
      <div v-for="order in orders" :key="order.id" class="limit-order-card">
        <div class="limit-order-header">
          <span class="order-team">{{ order.type }}</span>
          <span class="order-status pending">{{ t('common.pending') || '挂单中' }}</span>
        </div>
        <div class="limit-order-body">
          <div class="odds-compare">
            <div class="target-odds">
              <span class="label">{{ t('common.targetOdds') || '目标赔率' }}</span>
              <span class="value">{{ order.limitOdds?.toFixed(2) || '--' }}</span>
            </div>
            <div class="odds-arrow">→</div>
            <div class="current-odds">
              <span class="label">{{ t('common.currentOdds') || '当前赔率' }}</span>
              <span class="value">{{ getCurrentOdds(order.option).toFixed(2) }}</span>
            </div>
          </div>
          <div class="order-amount">
            <span>{{ t('common.amount') || '金额' }}:</span>
            <strong>{{ order.amount }} KMARK</strong>
          </div>
          <div class="order-progress">
            <div class="progress-bar" :style="{ width: calculateProgress(order) + '%' }"></div>
          </div>
          <div class="progress-text">
            {{ t('common.distanceToTarget') || '距离目标' }}: {{ calculateDistance(order) }}
          </div>
        </div>
        <div class="limit-order-footer">
          <span class="order-time">{{ order.time }}</span>
          <button 
            class="btn-cancel-order"
            :disabled="cancellingOrderId === order.id"
            @click="$emit('cancel', order.id)"
          >
            <span v-if="cancellingOrderId === order.id">{{ t('common.cancelling') || '取消中...' }}</span>
            <span v-else>{{ t('common.cancelOrder') || '取消挂单' }}</span>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n';

const { t } = useI18n();

interface LimitOrder {
  id: number;
  type: string;
  amount: number;
  odds: number;
  option: number;
  limitOdds?: number;
  time: string;
}

const props = defineProps<{
  orders: LimitOrder[];
  homeOdds: number;
  awayOdds: number;
  cancellingOrderId: number | null;
}>();

defineEmits<{
  (e: 'cancel', orderId: number): void;
}>();

function getCurrentOdds(option: number): number {
  return option === 1 ? props.homeOdds : props.awayOdds;
}

function calculateProgress(order: LimitOrder): number {
  if (!order.limitOdds) return 0;
  const currentOdds = getCurrentOdds(order.option);
  const target = order.limitOdds;
  const startOdds = order.odds * 0.5;
  const range = target - startOdds;
  if (range <= 0) return 100;
  const progress = ((currentOdds - startOdds) / range) * 100;
  return Math.min(100, Math.max(0, progress));
}

function calculateDistance(order: LimitOrder): string {
  if (!order.limitOdds) return '--';
  const currentOdds = getCurrentOdds(order.option);
  const diff = order.limitOdds - currentOdds;
  if (diff <= 0) return t('common.reached') || '已达标';
  return `${diff.toFixed(2)}`;
}
</script>

<style scoped>
.limit-orders-section {
  background: linear-gradient(145deg, rgba(37, 99, 235, 0.1), var(--bg-card, #141517));
  border: 1px solid #2563EB;
  border-radius: 12px;
  padding: 1.5rem;
  margin-bottom: 1rem;
}

.section-title {
  font-size: 1.25rem;
  font-weight: 600;
  color: var(--text-primary, #FFFFFF);
  margin-bottom: 1rem;
  padding-bottom: 0.75rem;
  border-bottom: 1px solid var(--border-main, #2D2E30);
}

.limit-orders-list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.limit-order-card {
  background: rgba(30, 41, 59, 0.7);
  border: 1px solid var(--border-main, #2D2E30);
  border-radius: 10px;
  padding: 1rem;
  transition: all 0.2s ease;
}

.limit-order-card:hover {
  border-color: #2563EB;
  box-shadow: 0 0 12px rgba(37, 99, 235, 0.3);
}

.limit-order-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.75rem;
}

.order-team {
  font-weight: 600;
  color: var(--text-primary, #FFFFFF);
}

.order-status.pending {
  background: linear-gradient(90deg, #F59E0B, #D97706);
  color: white;
  padding: 0.25rem 0.5rem;
  border-radius: 4px;
  font-size: 0.75rem;
  font-weight: 600;
}

.limit-order-body {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.odds-compare {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 1rem;
  background: rgba(0, 0, 0, 0.3);
  border-radius: 8px;
  padding: 0.75rem;
}

.target-odds,
.current-odds {
  text-align: center;
}

.target-odds .label,
.current-odds .label {
  font-size: 0.7rem;
  color: var(--text-secondary, #9AA0A6);
  display: block;
  margin-bottom: 0.25rem;
}

.target-odds .value {
  font-size: 1.25rem;
  font-weight: 700;
  color: #22C55E;
}

.current-odds .value {
  font-size: 1.25rem;
  font-weight: 700;
  color: var(--text-primary, #FFFFFF);
}

.odds-arrow {
  font-size: 1.5rem;
  color: var(--text-tertiary, #5F6368);
}

.order-amount {
  display: flex;
  justify-content: space-between;
  color: var(--text-secondary, #9AA0A6);
  font-size: 0.875rem;
}

.order-amount strong {
  color: var(--text-primary, #FFFFFF);
}

.order-progress {
  height: 4px;
  background: var(--border-main, #2D2E30);
  border-radius: 2px;
  overflow: hidden;
}

.progress-bar {
  height: 100%;
  background: linear-gradient(90deg, #2563EB, #60A5FA);
  border-radius: 2px;
  transition: width 0.3s ease;
}

.progress-text {
  font-size: 0.8rem;
  color: var(--text-tertiary, #5F6368);
  text-align: center;
}

.limit-order-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 0.75rem;
  padding-top: 0.75rem;
  border-top: 1px solid var(--border-main, #2D2E30);
}

.order-time {
  font-size: 0.8rem;
  color: var(--text-tertiary, #5F6368);
}

.btn-cancel-order {
  padding: 0.5rem 0.75rem;
  background: rgba(239, 68, 68, 0.1);
  border: 1px solid rgba(239, 68, 68, 0.3);
  border-radius: 6px;
  color: #EF4444;
  font-size: 0.8rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-cancel-order:hover:not(:disabled) {
  background: rgba(239, 68, 68, 0.2);
}

.btn-cancel-order:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>
