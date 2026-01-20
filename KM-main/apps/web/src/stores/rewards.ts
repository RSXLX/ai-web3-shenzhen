import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import * as rewardsApi from '../api/rewards';

export const useRewardsStore = defineStore('rewards', () => {
  // ==================== 状态 ====================
  const config = ref<rewardsApi.RewardsConfig | null>(null);
  const status = ref<rewardsApi.CheckinStatus | null>(null);
  const calendar = ref<rewardsApi.CalendarData | null>(null);
  const history = ref<string[]>([]);
  
  const loading = ref(false);
  const claiming = ref(false);
  const error = ref<string>('');
  
  // 领取状态轮询
  const claimPolling = ref(false);
  let pollInterval: ReturnType<typeof setInterval> | null = null;

  // ==================== 计算属性 ====================
  
  // 是否可以签到（今日未签到）
  const canCheckin = computed(() => 
    status.value ? !status.value.checkedToday : false
  );
  
  // 今日是否已签到
  const checkedToday = computed(() => 
    status.value?.checkedToday ?? false
  );
  
  // 当前连签天数
  const currentStreak = computed(() => 
    status.value?.streak ?? 0
  );
  
  // 连签加成倍率
  const multiplier = computed(() => 
    status.value?.multiplier ?? 1.0
  );
  
  // 今日可获得奖励
  const todayReward = computed(() => 
    status.value?.actualAmount ?? config.value?.dailyAmount ?? 100
  );
  
  // 是否可以领取
  const canClaim = computed(() => 
    status.value?.canClaim ?? false
  );
  
  // 今日是否已领取成功
  const claimedToday = computed(() => 
    status.value?.claimedToday ?? false
  );
  
  // 最新领取记录
  const latestClaim = computed(() => 
    status.value?.latestClaim ?? null
  );

  // 连签进度信息
  const streakProgress = computed(() => {
    const streak = currentStreak.value;
    if (streak < 7) {
      return { nextMilestone: 7, daysRemaining: 7 - streak, nextBonus: '20%' };
    } else if (streak < 14) {
      return { nextMilestone: 14, daysRemaining: 14 - streak, nextBonus: '50%' };
    } else if (streak < 30) {
      return { nextMilestone: 30, daysRemaining: 30 - streak, nextBonus: '100%' };
    } else {
      return { nextMilestone: null, daysRemaining: 0, nextBonus: null };
    }
  });

  // ==================== 方法 ====================
  
  /**
   * 加载签到配置
   */
  async function loadConfig() {
    try {
      config.value = await rewardsApi.getRewardsConfig();
    } catch (e: any) {
      console.error('获取签到配置失败:', e);
    }
  }

  /**
   * 加载签到状态
   */
  async function loadStatus() {
    loading.value = true;
    error.value = '';
    try {
      status.value = await rewardsApi.getCheckinStatus();
    } catch (e: any) {
      error.value = e.message || '获取签到状态失败';
      console.error('获取签到状态失败:', e);
    } finally {
      loading.value = false;
    }
  }

  /**
   * 执行签到
   */
  async function doCheckin() {
    loading.value = true;
    error.value = '';
    try {
      const result = await rewardsApi.checkin();
      // 更新状态
      if (status.value) {
        status.value.checkedToday = result.checkedToday;
        status.value.streak = result.streak;
        status.value.multiplier = result.multiplier;
        status.value.actualAmount = result.actualAmount;
        status.value.canClaim = result.canClaim;
      }
      // 完整刷新状态
      await loadStatus();
      return result;
    } catch (e: any) {
      error.value = e.message || '签到失败';
      throw e;
    } finally {
      loading.value = false;
    }
  }

  /**
   * 领取奖励
   */
  async function claimReward() {
    claiming.value = true;
    error.value = '';
    try {
      const result = await rewardsApi.claimReward();
      // 开始轮询领取状态
      startPollingClaimStatus();
      return result;
    } catch (e: any) {
      error.value = e.message || '领取失败';
      throw e;
    } finally {
      claiming.value = false;
    }
  }

  /**
   * 查询领取状态
   */
  async function checkClaimStatus() {
    try {
      const result = await rewardsApi.getClaimStatus();
      if (result.claim) {
        // 更新最新领取状态
        if (status.value) {
          status.value.latestClaim = {
            id: result.claim.id,
            status: result.claim.status,
            txHash: result.claim.txHash,
            createdAt: result.claim.createdAt,
          };
          // 如果成功，更新 claimedToday
          if (result.claim.status === 'succeeded') {
            status.value.claimedToday = true;
            status.value.canClaim = false;
          }
        }
      }
      return result;
    } catch (e: any) {
      console.error('查询领取状态失败:', e);
      throw e;
    }
  }

  /**
   * 开始轮询领取状态
   */
  function startPollingClaimStatus() {
    if (pollInterval) {
      clearInterval(pollInterval);
    }
    claimPolling.value = true;
    let attempts = 0;
    const maxAttempts = 40; // 最多轮询 2 分钟（3秒一次）
    
    pollInterval = setInterval(async () => {
      attempts++;
      try {
        const result = await checkClaimStatus();
        if (result.claim?.status === 'succeeded' || result.claim?.status === 'failed') {
          stopPollingClaimStatus();
          await loadStatus(); // 刷新完整状态
        }
      } catch (e) {
        console.error('轮询领取状态失败:', e);
      }
      
      if (attempts >= maxAttempts) {
        stopPollingClaimStatus();
      }
    }, 3000);
  }

  /**
   * 停止轮询领取状态
   */
  function stopPollingClaimStatus() {
    if (pollInterval) {
      clearInterval(pollInterval);
      pollInterval = null;
    }
    claimPolling.value = false;
  }

  /**
   * 加载签到日历
   */
  async function loadCalendar() {
    try {
      calendar.value = await rewardsApi.getCheckinCalendar();
    } catch (e: any) {
      console.error('获取签到日历失败:', e);
    }
  }

  /**
   * 加载签到历史
   */
  async function loadHistory() {
    try {
      const result = await rewardsApi.getCheckinHistory();
      history.value = result.checkins;
    } catch (e: any) {
      console.error('获取签到历史失败:', e);
    }
  }

  /**
   * 初始化所有数据
   */
  async function init() {
    await Promise.all([
      loadConfig(),
      loadStatus(),
    ]);
  }

  /**
   * 清理资源
   */
  function cleanup() {
    stopPollingClaimStatus();
  }

  return {
    // 状态
    config,
    status,
    calendar,
    history,
    loading,
    claiming,
    error,
    claimPolling,
    
    // 计算属性
    canCheckin,
    checkedToday,
    currentStreak,
    multiplier,
    todayReward,
    canClaim,
    claimedToday,
    latestClaim,
    streakProgress,
    
    // 方法
    loadConfig,
    loadStatus,
    doCheckin,
    claimReward,
    checkClaimStatus,
    startPollingClaimStatus,
    stopPollingClaimStatus,
    loadCalendar,
    loadHistory,
    init,
    cleanup,
  };
});
