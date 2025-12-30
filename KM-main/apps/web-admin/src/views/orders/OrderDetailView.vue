<template>
  <div class="order-detail">
    <div class="page-header">
      <el-button icon="ArrowLeft" @click="$router.back()">返回</el-button>
      <h2>订单详情 #{{ order.id }}</h2>
    </div>

    <el-card>
      <el-descriptions :column="2" border>
        <el-descriptions-item label="订单ID">{{ order.id }}</el-descriptions-item>
        <el-descriptions-item label="用户ID">{{ order.user_id }}</el-descriptions-item>
        <el-descriptions-item label="市场ID">{{ order.market_id }}</el-descriptions-item>
        <el-descriptions-item label="下注方向">
          <el-tag :type="order.side === 'home' ? 'primary' : 'warning'">
            {{ order.side === 'home' ? '主队' : '客队' }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="下注金额">${{ order.amount?.toFixed(2) }}</el-descriptions-item>
        <el-descriptions-item label="赔率">{{ (order.odds / 100).toFixed(2) }}</el-descriptions-item>
        <el-descriptions-item label="状态">
          <el-tag>{{ order.status }}</el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="结果">
          <el-tag v-if="order.result === 'win'" type="success">赢</el-tag>
          <el-tag v-else-if="order.result === 'lose'" type="danger">输</el-tag>
          <span v-else>-</span>
        </el-descriptions-item>
        <el-descriptions-item label="派彩金额">
          {{ order.payout ? `$${order.payout.toFixed(2)}` : '-' }}
        </el-descriptions-item>
        <el-descriptions-item label="创建时间">{{ formatDate(order.created_at) }}</el-descriptions-item>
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
