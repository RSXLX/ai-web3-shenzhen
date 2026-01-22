<template>
  <div class="order-detail">
    <div class="page-header">
      <el-button icon="ArrowLeft" @click="$router.back()">{{ $t('layout.back') }}</el-button>
      <h2>{{ $t('orders.detail_title', { id: order.id }) }}</h2>
    </div>

    <el-card>
      <el-descriptions :column="2" border>
        <el-descriptions-item :label="$t('orders.table.order_id')">{{ order.id }}</el-descriptions-item>
        <el-descriptions-item :label="$t('orders.table.user_id')">{{ order.user_id }}</el-descriptions-item>
        <el-descriptions-item :label="$t('markets.table.market_id')">{{ order.market_id }}</el-descriptions-item>
        <el-descriptions-item :label="$t('orders.table.side')">
          <el-tag :type="order.side === 'home' ? 'primary' : 'warning'">
            {{ order.side === 'home' ? $t('orders.table.side_home') : $t('orders.table.side_away') }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item :label="$t('orders.table.amount')">${{ order.amount?.toFixed(2) }}</el-descriptions-item>
        <el-descriptions-item :label="$t('orders.table.odds')">{{ (order.odds / 100).toFixed(2) }}</el-descriptions-item>
        <el-descriptions-item :label="$t('orders.table.status')">
          <el-tag>{{ order.status }}</el-tag>
        </el-descriptions-item>
        <el-descriptions-item :label="$t('orders.table.result')">
          <el-tag v-if="order.result === 'win'" type="success">{{ $t('orders.status.win') }}</el-tag>
          <el-tag v-else-if="order.result === 'lose'" type="danger">{{ $t('orders.status.lose') }}</el-tag>
          <span v-else>-</span>
        </el-descriptions-item>
        <el-descriptions-item :label="$t('orders.table.payout')">
          {{ order.payout ? `$${order.payout.toFixed(2)}` : '-' }}
        </el-descriptions-item>
        <el-descriptions-item :label="$t('orders.table.created_at')">{{ formatDate(order.created_at) }}</el-descriptions-item>
      </el-descriptions>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { getOrderDetail } from '@/api/orders'
import type { Order } from '@/types/order'

const route = useRoute()
const order = ref<Order>({} as Order)

const formatDate = (d: string) => d ? new Date(d).toLocaleString('zh-CN') : '-'

onMounted(async () => {
  const res = await getOrderDetail(Number(route.params.id))
  if (res.data) order.value = res.data
})
</script>

<style scoped>
.page-header { display: flex; align-items: center; gap: 16px; margin-bottom: 20px; }
.page-header h2 { margin: 0; }
</style>
