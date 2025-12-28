<template>
  <div class="home-view">
    <!-- 欢迎横幅 -->
    <div class="welcome-banner">
      <div class="banner-content">
        <h1 class="banner-title">{{ t('home.welcome') }}</h1>
        <p class="banner-description">您的一站式体育预测游戏平台</p>
        <div class="banner-actions">
          <button class="btn-primary">{{ t('home.getStarted') }}</button>
          <button class="btn-secondary">{{ t('home.learnMore') }}</button>
        </div>
      </div>
    </div>

    <!-- 快速访问 -->
    <div class="quick-access">
      <h2 class="section-title">{{ t('home.quickAccess') }}</h2>
      <div class="quick-cards">
        <div class="quick-card">
          <div class="quick-card-title">{{ t('home.sportsBetting') }}</div>
          <div class="quick-card-description">{{ t('home.placeBets') }}</div>
        </div>
        <div class="quick-card">
          <div class="quick-card-title">{{ t('home.casinoGames') }}</div>
          <div class="quick-card-description">{{ t('home.playGames') }}</div>
        </div>
        <div class="quick-card">
          <div class="quick-card-title">{{ t('home.statistics') }}</div>
          <div class="quick-card-description">{{ t('home.viewStats') }}</div>
        </div>
        <div class="quick-card">
          <div class="quick-card-title">{{ t('home.promotions') }}</div>
          <div class="quick-card-description">{{ t('home.latestPromos') }}</div>
        </div>
      </div>
    </div>

    <!-- 最新活动 -->
    <div class="latest-activities">
      <h2 class="section-title">{{ t('home.latestActivities') }}</h2>
      <div class="activity-list">
        <div class="activity-item">
          <div class="activity-content">
            <div class="activity-title">New Promotion</div>
            <div class="activity-description">Get 100% bonus on your first deposit</div>
            <div class="activity-time">2 hours ago</div>
          </div>
        </div>
        <div class="activity-item">
          <div class="activity-content">
            <div class="activity-title">NBA Finals</div>
            <div class="activity-description">Place your bets for the NBA Finals</div>
            <div class="activity-time">5 hours ago</div>
          </div>
        </div>
        <div class="activity-item">
          <div class="activity-content">
            <div class="activity-title">New Games</div>
            <div class="activity-description">5 new slot games added</div>
            <div class="activity-time">1 day ago</div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
// import { ref } from 'vue';
import { useI18n } from 'vue-i18n';

// 国际化
const { t } = useI18n();

// 模拟数据 - 活动列表
// const activities = [
//   {
//     id: 1,
//     title: t('home.newPromotion'),
//     description: t('home.firstDepositBonus'),
//     date: '2024-01-15'
//   },
//   {
//     id: 2,
//     title: t('home.nbaFinals'),
//     description: t('home.placeBetsNba'),
//     date: '2024-01-12'
//   },
//   {
//     id: 3,
//     title: t('home.newGames'),
//     description: t('home.slotGamesAdded'),
//     date: '2024-01-10'
//   }
// ];
</script>

<style scoped>
.home-view {
  display: flex;
  flex-direction: column;
  gap: 2rem;
}

/* 欢迎横幅 */
.welcome-banner {
  background: linear-gradient(135deg, #3b82f6, #2563eb);
  border-radius: 0.5rem;
  padding: 2rem;
  color: white;
  text-align: center;
}

.banner-content h1 {
  font-size: 2.5rem;
  margin-bottom: 0.5rem;
}

.banner-content p {
  font-size: 1.2rem;
  margin-bottom: 1.5rem;
  opacity: 0.9;
}

.banner-actions {
  display: flex;
  gap: 1rem;
  justify-content: center;
}

.btn-primary {
  background-color: #000000;
  color: #3b82f6;
  border: none;
  padding: 0.75rem 1.5rem;
  border-radius: 0.375rem;
  font-size: 1rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ease;
}

.btn-primary:hover {
  text-decoration: underline;
  text-underline-offset: 4px;
  transform: none;
  box-shadow: none;
}

.btn-secondary {
  background-color: rgba(255, 255, 255, 0.1);
  color: white;
  border: 1px solid white;
  padding: 0.75rem 1.5rem;
  border-radius: 0.375rem;
  font-size: 1rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ease;
}

.btn-secondary:hover {
  text-decoration: underline solid 2px;
  text-underline-offset: 4px;
  background-color: transparent;
}

/* 快速访问 */
.quick-access {
  margin-top: 1rem;
}

.section-title {
  font-size: 1.5rem;
  font-weight: 600;
  margin-bottom: 1rem;
  color: #e2e8f0;
}

.quick-cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
  gap: 1rem;
}

.quick-card {
  background-color: #000000;
  border: 1px solid #334155;
  border-radius: 0.5rem;
  padding: 1.5rem;
  transition: all 0.2s ease;
  cursor: pointer;
}

.quick-card:hover {
  border-color: #334155;
  transform: none;
  box-shadow: none;
}

.quick-card:hover .quick-card-title {
  text-decoration: underline solid 2px;
  text-underline-offset: 2px;
}

.quick-card-icon {
  font-size: 2rem;
  margin-bottom: 1rem;
}

.quick-card-title {
  font-size: 1.1rem;
  font-weight: 600;
  margin-bottom: 0.5rem;
  color: #e2e8f0;
}

.quick-card-description {
  font-size: 0.9rem;
  color: #94a3b8;
}

/* 最新活动 */
.latest-activities {
  margin-top: 1rem;
}

.activity-list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.activity-item {
  display: flex;
  gap: 1rem;
  background-color: #000000;
  border: 1px solid #334155;
  border-radius: 0.5rem;
  padding: 1rem;
  transition: all 0.2s ease;
}

.activity-item:hover {
  border-color: #334155;
}

.activity-item:hover .activity-content {
  text-decoration: underline solid 2px;
  text-underline-offset: 2px;
}

.activity-icon {
  font-size: 1.5rem;
  align-self: center;
}

.activity-content {
  flex: 1;
}

.activity-title {
  font-size: 1.1rem;
  font-weight: 600;
  margin-bottom: 0.25rem;
  color: #e2e8f0;
}

.activity-description {
  font-size: 0.9rem;
  margin-bottom: 0.5rem;
  color: #94a3b8;
}

.activity-time {
  font-size: 0.8rem;
  color: #64748b;
}
</style>