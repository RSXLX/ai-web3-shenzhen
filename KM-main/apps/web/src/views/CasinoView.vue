<template>
  <div class="casino-view">
    <!-- 页面标题 -->
    <div class="page-header">
      <h1>{{ t('casino.casinoGames') }}</h1>
      <p>{{ t('casino.enjoyGames') }}</p>
    </div>

    <!-- 游戏分类 -->
    <div class="game-categories">
      <div class="category-tabs">
        <button class="category-tab active">{{ t('casino.allGames') }}</button>
        <button class="category-tab">{{ t('casino.slots') }}</button>
        <button class="category-tab">{{ t('casino.tableGames') }}</button>
        <button class="category-tab">{{ t('casino.liveCasino') }}</button>
        <button class="category-tab">{{ t('casino.jackpots') }}</button>
      </div>
    </div>

    <!-- 热门游戏 -->
    <div class="featured-games">
      <h2 class="section-title">{{ t('casino.featuredGames') }}</h2>
      <div class="game-carousel">
        <div class="game-card featured">
          <div class="game-card-info">
            <h3>Mega Fortune</h3>
            <div class="game-card-badge">Jackpot</div>
            <div class="game-card-stats">
              <span>€1,234,567</span>
              <span>96.5%</span>
            </div>
          </div>
        </div>
        <div class="game-card featured">
          <div class="game-card-info">
            <h3>Blackjack Pro</h3>
            <div class="game-card-badge">Table Game</div>
            <div class="game-card-stats">
              <span>Live</span>
              <span>99.5%</span>
            </div>
          </div>
        </div>
        <div class="game-card featured">
          <div class="game-card-info">
            <h3>Roulette Royale</h3>
            <div class="game-card-badge">Live</div>
            <div class="game-card-stats">
              <span>Live</span>
              <span>97.3%</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 游戏列表 -->
    <div class="game-list">
      <h2 class="section-title">{{ t('casino.popularGames') }}</h2>
      <div class="games-grid">
        <div class="game-card">
          <div class="game-card-info">
            <h3>Starburst</h3>
            <div class="game-card-type">Slots</div>
            <div class="game-card-rtp">96.1%</div>
          </div>
        </div>
        <div class="game-card">
          <div class="game-card-info">
            <h3>Baccarat</h3>
            <div class="game-card-type">Table Game</div>
            <div class="game-card-rtp">98.9%</div>
          </div>
        </div>
        <div class="game-card">
          <div class="game-card-info">
            <h3>Gonzo's Quest</h3>
            <div class="game-card-type">Slots</div>
            <div class="game-card-rtp">96.0%</div>
          </div>
        </div>
        <div class="game-card">
          <div class="game-card-info">
            <h3>Poker Texas Hold'em</h3>
            <div class="game-card-type">Table Game</div>
            <div class="game-card-rtp">98.5%</div>
          </div>
        </div>
        <div class="game-card">
          <div class="game-card-info">
            <h3>Book of Dead</h3>
            <div class="game-card-type">Slots</div>
            <div class="game-card-rtp">96.2%</div>
          </div>
        </div>
        <div class="game-card">
          <div class="game-card-info">
            <h3>Crazy Time</h3>
            <div class="game-card-type">Live</div>
            <div class="game-card-rtp">96.08%</div>
          </div>
        </div>
      </div>
    </div>

    <!-- 促销信息 -->
    <div class="promotion-section">
      <div class="promotion-card">
        <div class="promotion-content">
          <h2>{{ t('casino.casinoBonus') }}</h2>
          <p>Get 100% bonus up to €200 + 50 free spins on your first deposit</p>
          <button class="btn-primary">{{ t('casino.claimNow') }}</button>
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

// 模拟数据 - 热门游戏轮播
// const carouselGames = [
//   {
//     id: 1,
//     name: t('casino.megaFortune'),
//     type: t('casino.jackpot'),
//     jackpot: '$1,500,000'
//   },
//   {
//     id: 2,
//     name: t('casino.blackjackPro'),
//     type: t('casino.tableGame'),
//     description: 'Professional Blackjack'
//   },
//   {
//     id: 3,
//     name: t('casino.rouletteRoyale'),
//     type: t('casino.live'),
//     description: 'Live Roulette with real dealers'
//   }
// ];

// 模拟数据 - 游戏列表
// const games = [
//   {
//     id: 1,
//     name: t('casino.starburst'),
//     type: t('casino.slots')
//   },
//   {
//     id: 2,
//     name: t('casino.baccarat'),
//     type: 'Table Games'
//   },
//   {
//     id: 3,
//     name: t('casino.gonzosQuest'),
//     type: t('casino.slots')
//   },
//   {
//     id: 4,
//     name: t('casino.poker'),
//     type: 'Table Games'
//   },
//   {
//     id: 5,
//     name: t('casino.bookOfDead'),
//     type: t('casino.slots')
//   },
//   {
//     id: 6,
//     name: t('casino.crazyTime'),
//     type: 'Live Casino'
//   }
// ];
</script>

<style scoped>
.casino-view {
  display: flex;
  flex-direction: column;
  gap: 2rem;
}

/* 页面标题 */
.page-header {
  text-align: center;
  margin-bottom: 1rem;
}

.page-header h1 {
  font-size: 2.5rem;
  margin-bottom: 0.5rem;
  color: #e2e8f0;
}

.page-header p {
  font-size: 1.1rem;
  color: #94a3b8;
}

/* 游戏分类 */
.game-categories {
  margin-top: 1rem;
}

.category-tabs {
  display: flex;
  gap: 0.5rem;
  overflow-x: auto;
  padding-bottom: 0.5rem;
}

.category-tab {
  background-color: #000000;
  border: 1px solid #334155;
  color: #94a3b8;
  padding: 0.75rem 1.5rem;
  border-radius: 9999px;
  font-size: 0.9rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
  white-space: nowrap;
}

.category-tab:hover {
  color: #e2e8f0;
  text-decoration: underline solid 2px;
  text-underline-offset: 4px;
  border-color: #334155;
}

.category-tab.active {
  background-color: transparent;
  border-color: #334155;
  color: #e2e8f0;
  text-decoration: underline solid 2px;
  text-underline-offset: 4px;
}

/* 热门游戏 */
.featured-games {
  margin-top: 1rem;
}

.section-title {
  font-size: 1.5rem;
  font-weight: 600;
  margin-bottom: 1rem;
  color: #e2e8f0;
}

.game-carousel {
  display: flex;
  gap: 1rem;
  overflow-x: auto;
  padding-bottom: 1rem;
}

.game-card {
  background-color: #000000;
  border: 1px solid #334155;
  border-radius: 0.5rem;
  overflow: hidden;
  transition: all 0.2s ease;
  cursor: pointer;
  min-width: 200px;
}

.game-card:hover {
  border-color: #334155;
  transform: none;
  box-shadow: none;
}

.game-card:hover .game-title {
  text-decoration: underline solid 2px;
  text-underline-offset: 2px;
}

.game-card.featured {
  min-width: 280px;
  display: flex;
}

.game-card-image {
  background-color: #000000;
  height: 120px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 3rem;
}

.game-card.featured .game-card-image {
  width: 120px;
  height: auto;
}

.game-card-info {
  padding: 1rem;
}

.game-card.featured .game-card-info {
  flex: 1;
}

.game-card h3 {
  font-size: 1.1rem;
  font-weight: 600;
  margin-bottom: 0.5rem;
  color: #e2e8f0;
}

.game-card-badge {
  display: inline-block;
  background-color: #10b981;
  color: white;
  padding: 0.25rem 0.5rem;
  border-radius: 9999px;
  font-size: 0.75rem;
  font-weight: 600;
  margin-bottom: 0.5rem;
}

.game-card-stats {
  display: flex;
  justify-content: space-between;
  font-size: 0.8rem;
  color: #94a3b8;
}

.game-card-type {
  font-size: 0.8rem;
  color: #64748b;
  margin-bottom: 0.25rem;
}

.game-card-rtp {
  font-size: 0.8rem;
  color: #10b981;
}

/* 游戏列表 */
.game-list {
  margin-top: 1rem;
}

.games-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 1rem;
}

/* 促销信息 */
.promotion-section {
  margin-top: 2rem;
}

.promotion-card {
  background: linear-gradient(135deg, #10b981, #059669);
  border-radius: 0.5rem;
  padding: 2rem;
  text-align: center;
}

.promotion-content h2 {
  font-size: 1.5rem;
  margin-bottom: 0.5rem;
  color: white;
}

.promotion-content p {
  margin-bottom: 1rem;
  color: rgba(255, 255, 255, 0.9);
}

.btn-primary {
  background-color: #000000;
  color: #10b981;
  border: none;
  padding: 0.75rem 2rem;
  border-radius: 0.375rem;
  font-size: 1rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ease;
}

.btn-primary:hover {
  transform: translateY(-2px);
  box-shadow: 0 10px 20px rgba(0, 0, 0, 0.2);
}
</style>