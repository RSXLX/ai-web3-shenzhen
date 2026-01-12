<template>
  <div class="sport-detail">
    <!-- 返回按钮 -->
    <button class="back-button" @click="goBack">
      <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none"
        stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M19 12H5M12 19l-7-7 7-7" />
      </svg>
      {{ t('common.back') }}
    </button>

    <!-- 模拟控制面板 (测试功能) -->
    <div class="simulation-controls" v-if="matchData.gameId">
      <div class="sim-header">
        <span class="sim-label">⚡ 模拟控制</span>
        <span class="sim-status" v-if="isSimulating">
          <span class="status-dot-active"></span> 运行中
        </span>
      </div>
      <div class="sim-actions">
        <button 
          class="sim-btn start" 
          @click="startSimulation" 
          :disabled="isSimulating"
        >
          ▶ 开始模拟
        </button>
        <button 
          class="sim-btn stop" 
          @click="stopSimulation" 
          :disabled="!isSimulating"
        >
          ⏹ 停止
        </button>
      </div>
    </div>

    <!-- 比赛头部信息 -->
    <div class="match-header-section">
      <!-- 骨架屏 -->
      <div v-if="isLoading" class="match-info skeleton-container">
        <div class="skeleton skeleton-league"></div>
        <div class="match-teams-header">
          <div class="team-header">
            <div class="skeleton skeleton-logo"></div>
            <div class="skeleton skeleton-text"></div>
          </div>
          <div class="score-section">
            <div class="skeleton skeleton-score"></div>
          </div>
          <div class="team-header">
            <div class="skeleton skeleton-logo"></div>
            <div class="skeleton skeleton-text"></div>
          </div>
        </div>
      </div>
      
      <!-- 真实数据 -->
      <div v-else class="match-info">
        <div class="league-info">
          <span class="league-name">{{ matchData.league }}</span>
          <span class="match-status" :class="matchData.status">{{ getStatusText(matchData.status) }}</span>
        </div>
        <div class="match-teams-header">
          <div class="team-header">
            <div class="team-logo-large">
              <img 
                v-if="matchData.homeTeam.short" 
                :src="`https://cdn.nba.com/logos/nba/${homeTeamId}/primary/L/logo.svg`"
                @error="handleLogoError"
                class="team-logo-img"
              />
              <span class="logo-fallback">{{ matchData.homeTeam.short }}</span>
            </div>
            <h2 class="team-name">{{ teamInfo1?.info?.name || matchData.homeTeam.name }}</h2>
          </div>
          <div class="score-section">
            <div class="score">{{ matchData.score.home }} : {{ matchData.score.away }}</div>
            <div class="match-time">{{ matchData.time }}</div>
          </div>
          <div class="team-header">
            <div class="team-logo-large">
              <img 
                v-if="matchData.awayTeam.short" 
                :src="`https://cdn.nba.com/logos/nba/${awayTeamId}/primary/L/logo.svg`"
                @error="handleLogoError"
                class="team-logo-img"
              />
              <span class="logo-fallback">{{ matchData.awayTeam.short }}</span>
            </div>
            <h2 class="team-name">{{ teamInfo2?.info?.name || matchData.awayTeam.name }}</h2>
          </div>
        </div>
      </div>
    </div>

    <!-- 下注面板 + 胜率折线图 -->
    <div class="betting-chart-section">
      <!-- 胜率折线图 -->
      <div class="chart-container">
        <h3 class="panel-title">{{ t('common.winRateTrend') }}</h3>
        <div ref="chartRef" class="chart"></div>
      </div>

      <!-- 下注面板 -->
      <div class="betting-panel" :class="{ 'is-betting': isBetting, 'is-finished': isMatchFinished }">
        
        <!-- =============== 赛后结果面板 =============== -->
        <template v-if="isMatchFinished">
          <div class="match-result-panel">
            <div class="result-header">
              <span class="result-badge">🏆 比赛已结束</span>
            </div>
            
            <!-- 最终比分 -->
            <div class="final-score-display">
              <div class="team-score" :class="{ winner: matchData.score.home > matchData.score.away }">
                <span class="team-name">{{ matchData.homeTeam.name }}</span>
                <span class="score">{{ matchData.score.home }}</span>
              </div>
              <span class="score-divider">:</span>
              <div class="team-score" :class="{ winner: matchData.score.away > matchData.score.home }">
                <span class="score">{{ matchData.score.away }}</span>
                <span class="team-name">{{ matchData.awayTeam.name }}</span>
              </div>
            </div>

            <!-- 获胜方 -->
            <div class="winner-display">
              <span v-if="matchData.score.home > matchData.score.away" class="winner-text">
                🎉 {{ matchData.homeTeam.name }} 获胜
              </span>
              <span v-else-if="matchData.score.away > matchData.score.home" class="winner-text">
                🎉 {{ matchData.awayTeam.name }} 获胜
              </span>
              <span v-else class="winner-text">🤝 平局</span>
            </div>

            <!-- 最终赔率 -->
            <div class="final-odds">
              <div class="odds-item" :class="{ 'odds-winner': matchData.score.home > matchData.score.away }">
                <span class="odds-label">{{ matchData.homeTeam.name }}</span>
                <span class="odds-value">{{ matchData.odds.home.toFixed(2) }}</span>
              </div>
              <div class="odds-item" :class="{ 'odds-winner': matchData.score.away > matchData.score.home }">
                <span class="odds-label">{{ matchData.awayTeam.name }}</span>
                <span class="odds-value">{{ matchData.odds.away.toFixed(2) }}</span>
              </div>
            </div>

            <!-- 用户订单摘要 -->
            <div v-if="userOrders.length > 0" class="orders-summary">
              <h4>📊 我的下注结果</h4>
              <div class="summary-stats">
                <div class="stat-item">
                  <span class="stat-label">总下注</span>
                  <span class="stat-value">{{ userOrders.reduce((sum, o) => sum + o.amount, 0).toFixed(2) }} KMARK</span>
                </div>
                <div class="stat-item">
                  <span class="stat-label">获胜订单</span>
                  <span class="stat-value win">{{ userOrders.filter(o => o.result === 'win').length }} 笔</span>
                </div>
                <div class="stat-item">
                  <span class="stat-label">可领取</span>
                  <span class="stat-value payout">{{ userOrders.filter(o => o.result === 'win' && !o.claimed).reduce((sum, o) => sum + o.payout, 0).toFixed(2) }} KMARK</span>
                </div>
              </div>
            </div>

            <!-- 余额显示 -->
            <div class="balance-display" v-if="userStore.isLoggedIn">
              <span class="balance-label">💰 当前余额:</span>
              <span class="balance-value">{{ kmarkBalance.toFixed(2) }} KMARK</span>
              <button class="refresh-btn" @click="fetchKmarkBalance" :disabled="isLoadingBalance">
                {{ isLoadingBalance ? '...' : '↻' }}
              </button>
            </div>
          </div>
        </template>

        <!-- =============== 赛前/赛中下注面板 =============== -->
        <template v-else>
          <h3 class="panel-title">{{ t('common.bettingPanel') }}</h3>

          <!-- 余额显示 -->
          <div class="balance-display" v-if="userStore.isLoggedIn">
            <span class="balance-label">💰 余额:</span>
            <span class="balance-value">{{ kmarkBalance.toFixed(2) }} KMARK</span>
            <button class="refresh-btn" @click="fetchKmarkBalance" :disabled="isLoadingBalance">
              {{ isLoadingBalance ? '...' : '↻' }}
            </button>
          </div>

          <!-- 连接状态指示器 -->
          <div class="connection-status" :class="sseConnectionStatus">
            <span class="status-dot"></span>
            <span class="status-text">{{ 
              sseConnectionStatus === 'connected' ? '实时更新' :
              sseConnectionStatus === 'connecting' ? '连接中...' :
              sseConnectionStatus === 'reconnecting' ? '重连中...' :
              '已断开'
            }}</span>
          </div>

          <div class="odds-display">
            <div 
              class="odd-item" 
              :class="{ 
                'selected': selectedOption === 1,
                'odds-up': oddsChange.home > 0,
                'odds-down': oddsChange.home < 0
              }"
              @click="!isBetting && (selectedOption = 1)"
            >
              <span class="odd-label">{{ matchData.homeTeam.name }}</span>
              <span class="odd-value">{{ matchData.odds.home.toFixed(2) }}</span>
              <span v-if="oddsChange.home !== 0" class="odds-indicator">
                {{ oddsChange.home > 0 ? '▲' : '▼' }}
              </span>
            </div>
            <div class="odd-item disabled">
              <span class="odd-label">{{ t('common.draw') }}</span>
              <span class="odd-value">{{ matchData.odds.draw }}</span>
            </div>
            <div 
              class="odd-item" 
              :class="{ 
                'selected': selectedOption === 2,
                'odds-up': oddsChange.away > 0,
                'odds-down': oddsChange.away < 0
              }"
              @click="!isBetting && (selectedOption = 2)"
            >
              <span class="odd-label">{{ matchData.awayTeam.name }}</span>
              <span class="odd-value">{{ matchData.odds.away.toFixed(2) }}</span>
              <span v-if="oddsChange.away !== 0" class="odds-indicator">
                {{ oddsChange.away > 0 ? '▲' : '▼' }}
              </span>
            </div>
          </div>

          <!-- 订单类型切换 -->
          <div class="order-type-section">
            <div class="order-type-tabs">
              <button 
                class="type-tab" 
                :class="{ active: orderType === 'market' }"
                @click="orderType = 'market'"
                :disabled="isBetting"
              >市价单</button>
              <button 
                class="type-tab" 
                :class="{ active: orderType === 'limit' }"
                @click="orderType = 'limit'"
                :disabled="isBetting"
              >限价单</button>
            </div>
          </div>

          <!-- 限价单目标赔率 -->
          <div v-if="orderType === 'limit'" class="limit-odds-section">
            <label class="input-label">目标赔率</label>
            <input 
              v-model.number="limitOdds" 
              type="number" 
              step="0.01"
              min="1.01"
              class="bet-input"
              placeholder="输入目标赔率"
              :disabled="isBetting"
            />
            <div class="limit-hint">当赔率达到 {{ limitOdds.toFixed(2) }} 时自动下注</div>
          </div>

          <div class="bet-amount-section">
            <label class="input-label">{{ t('common.betAmount') }}</label>
            <input 
              v-model="betAmount" 
              type="number" 
              class="bet-input" 
              :placeholder="t('common.enterAmount')"
              :disabled="isBetting"
              :max="kmarkBalance"
            />
            <div v-if="betAmount > kmarkBalance" class="amount-warning">
              ⚠️ 超过可用余额
            </div>
          </div>

          <div class="leverage-section">
            <label class="input-label">{{ t('common.leverage') }}: {{ leverage }}x</label>
            <input v-model="leverage" type="range" min="1" max="10" step="0.5" class="leverage-slider" :disabled="isBetting" />
            <div class="leverage-marks">
              <span>1x</span>
              <span>5x</span>
              <span>10x</span>
            </div>
            <!-- 实际投入显示 -->
            <div class="actual-invest">
              实际投入: <strong>{{ (betAmount * leverage).toFixed(2) }} KMARK</strong>
            </div>
          </div>

          <div class="potential-profit">
            <span>{{ t('common.potentialProfit') }}:</span>
            <span class="profit-amount">${{ calculateProfit() }}</span>
          </div>

          <!-- 下注进度指示器 -->
          <div v-if="isBetting" class="betting-progress">
            <div class="progress-step" :class="{ active: bettingStep >= 1, done: bettingStep > 1 }">
              <span class="step-icon">1</span>
              <span class="step-text">获取签名</span>
            </div>
            <div class="progress-step" :class="{ active: bettingStep >= 2, done: bettingStep > 2 }">
              <span class="step-icon">2</span>
              <span class="step-text">钱包签名</span>
            </div>
            <div class="progress-step" :class="{ active: bettingStep >= 3, done: bettingStep > 3 }">
              <span class="step-icon">3</span>
              <span class="step-text">提交订单</span>
            </div>
          </div>

          <div class="action-buttons">
            <button 
              class="btn-confirm" 
              @click="confirmBet"
              :disabled="isBetting || betAmount <= 0 || betAmount * leverage > kmarkBalance"
            >
              <span v-if="isBetting" class="btn-loading">
                <span class="spinner"></span>
                {{ bettingStatus }}
              </span>
              <span v-else>{{ orderType === 'limit' ? '提交限价单' : t('common.confirmBet') }}</span>
            </button>
            <button class="btn-close" @click="closePosition" :disabled="isBetting">{{ t('common.closePosition') }}</button>
          </div>
        </template>
      </div>
    </div>

    <!-- 球队详情模块 -->
    <div class="team-details-section">
      <div class="team-detail-card">
        <h3 class="section-title">{{ matchData.homeTeam.name }} ({{ t('common.home') }})</h3>

        <!-- 暂时隐藏硬编码数据，待 API 完善后启用
        <div class="team-info-grid">
          <div class="info-item">
            <span class="info-label">{{ t('common.ranking') }}:</span>
            <span class="info-value">{{ matchData.homeTeam.ranking }}</span>
          </div>
          <div class="info-item">
            <span class="info-label">{{ t('common.recentForm') }}:</span>
            <span class="info-value">{{ matchData.homeTeam.form }}</span>
          </div>
          <div class="info-item">
            <span class="info-label">{{ t('common.goalsScored') }}:</span>
            <span class="info-value">{{ matchData.homeTeam.goalsScored }}</span>
          </div>
          <div class="info-item">
            <span class="info-label">{{ t('common.goalsConceded') }}:</span>
            <span class="info-value">{{ matchData.homeTeam.goalsConceded }}</span>
          </div>
        </div>
        -->

        <h4 class="subsection-title">{{ t('common.lineup') }}</h4>
        <div class="lineup-grid">
          <div v-for="player in teamInfo1?.players || []" :key="player.id" class="player-card"
            @click="openPlayerModal(player, teamInfo1?.info?.name)">
            <div class="player-avatar-small" style="position: relative; overflow: hidden;">
              {{ player.name.charAt(0) }}
              <img :src="`https://cdn.nba.com/headshots/nba/latest/1040x760/${player.id}.png`"
                @error="(e) => (e.target as HTMLElement).style.display = 'none'"
                style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; object-fit: cover;" />
            </div>
            <div class="player-number">{{ player.number }}</div>
            <div class="player-name">{{ player.name }}</div>
            <div class="player-position">{{ player.position }}</div>
          </div>
        </div>
        <!-- 
        <h4 class="subsection-title">{{ t('common.playerStats') }}</h4>
        <div class="stats-table">
          <div class="stats-row stats-header">
            <span>{{ t('common.player') }}</span>
            <span>{{ t('common.goals') }}</span>
            <span>{{ t('common.assists') }}</span>
            <span>{{ t('common.rebounds') }}</span>
            <span>{{ t('common.rating') }}</span>
          </div>
          <div v-for="player in matchData.homeTeam.lineup" :key="player.id" class="stats-row">
            <span>{{ player.name }}</span>
            <span>{{ player.goals || 0 }}</span>
            <span>{{ player.assists || 0 }}</span>
            <span>{{ player.rebounds || 0 }}</span>
            <span class="rating">{{ player.rating || 'N/A' }}</span>
          </div>
        </div> -->
      </div>

      <div class="team-detail-card">
        <h3 class="section-title">{{ matchData.awayTeam.name }} ({{ t('common.away') }})</h3>

        <!-- 暂时隐藏硬编码数据
        <div class="team-info-grid">
          <div class="info-item">
            <span class="info-label">{{ t('common.ranking') }}:</span>
            <span class="info-value">{{ matchData.awayTeam.ranking }}</span>
          </div>
          <div class="info-item">
            <span class="info-label">{{ t('common.recentForm') }}:</span>
            <span class="info-value">{{ matchData.awayTeam.form }}</span>
          </div>
          <div class="info-item">
            <span class="info-label">{{ t('common.goalsScored') }}:</span>
            <span class="info-value">{{ matchData.awayTeam.goalsScored }}</span>
          </div>
          <div class="info-item">
            <span class="info-label">{{ t('common.goalsConceded') }}:</span>
            <span class="info-value">{{ matchData.awayTeam.goalsConceded }}</span>
          </div>
        </div>
        -->

        <h4 class="subsection-title">{{ t('common.lineup') }}</h4>
        <div class="lineup-grid">
          <div v-for="player in teamInfo2?.players || []" :key="player.id" class="player-card"
            @click="openPlayerModal(player, teamInfo2?.info?.name)">
            <div class="player-avatar-small" style="position: relative; overflow: hidden;">
              {{ player.name.charAt(0) }}
              <img :src="`https://cdn.nba.com/headshots/nba/latest/1040x760/${player.id}.png`"
                @error="(e) => (e.target as HTMLElement).style.display = 'none'"
                style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; object-fit: cover;" />
            </div>
            <div class="player-number">{{ player.number }}</div>
            <div class="player-name">{{ player.name }}</div>
            <div class="player-position">{{ player.position }}</div>
          </div>
        </div>

        <!-- <h4 class="subsection-title">{{ t('common.playerStats') }}</h4>
        <div class="stats-table">
          <div class="stats-row stats-header">
            <span>{{ t('common.player') }}</span>
            <span>{{ t('common.goals') }}</span>
            <span>{{ t('common.assists') }}</span>
            <span>{{ t('common.rebounds') }}</span>
            <span>{{ t('common.rating') }}</span>
          </div>
          <div v-for="player in matchData.awayTeam.lineup" :key="player.id" class="stats-row">
            <span>{{ player.name }}</span>
            <span>{{ player.goals || 0 }}</span>
            <span>{{ player.assists || 0 }}</span>
            <span>{{ player.rebounds || 0 }}</span>
            <span class="rating">{{ player.rating || 'N/A' }}</span>
          </div>
        </div> -->
      </div>
    </div>

    <!-- 对阵信息模块（可折叠） -->
    <details class="matchup-section-collapse">
      <summary class="collapse-header">
        <span>📊 历史对阵</span>
        <span class="collapse-icon">▼</span>
      </summary>
      <div class="matchup-section">
        <div class="history-matches">
          <h4 class="subsection-title">{{ matchData.homeTeam.name }} 近期战绩</h4>
          <div class="match-list">
            <div v-for="match in historicalMatch1?.data || []" :key="match.id" class="history-match-card"
              @click="openMatchModal(match)">
              <div class="match-date">{{ match.PTS }}</div>
              <div class="match-result">
                <span>{{ match.MATCHUP }}</span>
                <span class="score-text">{{ match.score }}</span>
              </div>
              <div class="match-league-small">{{ match.league }}</div>
            </div>
          </div>
        </div>

        <div class="future-matches">
          <h4 class="subsection-title">{{ matchData.awayTeam.name }} 近期战绩</h4>
          <div class="match-list">
            <div v-for="match in historicalMatch2?.data || []" :key="match.id" class="future-match-card"
              @click="openMatchModal(match)">
              <div class="match-date">{{ match.PTS }}</div>
              <div class="match-teams">
                <span>{{ match.MATCHUP }}</span>
              </div>
              <div class="match-league-small">{{ match.league }}</div>
            </div>
          </div>
        </div>
      </div>
    </details>

    <!-- 我的挂单模块 -->
    <div class="limit-orders-section" v-if="pendingLimitOrders.length > 0 && !isMatchFinished">
      <h3 class="section-title">📋 我的挂单</h3>
      <div class="limit-orders-list">
        <div v-for="order in pendingLimitOrders" :key="order.id" class="limit-order-card">
          <div class="limit-order-header">
            <span class="order-team">{{ order.type }}</span>
            <span class="order-status pending">挂单中</span>
          </div>
          <div class="limit-order-body">
            <div class="odds-compare">
              <div class="target-odds">
                <span class="label">目标赔率</span>
                <span class="value">{{ order.limitOdds?.toFixed(2) || '--' }}</span>
              </div>
              <div class="odds-arrow">→</div>
              <div class="current-odds">
                <span class="label">当前赔率</span>
                <span class="value">{{ matchData.odds.home.toFixed(2) }}</span>
              </div>
            </div>
            <div class="order-amount">
              <span>金额:</span>
              <strong>{{ order.amount }} KMARK</strong>
            </div>
            <div class="order-progress">
              <div class="progress-bar" :style="{ width: calculateLimitOrderProgress(order) + '%' }"></div>
            </div>
            <div class="progress-text">
              距离目标: {{ calculateOddsDistance(order) }}
            </div>
          </div>
          <div class="limit-order-footer">
            <span class="order-time">{{ order.time }}</span>
            <button 
              class="btn-cancel-order"
              :disabled="cancellingOrderId === order.id"
              @click="handleCancelLimitOrder(order.id)"
            >
              <span v-if="cancellingOrderId === order.id">取消中...</span>
              <span v-else>取消挂单</span>
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- 我的预测模块 -->
    <div class="my-predictions-section">
      <h3 class="section-title">{{ t('common.myPredictions') }}</h3>
      <div v-if="userOrders.length > 0" class="predictions-list">
        <div v-for="order in userOrders" :key="order.id" class="prediction-card" :class="{ 'order-win': order.result === 'win', 'order-lose': order.result === 'lose' }">
          <div class="prediction-header">
            <span class="prediction-type">{{ order.type }}</span>
            <span class="prediction-status" :class="order.status">{{ order.status }}</span>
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
            
            <!-- 赛前/赛中显示取消按钮（仅限placed状态） -->
            <button 
              v-if="!isMatchFinished && order.status === 'placed'"
              class="btn-cancel"
              :disabled="cancellingOrderId === order.id"
              @click="handleCancelOrder(order)"
            >
              <span v-if="cancellingOrderId === order.id">取消中...</span>
              <span v-else>❌ 取消订单</span>
            </button>
            
            <!-- 平仓按钮（仅限placed状态） -->
            <button 
              v-if="order.status === 'placed'"
              class="btn-cashout"
              @click="handleCashOutOrder(order)"
            >
              💹 平仓
            </button>
            
            <!-- 赛后获胜订单显示领取按钮 -->
            <button 
              v-if="isMatchFinished && order.result === 'win' && !order.claimed"
              class="btn-claim"
              :disabled="claimingOrderId === order.id"
              @click="handleClaimOrder(order.id)"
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

    <!-- 球员详情模态框 -->
    <div v-if="showPlayerModal" class="modal-overlay" @click.self="closePlayerModal">
      <div class="player-modal">
        <button class="modal-close-btn" @click="closePlayerModal">×</button>
        <div class="player-modal-content">
          <div class="player-avatar">
            <div class="avatar-circle" style="position: relative; overflow: hidden;">
              {{ selectedPlayer?.name?.charAt(0) }}
              <img v-if="selectedPlayer?.id"
                :src="`https://cdn.nba.com/headshots/nba/latest/1040x760/${selectedPlayer.id}.png`"
                @error="(e) => (e.target as HTMLElement).style.display = 'none'"
                style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; object-fit: cover;" />
            </div>
          </div>
          <h2 class="player-modal-name">{{ selectedPlayer?.name }}</h2>
          <div class="player-modal-team">{{ selectedPlayerTeam }}</div>

          <div class="player-details-grid">
            <div class="detail-item">
              <span class="detail-label">{{ t('common.age') }}</span>
              <span class="detail-value">{{ selectedPlayer?.age }}</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">{{ t('common.nationality') }}</span>
              <span class="detail-value">{{ selectedPlayer?.nationality }}</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">{{ t('common.position') }}</span>
              <span class="detail-value">{{ selectedPlayer?.position }}</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">{{ t('common.height') }}</span>
              <span class="detail-value">{{ selectedPlayer?.height }}</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">{{ t('common.weight') }}</span>
              <span class="detail-value">{{ selectedPlayer?.weight }}</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">{{ t('common.number') }}</span>
              <span class="detail-value">#{{ selectedPlayer?.number }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>


  <!-- 比赛详情模态框 -->
  <div v-if="showMatchModal" class="modal-overlay" @click.self="closeMatchModal">
    <div class="match-modal">
      <button class="modal-close-btn" @click="closeMatchModal">×</button>
      <div class="match-modal-header">
        <h2 class="match-modal-title">{{ selectedMatch?.MATCHUP }}</h2>
        <div class="match-modal-subtitle">
          <span>{{ selectedMatch?.GAME_DATE }}</span>
          <span class="match-wl" :class="selectedMatch?.WL === 'W' ? 'win' : 'loss'">{{ selectedMatch?.WL }}</span>
        </div>
      </div>

      <div class="match-stats-scroll">
        <div class="match-stats-grid">
          <div class="stat-group">
            <h3 class="stat-group-title">{{ t('common.general') }}</h3>
            <div class="stat-item"><span class="label">Season ID</span><span class="value">{{ selectedMatch?.SEASON_ID
                }}</span></div>
            <div class="stat-item"><span class="label">Game ID</span><span class="value">{{ selectedMatch?.Game_ID
                }}</span></div>
            <div class="stat-item"><span class="label">Team ID</span><span class="value">{{ selectedMatch?.Team_ID
                }}</span></div>
            <div class="stat-item"><span class="label">MIN</span><span class="value">{{ selectedMatch?.MIN }}</span>
            </div>
            <div class="stat-item"><span class="label">PTS</span><span class="value highlight">{{ selectedMatch?.PTS
                }}</span></div>
            <div class="stat-item"><span class="label">+/-</span><span class="value">{{ selectedMatch?.PLUS_MINUS
                }}</span></div>
          </div>

          <div class="stat-group">
            <h3 class="stat-group-title">{{ t('common.shooting') }}</h3>
            <div class="stat-item"><span class="label">FGM</span><span class="value">{{ selectedMatch?.FGM }}</span>
            </div>
            <div class="stat-item"><span class="label">FGA</span><span class="value">{{ selectedMatch?.FGA }}</span>
            </div>
            <div class="stat-item"><span class="label">FG%</span><span class="value">{{ (selectedMatch?.FG_PCT *
              100).toFixed(1) }}%</span></div>
            <div class="stat-item"><span class="label">3PM</span><span class="value">{{ selectedMatch?.FG3M }}</span>
            </div>
            <div class="stat-item"><span class="label">3PA</span><span class="value">{{ selectedMatch?.FG3A }}</span>
            </div>
            <div class="stat-item"><span class="label">3P%</span><span class="value">{{ (selectedMatch?.FG3_PCT *
              100).toFixed(1) }}%</span></div>
            <div class="stat-item"><span class="label">FTM</span><span class="value">{{ selectedMatch?.FTM }}</span>
            </div>
            <div class="stat-item"><span class="label">FTA</span><span class="value">{{ selectedMatch?.FTA }}</span>
            </div>
            <div class="stat-item"><span class="label">FT%</span><span class="value">{{ (selectedMatch?.FT_PCT *
              100).toFixed(1) }}%</span></div>
          </div>

          <div class="stat-group">
            <h3 class="stat-group-title">{{ t('common.other') }}</h3>
            <div class="stat-item"><span class="label">OREB</span><span class="value">{{ selectedMatch?.OREB }}</span>
            </div>
            <div class="stat-item"><span class="label">DREB</span><span class="value">{{ selectedMatch?.DREB }}</span>
            </div>
            <div class="stat-item"><span class="label">REB</span><span class="value">{{ selectedMatch?.REB }}</span>
            </div>
            <div class="stat-item"><span class="label">AST</span><span class="value">{{ selectedMatch?.AST }}</span>
            </div>
            <div class="stat-item"><span class="label">STL</span><span class="value">{{ selectedMatch?.STL }}</span>
            </div>
            <div class="stat-item"><span class="label">BLK</span><span class="value">{{ selectedMatch?.BLK }}</span>
            </div>
            <div class="stat-item"><span class="label">TOV</span><span class="value">{{ selectedMatch?.TOV }}</span>
            </div>
            <div class="stat-item"><span class="label">PF</span><span class="value">{{ selectedMatch?.PF }}</span>
            </div>
            <div class="stat-item"><span class="label">Video</span><span class="value">{{
              selectedMatch?.VIDEO_AVAILABLE ? 'Yes' : 'No' }}</span></div>
          </div>
        </div>
      </div>
    </div>
  </div>

</template>

<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import * as echarts from 'echarts';

const { t } = useI18n();
const router = useRouter();

// 返回上一页
const goBack = () => {
  router.back();
};

// 球员模态框
const showPlayerModal = ref(false);
const selectedPlayer = ref<any>(null);
const selectedPlayerTeam = ref('');

const openPlayerModal = (player: any, teamName: string) => {
  selectedPlayer.value = player;
  selectedPlayerTeam.value = teamName;
  showPlayerModal.value = true;
};

const closePlayerModal = () => {
  showPlayerModal.value = false;
  selectedPlayer.value = null;
  selectedPlayerTeam.value = '';
};

// 比赛详情模态框
const showMatchModal = ref(false);
const selectedMatch = ref<any>(null);

const openMatchModal = (match: any) => {
  selectedMatch.value = match;
  showMatchModal.value = true;
};

const closeMatchModal = () => {
  showMatchModal.value = false;
  selectedMatch.value = null;
};

// 图表引用
const chartRef = ref<HTMLElement | null>(null);
const chartInstance = ref<any>(null);  // ECharts 实例引用
const MAX_CHART_POINTS = 100;  // 图表最大数据点数

// 下注数据
const betAmount = ref(100);
const leverage = ref(1);
const selectedOption = ref<1 | 2>(1);  // 1=主队, 2=客队
const isBetting = ref(false);          // 下注中状态
const bettingStatus = ref('');         // 下注状态文本

// KMARK 余额
const kmarkBalance = ref(0);
const isLoadingBalance = ref(false);

// 赔率变化追踪
const oddsChange = ref({ home: 0, away: 0 });

// 处理 Logo 加载失败
function handleLogoError(e: Event) {
  const img = e.target as HTMLImageElement;
  img.style.display = 'none';
}

// 限价单相关
const orderType = ref<'market' | 'limit'>('market');  // 订单类型
const limitOdds = ref(2.0);                           // 限价单目标赔率

// 比赛阶段计算属性
const isMatchFinished = computed(() => 
  matchData.value.status === 'finished' || 
  matchData.value.status === 'final'
);
const isMatchLive = computed(() => matchData.value.status === 'live');
const isMatchPre = computed(() => 
  matchData.value.status === 'upcoming' || 
  matchData.value.status === 'pre'
);

// 下注进度步骤
const bettingStep = ref(0);  // 0=未开始, 1=获取签名, 2=钱包签名, 3=提交订单, 4=完成

// 获取 KMARK 余额
async function fetchKmarkBalance() {
  if (!userStore.walletAddress) return;
  
  isLoadingBalance.value = true;
  try {
    const response = await fetch(`/api/v1/wallets/${userStore.walletAddress}/kmark_balance`);
    const result = await response.json();
    if (result.success && result.data) {
      kmarkBalance.value = parseFloat(result.data.amount) || 0;
    }
  } catch (error) {
    console.error('获取余额失败:', error);
  } finally {
    isLoadingBalance.value = false;
  }
}

// 用户订单（我的预测）
const userOrders = ref<Array<{
  id: number;
  type: string;
  status: string;
  result: string | null;      // 订单结果: win / lose / null
  amount: number;
  odds: number;
  leverage: number;
  potentialProfit: number;
  payout: number;             // 可领取金额
  claimed: boolean;           // 是否已领取
  claimId: number | null;     // 领取记录 ID
  time: string;
  orderType?: string;         // 订单类型: market / limit
  limitOdds?: number;         // 限价单目标赔率
  filledAt?: string | null;   // 限价单成交时间
  option?: number;            // 选项: 1=主队, 2=客队
}>>([]);

// 领取中的订单 ID
const claimingOrderId = ref<number | null>(null);

// 取消中的订单 ID
const cancellingOrderId = ref<number | null>(null);

// 挂单中的限价单（从 userOrders 中过滤）
const pendingLimitOrders = computed(() => {
  return userOrders.value.filter(order => 
    order.orderType === 'limit' && order.status === 'placed' && !order.filledAt
  );
});

// 计算限价单距离目标的进度
function calculateLimitOrderProgress(order: any): number {
  if (!order.limitOdds) return 0;
  const currentOdds = order.option === 1 ? matchData.value.odds.home : matchData.value.odds.away;
  const target = order.limitOdds;
  // 假设起始赔率为下单时赔率的 50%
  const startOdds = order.odds * 0.5;
  const range = target - startOdds;
  if (range <= 0) return 100;
  const progress = ((currentOdds - startOdds) / range) * 100;
  return Math.min(100, Math.max(0, progress));
}

// 计算距离目标赔率的差值
function calculateOddsDistance(order: any): string {
  if (!order.limitOdds) return '--';
  const currentOdds = order.option === 1 ? matchData.value.odds.home : matchData.value.odds.away;
  const diff = order.limitOdds - currentOdds;
  if (diff <= 0) return '已达标';
  return `${diff.toFixed(2)}`;
}

// 取消限价单
async function handleCancelLimitOrder(orderId: number) {
  if (!userStore.walletAddress) {
    ElMessage.warning('请先连接钱包');
    return;
  }
  
  cancellingOrderId.value = orderId;
  
  try {
    const response = await fetch(`/api/v1/orders/${orderId}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
    });
    
    const result = await response.json();
    
    if (result.success) {
      ElMessage.success('限价单已取消');
      // 刷新订单列表
      await fetchUserOrders(realMarketId.value);
      // 刷新余额（退款已到账）
      await fetchKmarkBalance();
    } else {
      ElMessage.error(result.message || '取消失败');
    }
  } catch (error: any) {
    console.error('取消限价单失败:', error);
    ElMessage.error(`取消失败: ${error.message || '未知错误'}`);
  } finally {
  cancellingOrderId.value = null;
  }
}

// 取消市价订单（带确认对话框）
async function handleCancelOrder(order: { id: number; amount: number; type: string }) {
  if (!userStore.walletAddress) {
    ElMessage.warning('请先连接钱包');
    return;
  }
  
  try {
    // 确认对话框
    await ElMessageBox.confirm(
      `确定要取消这笔订单吗？\n\n下注选项: ${order.type}\n下注金额: ${order.amount} KMARK\n\n取消后金额将退还到您的账户。`,
      '取消订单确认',
      {
        confirmButtonText: '确认取消',
        cancelButtonText: '保留订单',
        type: 'warning',
      }
    );
    
    cancellingOrderId.value = order.id;
    
    // 调用取消API
    const result = await cancelOrder(order.id, userStore.walletAddress, userStore.token || undefined);
    
    ElMessage.success(`订单已取消，${result.close_price || order.amount} KMARK 已退还`);
    // 刷新订单列表
    await fetchUserOrders(realMarketId.value);
    // 刷新余额
    await fetchKmarkBalance();
  } catch (error: any) {
    if (error === 'cancel') {
      // 用户点击了"保留订单"
      return;
    }
    console.error('取消订单失败:', error);
    ElMessage.error(`取消失败: ${error.message || '未知错误'}`);
  } finally {
    cancellingOrderId.value = null;
  }
}

// 平仓指定订单（带对话框）
async function handleCashOutOrder(order: { id: number; amount: number; type: string; leverage: number }) {
  if (!userStore.walletAddress) {
    ElMessage.warning('请先连接钱包');
    return;
  }

  try {
    // 1. 获取平仓报价
    ElMessage.info('正在获取平仓报价...');
    const quote = await getCashOutQuote(order.id, userStore.walletAddress);

    // 2. 构建确认对话框内容
    const profitClass = quote.profit >= 0 ? 'color: #22c55e' : 'color: #ef4444';
    const profitSign = quote.profit >= 0 ? '+' : '';

    const confirmHtml = `
      <div style="text-align: left; line-height: 1.8;">
        <div><strong>订单信息</strong></div>
        <div>• 下注选项: ${order.type}</div>
        <div>• 下注金额: ${order.amount} KMARK</div>
        <div>• 杠杆: ${quote.leverage}x</div>
        <div>• 保证金: ${quote.margin.toFixed(2)} KMARK</div>
        <hr style="margin: 10px 0; border-color: #333;">
        <div><strong>平仓报价</strong></div>
        <div>• 入场赔率: @ ${quote.entry_odds.toFixed(4)}</div>
        <div>• 当前赔率: @ ${quote.current_odds.toFixed(4)}</div>
        <div style="${profitClass}"><strong>• 平仓可得: ${quote.cash_out_value.toFixed(2)} KMARK</strong></div>
        <div style="${profitClass}">• 盈亏: ${profitSign}${quote.profit.toFixed(2)} KMARK (${profitSign}${(quote.profit_rate * 100).toFixed(1)}%)</div>
        <div>• 手续费: ${quote.fee_amount.toFixed(2)} KMARK (${(quote.fee_rate * 100)}%)</div>
      </div>
    `;

    // 3. 等待用户确认
    await ElMessageBox.confirm(confirmHtml, '确认平仓', {
      dangerouslyUseHTMLString: true,
      confirmButtonText: '确认平仓',
      cancelButtonText: '取消',
      type: 'warning',
    });

    // 4. 执行平仓
    ElMessage.info('正在执行平仓...');
    const result = await executeCashOut(
      order.id,
      userStore.walletAddress,
      quote.cash_out_value,
      100, // 默认1%滑点
      userStore.token || undefined
    );

    const resultProfitSign = result.profit >= 0 ? '+' : '';
    ElMessage.success(`平仓成功！获得 ${result.cash_out_value.toFixed(2)} KMARK (${resultProfitSign}${result.profit.toFixed(2)})`);

    // 5. 刷新数据
    await fetchUserOrders(realMarketId.value);
    await fetchKmarkBalance();

  } catch (error: any) {
    if (error === 'cancel') return;
    console.error('平仓失败:', error);
    ElMessage.error(`平仓失败: ${error.message || '未知错误'}`);
  }
}

// 获取用户在当前比赛的订单
async function fetchUserOrders(marketId: string) {
  if (!userStore.walletAddress) return;
  
  try {
    const response = await fetch(`/api/v1/users/${userStore.walletAddress}/orders`);
    const result = await response.json();
    
    if (result.success && result.data) {
      console.log('[fetchUserOrders] marketId参数:', marketId);
      console.log('[fetchUserOrders] 所有订单:', result.data.map((o: any) => ({
        id: o.id,
        market_id: o.market_id,
        fixture_id: o.fixture_id,
        api_match_id: o.api_match_id
      })));
      
      // 过滤当前比赛的订单 (使用 fixture_id 匹配业务ID)
      const orders = result.data.filter((o: any) => 
        String(o.fixture_id) === marketId || 
        String(o.market_id) === marketId || 
        String(o.api_match_id) === marketId
      );
      
      console.log('[fetchUserOrders] 过滤后订单数:', orders.length);
      
      userOrders.value = orders.map((o: any) => {
        const amount = parseFloat(o.amount) || 0;
        const odds = parseFloat(o.odds) || 1;
        const profit = amount * odds - amount;
        const isSettled = o.status === 'settled';
        const closePnl = o.close_pnl ? parseFloat(o.close_pnl) : null;
        const isWin = isSettled && closePnl !== null && closePnl > 0;
        
        // 状态显示映射
        const statusMap: Record<string, { label: string; color: string; icon: string }> = {
          pending: { label: '待成交', color: '#FFA500', icon: '⏳' },
          placed: { label: '进行中', color: '#22C55E', icon: '🟢' },
          cancelled: { label: '已取消', color: '#9CA3AF', icon: '⊘' },
          settled: isWin ? { label: '已结算-胜利', color: '#22C55E', icon: '✅' } 
                         : { label: '已结算-失败', color: '#EF4444', icon: '❌' },
          liquidated: { label: '已强平', color: '#F97316', icon: '⚡' },
          expired: { label: '已过期', color: '#9CA3AF', icon: '⏰' }
        };
        
        const statusInfo = statusMap[o.status] || { label: o.status, color: '#9CA3AF', icon: '?' };
        
        return {
          // 订单标识
          id: o.id,
          orderId: o.order_id,
          fixtureId: o.fixture_id,
          
          // 下单方向
          option: o.option,
          optionLabel: o.option === 0 ? '主队' : '客队',
          betTeamName: o.option === 0 ? matchData.value.homeTeam.name : matchData.value.awayTeam.name,
          type: o.option === 0 ? matchData.value.homeTeam.name : matchData.value.awayTeam.name,
          
          // 金额
          amount: amount,
          odds: odds,
          oddsDisplay: `@ ${odds.toFixed(2)}`,
          leverage: o.leverage || 1,
          
          // 订单类型
          orderType: o.order_type || 'market',
          orderTypeLabel: o.order_type === 'limit' ? '限价单' : '市价单',
          limitOdds: o.limit_odds ? parseFloat(o.limit_odds) : undefined,
          filledAt: o.filled_at || null,
          
          // 状态
          status: o.status || 'placed',
          statusLabel: statusInfo.label,
          statusColor: statusInfo.color,
          statusIcon: statusInfo.icon,
          result: isSettled ? (isWin ? 'win' : 'lose') : null,
          
          // 盈亏
          potentialProfit: parseFloat(profit.toFixed(2)),
          potentialPayout: parseFloat((amount * odds).toFixed(2)),
          closePnl: closePnl,
          pnlDisplay: closePnl !== null ? `${closePnl >= 0 ? '+' : ''}${closePnl.toFixed(2)} KMARK` : null,
          isProfit: closePnl !== null ? closePnl > 0 : null,
          payout: isWin ? parseFloat((amount * odds).toFixed(2)) : 0,
          
          // 结算
          closedAt: o.closed_at,
          claimed: o.claimed || o.payout_status === 'completed',
          claimId: o.claim_id || null,
          claimable: isSettled && isWin && !(o.claimed || o.payout_status === 'completed'),
          
          // 时间
          time: new Date(o.created_at).toLocaleString('zh-CN'),
          createdAt: o.created_at,
          
          // 操作权限
          actions: {
            canCancel: o.status === 'placed' || o.status === 'pending',
            canClaim: isSettled && isWin && !(o.claimed || o.payout_status === 'completed'),
            canView: true
          }
        };
      });
    }
  } catch (error) {
    console.error('获取订单失败:', error);
  }
}

// 领取订单收益
async function handleClaimOrder(orderId: number) {
  if (!userStore.walletAddress) {
    ElMessage.warning('请先连接钱包');
    return;
  }

  claimingOrderId.value = orderId;

  try {
    const result = await claimOrder(orderId, userStore.walletAddress, userStore.token || undefined);
    console.log('领取结果:', result);
    
    ElMessage.success(`领取请求已提交！${result.estimatedTime ? `预计${result.estimatedTime}到账` : ''}`);

    // 刷新订单列表
    if (realMarketId.value) {
      await fetchUserOrders(realMarketId.value);
    }
    
    // 刷新余额
    await fetchKmarkBalance();

  } catch (error: any) {
    console.error('领取失败:', error);
    ElMessage.error(`领取失败: ${error.message || '未知错误'}`);
  } finally {
    claimingOrderId.value = null;
  }
}

// 用户 Store
import { useUserStore } from '../../stores/user';
const userStore = useUserStore();

// 监听登录状态，自动获取余额
import { watch } from 'vue';
watch(() => userStore.isLoggedIn, (isLoggedIn) => {
  if (isLoggedIn) {
    fetchKmarkBalance();
  } else {
    kmarkBalance.value = 0;
  }
}, { immediate: true });

// 订单 API
import { createOrder, getSignMessageTemplate, claimOrder, cancelOrder, getCashOutQuote, executeCashOut, type CashOutQuote } from '../../api/orders';

// 实时赛事 API
import { getLiveView, createLiveStream, createLiveWebSocket, getHistoryOdds, type SSEUpdateMessage } from '../../api/sportsLive';

// 实时市场数据
const realMarketId = ref<string>('');       // 真实的 market_id
const liveOdds = ref({ home: 0, away: 0 }); // 实时赔率
const liveScore = ref({ home: 0, away: 0 }); // 实时比分
const sseCloseFunc = ref<(() => void) | null>(null); // SSE 关闭函数
const sseConnectionStatus = ref<'connecting' | 'connected' | 'disconnected' | 'reconnecting'>('connecting'); // SSE 连接状态

// 页面状态
const isLoading = ref(true);                // 页面加载状态
const homeTeamId = ref<number | null>(null); // 主队 NBA ID
const awayTeamId = ref<number | null>(null); // 客队 NBA ID


// Web3Modal
import { useWeb3ModalProvider } from '@web3modal/ethers5/vue';
import { ethers } from 'ethers';

// 引入 Store
import { useSportDetailStore } from '../../stores/sportDetail';
import { storeToRefs } from 'pinia';
import { useRoute } from 'vue-router';

const route = useRoute();

const sportDetailStore = useSportDetailStore();
// storeToRefs 只用于响应式数据(refs),方法需要直接从 store 实例访问
const { matchData } = storeToRefs(sportDetailStore);
// 方法直接从 store 解构或访问: sportDetailStore.getGameTeam()
const { getGameTeam, getTeamInfo, historicalMatch } = sportDetailStore;

// 处理路由参数类型：将 string | string[] | undefined 转换为 string
const gameId = Array.isArray(route.params.id)
  ? route.params.id[0] || '1'
  : route.params.id || '1';
// console.log(gameId);


const teamInfo1 = ref<any>(null);
const teamInfo2 = ref<any>(null);
const historicalMatch1 = ref<any>(null);
const historicalMatch2 = ref<any>(null);

async function init(idFromPage: string) {
  try {
    // 接收 Promise 成功解决后的 User 对象
    const gameteam = await getGameTeam(idFromPage);

    // 数据已经获取成功，并且是 User 类型
    if (gameteam) {
      // 保存 NBA 球队 ID 用于 Logo 显示
      homeTeamId.value = gameteam.data.homeTeamId;
      awayTeamId.value = gameteam.data.visitorTeamId;
      
      teamInfo1.value = await getTeamInfo(gameteam.data.homeTeamId);
      teamInfo2.value = await getTeamInfo(gameteam.data.visitorTeamId);
      historicalMatch1.value = await historicalMatch(gameteam.data.homeTeamId);
      historicalMatch2.value = await historicalMatch(gameteam.data.visitorTeamId);
      
      // 使用 NBA API 数据填充 matchData（作为 initLiveData 的回退）
      if (teamInfo1.value?.info) {
        matchData.value.homeTeam.name = teamInfo1.value.info.name || '';
        matchData.value.homeTeam.short = teamInfo1.value.info.abbreviation || teamInfo1.value.info.name?.substring(0, 3).toUpperCase() || '';
      }
      if (teamInfo2.value?.info) {
        matchData.value.awayTeam.name = teamInfo2.value.info.name || '';
        matchData.value.awayTeam.short = teamInfo2.value.info.abbreviation || teamInfo2.value.info.name?.substring(0, 3).toUpperCase() || '';
      }
      
      // 使用 NBA API 比分 (优先从 gameteam)
      if (gameteam.data.homeScore !== undefined && gameteam.data.homeScore > 0) {
        matchData.value.score.home = gameteam.data.homeScore;
        matchData.value.score.away = gameteam.data.awayScore;
      } else {
        // 从 historicalMatch 数据中查找当前比赛的比分
        const currentGameId = gameId.replace(/^0+/, ''); // 去除前导零
        const allGames = [...(historicalMatch1.value?.data || []), ...(historicalMatch2.value?.data || [])];
        const currentGame = allGames.find((g: any) => {
          const gid = String(g.GAME_ID).replace(/^0+/, '');
          return gid === currentGameId;
        });
        
        if (currentGame && (currentGame.HOME_SCORE > 0 || currentGame.AWAY_SCORE > 0)) {
          // 判断主客队
          const isHomeTeam = String(currentGame.HOME_TEAM_ID) === String(gameteam.data.homeTeamId);
          if (isHomeTeam) {
            matchData.value.score.home = currentGame.HOME_SCORE || 0;
            matchData.value.score.away = currentGame.AWAY_SCORE || 0;
          } else {
            matchData.value.score.home = currentGame.AWAY_SCORE || 0;
            matchData.value.score.away = currentGame.HOME_SCORE || 0;
          }
          console.log('从 historicalMatch 获取到比分:', matchData.value.score);
        }
      }
      
      // 使用 NBA API 状态
      if (gameteam.data.gameStatus) {
        const statusText = gameteam.data.gameStatus.toLowerCase();
        if (statusText.includes('final')) {
          matchData.value.status = 'finished';
          matchData.value.time = 'Final';
        } else if (statusText.includes('pm') || statusText.includes('am')) {
          matchData.value.status = 'upcoming';
          matchData.value.time = gameteam.data.gameStatus;
        } else {
          matchData.value.status = 'live';
          matchData.value.time = gameteam.data.gameStatus;
        }
      }
      
      console.log('init 完成:', { 
        teamInfo1: teamInfo1.value, 
        teamInfo2: teamInfo2.value,
        score: matchData.value.score,
        historicalMatch1: historicalMatch1.value,
        historicalMatch2: historicalMatch2.value
      });
    } else {
      console.warn("未能获取到 gameteam 数据");
    }
  } catch (error) {
    // 处理查询失败的情况
    const errorMessage = (error as Error).message;
    console.error("页面端错误处理:", errorMessage);
    // 不再弹出 alert，避免打断用户
    console.warn(`数据加载失败：${errorMessage}`);
  }
}

init(gameId);

// 初始化实时市场数据
async function initLiveData(marketId: string) {
  try {
    // 1. 获取市场详情（包含真实的 market_id）
    const liveView = await getLiveView(marketId);
    
    console.log('获取实时市场数据:', liveView);
    
    // 2. 保存真实的 market_id (去除前导零，确保与后端一致)
    realMarketId.value = String(parseInt(liveView.market_id, 10));
    homeTeamId.value = liveView.homeTeamId || null;
    awayTeamId.value = liveView.awayTeamId || null;
    
    // 3. 更新 matchData - 球队信息
    matchData.value.homeTeam.name = liveView.homeTeam;
    matchData.value.awayTeam.name = liveView.awayTeam;
    matchData.value.homeTeam.short = liveView.homeTeam.substring(0, 3).toUpperCase();
    matchData.value.awayTeam.short = liveView.awayTeam.substring(0, 3).toUpperCase();
    
    // 4. 更新比分 (只有后端有有效比分时才更新，保护 NBA API 的比分)
    const hasLiveScore = liveView.homeScore > 0 || liveView.awayScore > 0;
    
    // 只有当后端返回有效比分时才更新
    if (hasLiveScore) {
      matchData.value.score.home = liveView.homeScore;
      matchData.value.score.away = liveView.awayScore;
      liveScore.value = { home: liveView.homeScore, away: liveView.awayScore };
    } else {
      // 保持当前比分，只更新 liveScore 引用当前值
      liveScore.value = { home: matchData.value.score.home, away: matchData.value.score.away };
    }
    
    // 5. 更新状态和时间
    matchData.value.status = liveView.status;
    matchData.value.league = 'NBA';
    
    // 更新比赛时间显示
    if (liveView.status === 'live' && liveView.elapsedSecs > 0) {
      const mins = Math.floor(liveView.elapsedSecs / 60);
      const secs = liveView.elapsedSecs % 60;
      matchData.value.time = `${mins}:${String(secs).padStart(2, '0')}`;
    } else if (liveView.kickoff_time) {
      const kickoff = new Date(liveView.kickoff_time);
      matchData.value.time = kickoff.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
    } else {
      matchData.value.time = '--:--';
    }
    
    // 6. 更新赔率
    if (liveView.liveOdds.home > 0 || liveView.liveOdds.away > 0) {
      liveOdds.value = liveView.liveOdds;
      matchData.value.odds.home = liveView.liveOdds.home;
      matchData.value.odds.away = liveView.liveOdds.away;
    } else {
      liveOdds.value = liveView.preOdds;
      matchData.value.odds.home = liveView.preOdds.home;
      matchData.value.odds.away = liveView.preOdds.away;
    }
    
    // 7. 用真实的 NBA teamId 获取球队阵容
    if (liveView.homeTeamId) {
      try {
        const homeTeam = await getTeamInfo(String(liveView.homeTeamId));
        if (homeTeam) {
          teamInfo1.value = homeTeam;
        }
      } catch (e) {
        console.warn('获取主队信息失败:', e);
      }
    }
    
    if (liveView.awayTeamId) {
      try {
        const awayTeam = await getTeamInfo(String(liveView.awayTeamId));
        if (awayTeam) {
          teamInfo2.value = awayTeam;
        }
      } catch (e) {
        console.warn('获取客队信息失败:', e);
      }
    }
    
    // 8. 建立 WebSocket 连接（替代SSE）
    const closeFunc = createLiveWebSocket(
      liveView.market_id,
      (data: SSEUpdateMessage) => {
        console.log('WebSocket 收到更新:', data);
        
        if (data.kind === 'odds' && data.home && data.away) {
          // 追踪赔率变化
          const prevHome = matchData.value.odds.home;
          const prevAway = matchData.value.odds.away;
          
          // 更新实时赔率
          liveOdds.value = { home: data.home, away: data.away };
          matchData.value.odds.home = data.home;
          matchData.value.odds.away = data.away;
          
          // 计算变化方向（上涨=1，下跌=-1，不变=0）
          oddsChange.value = {
            home: data.home > prevHome ? 1 : (data.home < prevHome ? -1 : 0),
            away: data.away > prevAway ? 1 : (data.away < prevAway ? -1 : 0)
          };
          
          // 2秒后重置变化指示器
          setTimeout(() => {
            oddsChange.value = { home: 0, away: 0 };
          }, 2000);
          
          // 实时更新图表
          updateChartWithLiveOdds(data.home, data.away);
          
        } else if (data.kind === 'scores' && typeof data.home === 'number') {
          // 更新比分 (防止 0:0 覆盖已有比分)
          const newHome = data.home;
          const newAway = data.away || 0;
          const hasNewScore = newHome > 0 || newAway > 0;
          const hasCurrentScore = matchData.value.score.home > 0 || matchData.value.score.away > 0;

          if (hasNewScore || !hasCurrentScore) {
            liveScore.value = { home: newHome, away: newAway };
            matchData.value.score.home = newHome;
            matchData.value.score.away = newAway;
          }
        } else if (data.kind === 'status') {
          // 处理状态变更
          const statusData = data as any;
          if (statusData.status === 'final') {
            // 比赛结束 - 切换到赛后面板
            console.log('🏆 比赛已结束:', statusData);
            matchData.value.status = 'final';
            
            // 更新最终比分
            if (typeof statusData.home_score === 'number') {
              matchData.value.score.home = statusData.home_score;
              matchData.value.score.away = statusData.away_score || 0;
            }
            
            // 刷新订单列表获取结算结果
            fetchUserOrders(realMarketId.value);
            
            // 显示结束通知
            ElMessage.success('🏆 比赛已结束，正在显示结算结果...');
          } else if (statusData.status) {
            // 其他状态 (如连接状态)
            sseConnectionStatus.value = statusData.status;
          }
        }
      },
      (error) => {
        console.error('SSE 错误:', error);
      }
    );
    
    sseCloseFunc.value = closeFunc;
    
  } catch (error) {
    console.error('初始化实时数据失败:', error);
    // 失败时不阻塞页面，使用默认数据
  } finally {
    isLoading.value = false;
  }
}

// 初始化实时数据和用户订单
initLiveData(gameId).then(() => {
  // 数据加载后获取用户订单
  if (realMarketId.value) {
    fetchUserOrders(realMarketId.value);
  }
});

// 组件卸载时关闭 SSE 连接
import { onUnmounted } from 'vue';
onUnmounted(() => {
  if (sseCloseFunc.value) {
    sseCloseFunc.value();
    sseCloseFunc.value = null;
  }
});


// 计算潜在收益
const calculateProfit = () => {
  const odds = selectedOption.value === 1 ? matchData.value.odds.home : matchData.value.odds.away;
  const profit = betAmount.value * leverage.value * (odds - 1);
  return profit.toFixed(2);
};


// 确认下注
const confirmBet = async () => {
  // 0. 检查比赛是否已结束
  if (isMatchFinished.value) {
    ElMessage.warning('市场已关闭，无法下注');
    return;
  }

  // 1. 验证钱包连接
  if (!userStore.isLoggedIn || !userStore.walletAddress) {
    ElMessage.warning(t('common.pleaseConnectWallet') || '请先连接钱包');
    return;
  }

  // 2. 验证输入
  if (betAmount.value <= 0) {
    ElMessage.warning(t('common.invalidAmount') || '请输入有效金额');
    return;
  }

  // 获取比赛的 market_id（优先使用从 API 获取的真实 ID，转换为数字）
  const marketIdStr = realMarketId.value || String((matchData.value as any).marketId || matchData.value.id || gameId);
  const marketId = parseInt(marketIdStr, 10);
  if (!marketId || isNaN(marketId)) {
    ElMessage.error('无法获取市场信息，请刷新页面');
    return;
  }
  
  console.log('使用 market_id:', marketId, '(来源:', realMarketId.value ? 'API' : 'fallback', ')');

  isBetting.value = true;
  bettingStep.value = 1;
  bettingStatus.value = '获取签名...';

  try {
    // 3. 获取签名消息模板
    const signTemplate = await getSignMessageTemplate(
      marketId,
      betAmount.value,
      selectedOption.value,
      userStore.walletAddress
    );

    console.log('签名消息模板:', signTemplate);
    bettingStep.value = 2;
    bettingStatus.value = '请在钱包中签名...';

    // 4. 使用 Web3Modal 获取 provider 并签名
    const { walletProvider } = useWeb3ModalProvider();
    if (!walletProvider.value) {
      throw new Error('钱包未连接');
    }

    const provider = new ethers.providers.Web3Provider(walletProvider.value);
    const signer = provider.getSigner();
    const signature = await signer.signMessage(signTemplate.message);

    console.log('签名完成:', signature);
    bettingStep.value = 3;
    bettingStatus.value = '提交订单中...';

    // 5. 获取当前赔率
    const currentOdds = selectedOption.value === 1 
      ? matchData.value.odds.home 
      : matchData.value.odds.away;

    // 6. 调用下注 API（使用杠杆后的实际金额）
    const actualAmount = betAmount.value * leverage.value;
    const result = await createOrder({
      walletAddress: userStore.walletAddress,
      marketId,
      amount: actualAmount,  // 实际投入 = 保证金 * 杠杆
      odds: orderType.value === 'limit' ? limitOdds.value : currentOdds,
      oddsTs: Date.now(),
      option: selectedOption.value === 1 ? 0 : 1,  // 转换: 1(Home)->0, 2(Away)->1
      signature,
      orderType: orderType.value,
      limitOdds: orderType.value === 'limit' ? limitOdds.value : undefined,
      leverage: leverage.value,     // 杠杆倍数
      margin: betAmount.value,      // 保证金（用户实际投入）
    }, userStore.token || undefined);

    console.log('下注成功:', result);
    bettingStep.value = 4;
    
    ElMessage.success(`${t('common.betConfirmed') || '下注成功'}！订单ID: ${result.orderId}`);

    // 7. 刷新余额和订单
    await fetchKmarkBalance();
    if (realMarketId.value) {
      await fetchUserOrders(realMarketId.value);
    }

  } catch (error: any) {
    console.error('下注失败:', error);
    
    // 用户取消签名
    if (error.code === 4001 || error.code === 'ACTION_REJECTED') {
      ElMessage.warning('您取消了签名');
      return;
    }
    
    ElMessage.error(`下注失败: ${error.message || '未知错误'}`);
  } finally {
    isBetting.value = false;
    bettingStep.value = 0;
  }
};

// 平仓
const cashOutQuote = ref<CashOutQuote | null>(null);
const cashOutSlippage = ref(100); // 默认1% 滑点

const closePosition = async () => {
  if (!userStore.walletAddress) {
    ElMessage.warning('请先连接钱包');
    return;
  }

  // 获取当前选中的订单（最新的 placed 订单）
  const placedOrder = userOrders.value.find(o => o.status === 'placed');
  if (!placedOrder) {
    ElMessage.warning('没有可平仓的订单');
    return;
  }

  try {
    // 1. 获取平仓报价
    ElMessage.info('正在获取平仓报价...');
    const quote = await getCashOutQuote(placedOrder.id, userStore.walletAddress);
    cashOutQuote.value = quote;

    // 2. 构建确认对话框内容
    const profitClass = quote.profit >= 0 ? 'color: #22c55e' : 'color: #ef4444';
    const profitSign = quote.profit >= 0 ? '+' : '';

    const confirmHtml = `
      <div style="text-align: left; line-height: 1.8;">
        <div><strong>订单信息</strong></div>
        <div>• 下注选项: ${placedOrder.type}</div>
        <div>• 下注金额: ${placedOrder.amount} KMARK</div>
        <div>• 杠杆: ${quote.leverage}x</div>
        <div>• 保证金: ${quote.margin.toFixed(2)} KMARK</div>
        <hr style="margin: 10px 0; border-color: #333;">
        <div><strong>平仓报价</strong></div>
        <div>• 入场赔率: @ ${quote.entry_odds.toFixed(4)}</div>
        <div>• 当前赔率: @ ${quote.current_odds.toFixed(4)}</div>
        <div style="${profitClass}"><strong>• 平仓可得: ${quote.cash_out_value.toFixed(2)} KMARK</strong></div>
        <div style="${profitClass}">• 盈亏: ${profitSign}${quote.profit.toFixed(2)} KMARK (${profitSign}${(quote.profit_rate * 100).toFixed(1)}%)</div>
        <div>• 手续费: ${quote.fee_amount.toFixed(2)} KMARK (${(quote.fee_rate * 100)}%)</div>
        <hr style="margin: 10px 0; border-color: #333;">
        <div style="font-size: 12px; color: #888;">滑点容忍度: ${(cashOutSlippage.value / 100).toFixed(1)}% | 报价有效期: 5秒</div>
      </div>
    `;

    // 3. 等待用户确认
    await ElMessageBox.confirm(confirmHtml, '确认平仓', {
      dangerouslyUseHTMLString: true,
      confirmButtonText: '确认平仓',
      cancelButtonText: '取消',
      type: 'warning',
    });

    // 4. 执行平仓
    ElMessage.info('正在执行平仓...');
    const result = await executeCashOut(
      placedOrder.id,
      userStore.walletAddress,
      quote.cash_out_value,
      cashOutSlippage.value,
      userStore.token || undefined
    );

    const resultProfitSign = result.profit >= 0 ? '+' : '';
    ElMessage.success(`平仓成功！获得 ${result.cash_out_value.toFixed(2)} KMARK (${resultProfitSign}${result.profit.toFixed(2)})`);

    // 5. 刷新数据
    await fetchUserOrders(realMarketId.value);
    await fetchKmarkBalance();

  } catch (error: any) {
    if (error === 'cancel') return; // 用户取消
    console.error('平仓失败:', error);
    ElMessage.error(`平仓失败: ${error.message || '未知错误'}`);
  }
};

// 获取状态文本
const getStatusText = (status: string) => {
  const statusMap: Record<string, string> = {
    live: t('common.live'),
    upcoming: t('common.upcoming'),
    finished: t('common.finished')
  };
  return statusMap[status] || status;
};

// 赔率历史数据
const oddsHistory = ref<Array<{ ts: string; home: number; away: number }>>([]);

// 模拟控制状态
const isSimulating = ref(false);

const startSimulation = async () => {
  if (!realMarketId.value) return;
  try {
    isSimulating.value = true;
    ElMessage.success('模拟已启动: 数据将每秒更新');
    const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:8080/api';
    await fetch(`${baseUrl}/v1/sports/live/sim/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        fixture_id: realMarketId.value,
        tick_ms: 1000 
      })
    });
  } catch (e) {
    console.error('Start sim failed', e);
    ElMessage.error('启动模拟失败');
    isSimulating.value = false;
  }
};

const stopSimulation = async () => {
  if (!realMarketId.value) return;
  try {
    const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:8080/api';
    await fetch(`${baseUrl}/v1/sports/live/sim/stop`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fixture_id: realMarketId.value })
    });
    isSimulating.value = false;
    ElMessage.success('模拟已停止');
  } catch (e) {
    console.error('Stop sim failed', e);
    ElMessage.error('停止模拟失败');
  }
};

// 初始化图表
const initChart = async () => {
  if (!chartRef.value) return;
  
  // 获取真实赔率历史数据
  if (realMarketId.value) {
    try {
      console.log('Fetching history odds for market:', realMarketId.value);
      const historyData = await getHistoryOdds(realMarketId.value, 200);
      if (historyData.ok && historyData.series) {
        oddsHistory.value = historyData.series;
      }
    } catch (e) {
      console.warn('获取赔率历史失败:', e);
    }
  }

  // 确保不重复初始化
  let chart = chartInstance.value;
  if (!chart) {
    chart = echarts.getInstanceByDom(chartRef.value);
    if (!chart) {
      chart = echarts.init(chartRef.value);
      // 响应式 resize
      window.addEventListener('resize', () => {
        chart && chart.resize();
      });
    }
    chartInstance.value = chart;
  }

  // 使用真实数据，或当前实时赔率作为降级
  const hasRealData = oddsHistory.value.length > 0;
  
  // 如果无历史数据，使用当前实时赔率作为单点数据
  if (!hasRealData && matchData.value.odds.home > 0) {
    const now = new Date();
    oddsHistory.value = [{
      ts: now.toISOString(),
      home: matchData.value.odds.home,
      away: matchData.value.odds.away,
    }];
  }
  
  const timeData = oddsHistory.value.length > 0
    ? oddsHistory.value.map(d => {
        const date = new Date(d.ts);
        return `${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`;
      })
    : ['当前'];
  
  const homeOdds = oddsHistory.value.length > 0
    ? oddsHistory.value.map(d => d.home)
    : [matchData.value.odds.home || 1.9];
  
  const awayOdds = oddsHistory.value.length > 0
    ? oddsHistory.value.map(d => d.away)
    : [matchData.value.odds.away || 1.9];

  const option = {
    backgroundColor: 'transparent',
    animation: true,
    animationDuration: 500,
    tooltip: {
      trigger: 'axis',
      backgroundColor: '#1e293b',
      borderColor: '#334155',
      textStyle: {
        color: '#e2e8f0'
      },
      formatter: (params: any) => {
        let result = `<div style="font-weight:600">${params[0].axisValue}</div>`;
        params.forEach((p: any) => {
          result += `<div>${p.marker} ${p.seriesName}: <strong>${p.value.toFixed(2)}</strong></div>`;
        });
        return result;
      }
    },
    legend: {
      data: [matchData.value.homeTeam.name + ' 赔率', matchData.value.awayTeam.name + ' 赔率'],
      textStyle: { color: '#94a3b8' },
      top: '3%'
    },
    grid: {
      left: '3%',
      right: '4%',
      bottom: '15%',  // 为 dataZoom 留出空间
      top: '15%',
      containLabel: true
    },
    // 缩放/拖拽功能
    dataZoom: [
      {
        type: 'inside',  // 鼠标滚轮/触摸缩放
        start: 0,
        end: 100,
        zoomOnMouseWheel: true,
        moveOnMouseMove: true
      },
      {
        type: 'slider',  // 底部滑块
        start: 0,
        end: 100,
        height: 20,
        bottom: '2%',
        borderColor: '#334155',
        backgroundColor: '#1e293b',
        fillerColor: 'rgba(59, 130, 246, 0.3)',
        handleStyle: { color: '#3b82f6' },
        textStyle: { color: '#94a3b8' }
      }
    ],
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: timeData,
      axisLine: { lineStyle: { color: '#334155' } },
      axisLabel: { color: '#94a3b8' }
    },
    yAxis: {
      type: 'value',
      min: (value: any) => Math.floor(value.min * 0.9 * 100) / 100,
      max: (value: any) => Math.ceil(value.max * 1.1 * 100) / 100,
      axisLine: { lineStyle: { color: '#334155' } },
      axisLabel: { color: '#94a3b8', formatter: '{value}' },
      splitLine: { lineStyle: { color: '#1e293b' } }
    },
    series: [
      {
        name: matchData.value.homeTeam.name + ' 赔率',
        type: 'line',
        smooth: true,
        data: homeOdds,
        itemStyle: { color: '#3b82f6' },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: 'rgba(59, 130, 246, 0.3)' },
            { offset: 1, color: 'rgba(59, 130, 246, 0.05)' }
          ])
        }
      },
      {
        name: matchData.value.awayTeam.name + ' 赔率',
        type: 'line',
        smooth: true,
        data: awayOdds,
        itemStyle: { color: '#ef4444' },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: 'rgba(239, 68, 68, 0.3)' },
            { offset: 1, color: 'rgba(239, 68, 68, 0.05)' }
          ])
        }
      }
    ]
  };

  chart.setOption(option);
};

// 实时更新图表（SSE 推送时调用）
function updateChartWithLiveOdds(homeOdds: number, awayOdds: number) {
  if (!chartInstance.value) return;
  
  const now = new Date();
  const timeLabel = `${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}`;
  
  // 追加到历史数据
  oddsHistory.value.push({
    ts: now.toISOString(),
    home: homeOdds,
    away: awayOdds
  });
  
  // 限制数据点数量
  if (oddsHistory.value.length > MAX_CHART_POINTS) {
    oddsHistory.value = oddsHistory.value.slice(-MAX_CHART_POINTS);
  }
  
  // 获取当前图表配置
  const currentOption = chartInstance.value.getOption();
  const xAxisData = currentOption.xAxis[0].data as string[];
  const homeSeriesData = currentOption.series[0].data as number[];
  const awaySeriesData = currentOption.series[1].data as number[];
  
  // 追加新数据点
  xAxisData.push(timeLabel);
  homeSeriesData.push(homeOdds);
  awaySeriesData.push(awayOdds);
  
  // 限制图表数据点数量
  if (xAxisData.length > MAX_CHART_POINTS) {
    xAxisData.shift();
    homeSeriesData.shift();
    awaySeriesData.shift();
  }
  
  // 更新图表
  chartInstance.value.setOption({
    xAxis: { data: xAxisData },
    series: [
      { data: homeSeriesData },
      { data: awaySeriesData }
    ]
  });
}

// 监听 realMarketId，获取到后立即更新图表
watch(realMarketId, (newVal) => {
  if (newVal) {
    console.log('realMarketId available:', newVal, 'refreshing chart...');
    initChart();
  }
});

onMounted(() => {
  initChart();
});
</script>

<style scoped>
.sport-detail {
  padding: 2rem;
  max-width: 1400px;
  margin: 0 auto;
  position: relative;
}

/* 骨架屏 */
.skeleton-container {
  animation: skeleton-pulse 1.5s infinite;
}

.skeleton {
  background: linear-gradient(90deg, #1e293b 25%, #334155 50%, #1e293b 75%);
  background-size: 200% 100%;
  animation: skeleton-shimmer 1.5s infinite;
  border-radius: 0.5rem;
}

.skeleton-league {
  height: 24px;
  width: 120px;
  margin: 0 auto 1rem;
}

.skeleton-logo {
  width: 80px;
  height: 80px;
  border-radius: 50%;
}

.skeleton-text {
  height: 24px;
  width: 140px;
  margin-top: 0.5rem;
}

.skeleton-score {
  height: 48px;
  width: 100px;
}

@keyframes skeleton-shimmer {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}

/* 球队 Logo 图片 */
.team-logo-img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  position: absolute;
  top: 0;
  left: 0;
}

.team-logo-large {
  position: relative;
}

.logo-fallback {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  font-size: 1.5rem;
  font-weight: 700;
  color: #f97316;
}

/* 返回按钮 */
.back-button {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 1.5rem;
  background-color: #000000;
  border: 1px solid #334155;
  border-radius: 0.5rem;
  color: #e2e8f0;
  font-size: 1rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
  margin-bottom: 1.5rem;
}

.back-button:hover {
  background-color: #f97316;
  border-color: #f97316;
  transform: translateX(-4px);
}

.back-button svg {
  transition: transform 0.2s;
}

.back-button:hover svg {
  transform: translateX(-2px);
}

/* 比赛头部 */
.match-header-section {
  background: linear-gradient(145deg, #000000, #000000);
  border: 1px solid #1e293b;
  border-radius: 1rem;
  padding: 2rem;
  margin-bottom: 2rem;
}

.league-info {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1.5rem;
  padding-bottom: 1rem;
  border-bottom: 1px solid #1e293b;
}

.league-name {
  font-size: 1.2rem;
  color: #94a3b8;
  font-weight: 600;
}

.match-status {
  padding: 0.5rem 1rem;
  border-radius: 2rem;
  font-size: 0.875rem;
  font-weight: 600;
}

.match-status.live {
  background-color: #ef4444;
  color: white;
  animation: pulse 2s infinite;
}

.match-status.upcoming {
  background-color: #3b82f6;
  color: white;
}

.match-status.finished {
  background-color: #64748b;
  color: white;
}

@keyframes pulse {

  0%,
  100% {
    opacity: 1;
  }

  50% {
    opacity: 0.7;
  }
}

.match-teams-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 2rem;
}

.team-header {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1rem;
}

.team-logo-large {
  width: 100px;
  height: 100px;
  border-radius: 50%;
  background-color: #1e293b;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 2.5rem;
  font-weight: 700;
  color: #e2e8f0;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
}

.team-name {
  font-size: 1.5rem;
  font-weight: 700;
  color: #f1f5f9;
  text-align: center;
}

.team-win-rate {
  font-size: 1rem;
  color: #f97316;
  font-weight: 600;
}

.score-section {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
}

.score {
  font-size: 3rem;
  font-weight: 800;
  color: #f1f5f9;
  text-shadow: 0 2px 8px rgba(0, 0, 0, 0.5);
}

.match-time {
  font-size: 1.2rem;
  color: #94a3b8;
  font-weight: 600;
}

/* 下注面板 + 图表区域 */
.betting-chart-section {
  display: grid;
  grid-template-columns: 1fr 400px;
  gap: 2rem;
  margin-bottom: 2rem;
}

/* 连接状态指示器 */
.connection-status {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.25rem 0.75rem;
  border-radius: 20px;
  font-size: 0.75rem;
  margin-bottom: 0.75rem;
  background: rgba(30, 41, 59, 0.6);
  border: 1px solid #334155;
}

.connection-status .status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #64748b;
}

.connection-status.connected {
  border-color: #22c55e;
}
.connection-status.connected .status-dot {
  background: #22c55e;
  box-shadow: 0 0 6px #22c55e;
  animation: pulse-green 2s infinite;
}
.connection-status.connected .status-text {
  color: #22c55e;
}

.connection-status.connecting,
.connection-status.reconnecting {
  border-color: #f59e0b;
}
.connection-status.connecting .status-dot,
.connection-status.reconnecting .status-dot {
  background: #f59e0b;
  animation: pulse-yellow 1s infinite;
}
.connection-status.connecting .status-text,
.connection-status.reconnecting .status-text {
  color: #f59e0b;
}

.connection-status.disconnected {
  border-color: #ef4444;
}
.connection-status.disconnected .status-dot {
  background: #ef4444;
}
.connection-status.disconnected .status-text {
  color: #ef4444;
}

@keyframes pulse-green {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
}

@keyframes pulse-yellow {
  0%, 100% { transform: scale(1); opacity: 1; }
  50% { transform: scale(1.2); opacity: 0.7; }
}

.betting-panel {
  background: linear-gradient(145deg, #000000, #000000);
  border: 1px solid #1e293b;
  border-radius: 1rem;
  padding: 1.5rem;
}

.panel-title {
  font-size: 1.25rem;
  font-weight: 600;
  color: #e2e8f0;
  margin-bottom: 1.5rem;
  padding-bottom: 0.75rem;
  border-bottom: 1px solid #1e293b;
}

.odds-display {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  margin-bottom: 1.5rem;
}

.odd-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem 1rem;
  background-color: #000000;
  border: 1px solid #334155;
  border-radius: 0.5rem;
  transition: all 0.2s;
}

.odd-item:hover {
  border-color: #f97316;
  background-color: rgba(249, 115, 22, 0.1);
  cursor: pointer;
}

.odd-item.selected {
  border-color: #f97316;
  background-color: rgba(249, 115, 22, 0.2);
  box-shadow: 0 0 12px rgba(249, 115, 22, 0.3);
}

.odd-item.disabled {
  opacity: 0.5;
  cursor: not-allowed;
  pointer-events: none;
}

.odd-label {
  color: #94a3b8;
  font-size: 0.9rem;
}

.odd-value {
  color: #f97316;
  font-size: 1.1rem;
  font-weight: 700;
  transition: color 0.3s;
}

/* 赔率变化动画 */
.odd-item.odds-up .odd-value {
  color: #10b981;
  animation: pulse-green 0.5s ease;
}

.odd-item.odds-down .odd-value {
  color: #ef4444;
  animation: pulse-red 0.5s ease;
}

.odds-indicator {
  font-size: 0.75rem;
  margin-left: 4px;
}

.odd-item.odds-up .odds-indicator { color: #10b981; }
.odd-item.odds-down .odds-indicator { color: #ef4444; }

@keyframes pulse-green {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.6; transform: scale(1.1); }
}

@keyframes pulse-red {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.6; transform: scale(1.1); }
}

/* 余额显示 */
.balance-display {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem;
  background: rgba(16, 185, 129, 0.1);
  border: 1px solid rgba(16, 185, 129, 0.3);
  border-radius: 0.5rem;
  margin-bottom: 1rem;
}

.balance-label {
  color: #94a3b8;
  font-size: 0.9rem;
}

.balance-value {
  color: #10b981;
  font-weight: 700;
  font-size: 1rem;
}

.refresh-btn {
  background: none;
  border: none;
  color: #94a3b8;
  cursor: pointer;
  font-size: 1rem;
  padding: 0.25rem;
  transition: color 0.2s;
}

.refresh-btn:hover { color: #f97316; }
.refresh-btn:disabled { opacity: 0.5; cursor: not-allowed; }

/* 金额警告 */
.amount-warning {
  color: #f59e0b;
  font-size: 0.85rem;
  margin-top: 0.5rem;
}

/* 下注中状态 */
.betting-panel.is-betting {
  opacity: 0.8;
  pointer-events: none;
}

.betting-panel.is-betting .btn-confirm {
  pointer-events: auto;
}

.btn-loading {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
}

.spinner {
  width: 16px;
  height: 16px;
  border: 2px solid rgba(255, 255, 255, 0.3);
  border-top-color: #fff;
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.btn-confirm:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

/* 订单类型切换 */
.order-type-section {
  margin-bottom: 1rem;
}

.order-type-tabs {
  display: flex;
  gap: 0.5rem;
}

.type-tab {
  flex: 1;
  padding: 0.5rem 1rem;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 0.5rem;
  color: #94a3b8;
  cursor: pointer;
  transition: all 0.2s;
  font-size: 0.9rem;
}

.type-tab:hover {
  background: rgba(255, 255, 255, 0.1);
}

.type-tab.active {
  background: linear-gradient(135deg, #f97316, #ea580c);
  border-color: #f97316;
  color: #fff;
}

.type-tab:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* 限价单目标赔率 */
.limit-odds-section {
  margin-bottom: 1rem;
}

.limit-hint {
  font-size: 0.8rem;
  color: #64748b;
  margin-top: 0.5rem;
}

/* 实际投入显示 */
.actual-invest {
  margin-top: 0.5rem;
  padding: 0.5rem;
  background: rgba(249, 115, 22, 0.1);
  border-radius: 0.25rem;
  font-size: 0.9rem;
  color: #f97316;
}

.bet-amount-section,
.leverage-section {
  margin-bottom: 1.5rem;
}

.input-label {
  display: block;
  color: #94a3b8;
  font-size: 0.9rem;
  margin-bottom: 0.5rem;
}

.bet-input {
  width: 100%;
  padding: 0.75rem;
  background-color: #000000;
  border: 1px solid #334155;
  border-radius: 0.5rem;
  color: #e2e8f0;
  font-size: 1rem;
}

.bet-input:focus {
  outline: none;
  border-color: #f97316;
}

.leverage-slider {
  width: 100%;
  height: 6px;
  background: #1e293b;
  border-radius: 3px;
  outline: none;
  -webkit-appearance: none;
}

.leverage-slider::-webkit-slider-thumb {
  appearance: none;
  -webkit-appearance: none;
  width: 20px;
  height: 20px;
  background: #f97316;
  border-radius: 50%;
  cursor: pointer;
}

.leverage-slider::-moz-range-thumb {
  width: 20px;
  height: 20px;
  background: #f97316;
  border-radius: 50%;
  cursor: pointer;
  border: none;
}

.leverage-marks {
  display: flex;
  justify-content: space-between;
  margin-top: 0.5rem;
  color: #64748b;
  font-size: 0.8rem;
}

.potential-profit {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem;
  background-color: rgba(249, 115, 22, 0.1);
  border: 1px solid #f97316;
  border-radius: 0.5rem;
  margin-bottom: 1.5rem;
  color: #e2e8f0;
}

.profit-amount {
  font-size: 1.5rem;
  font-weight: 700;
  color: #f97316;
}

.action-buttons {
  display: flex;
  gap: 1rem;
}

.btn-confirm,
.btn-close {
  flex: 1;
  padding: 0.875rem;
  border: none;
  border-radius: 0.5rem;
  font-size: 1rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-confirm {
  background-color: #10b981;
  color: white;
}

.btn-confirm:hover {
  background-color: #059669;
  transform: translateY(-2px);
}

.btn-close {
  background-color: #ef4444;
  color: white;
}

.btn-close:hover {
  background-color: #dc2626;
  transform: translateY(-2px);
}

/* 图表容器 */
.chart-container {
  background: linear-gradient(145deg, #0f172a, #000000);
  border: 1px solid #1e293b;
  border-radius: 1rem;
  padding: 1.5rem;
}

.chart {
  width: 100%;
  height: 400px;
}

/* 球队详情 */
.team-details-section {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 2rem;
  margin-bottom: 2rem;
}

.team-detail-card {
  background: linear-gradient(145deg, #0f172a, #000000);
  border: 1px solid #1e293b;
  border-radius: 1rem;
  padding: 1.5rem;
}

.section-title {
  font-size: 1.25rem;
  font-weight: 600;
  color: #e2e8f0;
  margin-bottom: 1.5rem;
  padding-bottom: 0.75rem;
  border-bottom: 1px solid #1e293b;
}

.subsection-title {
  font-size: 1.1rem;
  font-weight: 600;
  color: #94a3b8;
  margin: 1.5rem 0 1rem;
}

.team-info-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1rem;
  margin-bottom: 1.5rem;
}

.info-item {
  display: flex;
  justify-content: space-between;
  padding: 0.75rem;
  background-color: #000000;
  border: 1px solid #334155;
  border-radius: 0.5rem;
}

.info-label {
  color: #94a3b8;
  font-size: 0.9rem;
}

.info-value {
  color: #e2e8f0;
  font-weight: 600;
}

.lineup-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
  gap: 0.75rem;
  margin-bottom: 1.5rem;
}

.player-card {
  background-color: #000000;
  border: 1px solid #334155;
  border-radius: 0.5rem;
  padding: 0.75rem;
  text-align: center;
  transition: all 0.2s;
  cursor: pointer;
}

.player-card:hover {
  border-color: #f97316;
  transform: translateY(-2px);
}

.player-avatar-small {
  width: 50px;
  height: 50px;
  border-radius: 50%;
  background: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1.2rem;
  font-weight: 700;
  color: #000000;
  margin: 0 auto 0.5rem;
  box-shadow: 0 2px 8px rgba(249, 115, 22, 0.3);
  transition: all 0.2s;
}

.player-card:hover .player-avatar-small {
  transform: scale(1.1);
  box-shadow: 0 4px 16px rgba(249, 115, 22, 0.5);
}

.player-number {
  font-size: 1.5rem;
  font-weight: 700;
  color: #f97316;
  margin-bottom: 0.25rem;
}

.player-name {
  font-size: 0.9rem;
  color: #e2e8f0;
  margin-bottom: 0.25rem;
}

.player-position {
  font-size: 0.8rem;
  color: #64748b;
}

.stats-table {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.stats-row {
  display: grid;
  grid-template-columns: 2fr 1fr 1fr 1fr;
  gap: 1rem;
  padding: 0.75rem;
  background-color: #000000;
  border: 1px solid #334155;
  border-radius: 0.5rem;
  align-items: center;
}

.stats-header {
  background-color: #000000;
  font-weight: 600;
  color: #94a3b8;
}

.stats-row span {
  color: #e2e8f0;
}

.rating {
  color: #f97316;
  font-weight: 700;
}

/* 对阵信息 */
.matchup-section {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 2rem;
  margin-bottom: 2rem;
}

.history-matches,
.future-matches {
  background: linear-gradient(145deg, #0f172a, #000000);
  border: 1px solid #1e293b;
  border-radius: 1rem;
  padding: 1.5rem;
}

.match-list {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.history-match-card,
.future-match-card {
  background-color: #000000;
  border: 1px solid #334155;
  border-radius: 0.5rem;
  padding: 1rem;
  transition: all 0.2s;
}

.history-match-card:hover,
.future-match-card:hover {
  border-color: #f97316;
  transform: translateX(4px);
}

.match-date {
  font-size: 0.85rem;
  color: #64748b;
  margin-bottom: 0.5rem;
}

.match-result,
.match-teams {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.5rem;
  color: #e2e8f0;
  font-weight: 600;
}

.score-text {
  color: #f97316;
  font-size: 1.1rem;
  font-weight: 700;
}

.vs-text {
  color: #64748b;
  font-weight: 700;
}

.match-league-small {
  font-size: 0.8rem;
  color: #94a3b8;
}

/* 可折叠历史对阵 */
.matchup-section-collapse {
  margin-top: 2rem;
}

.collapse-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem 1.5rem;
  background: linear-gradient(145deg, #0f172a, #000000);
  border: 1px solid #1e293b;
  border-radius: 0.75rem;
  cursor: pointer;
  font-size: 1.1rem;
  font-weight: 600;
  color: #f1f5f9;
  list-style: none;
}

.collapse-header::-webkit-details-marker {
  display: none;
}

.collapse-header:hover {
  border-color: #f97316;
  background: linear-gradient(145deg, #1e293b, #0f172a);
}

.collapse-icon {
  transition: transform 0.3s;
  color: #94a3b8;
}

.matchup-section-collapse[open] .collapse-icon {
  transform: rotate(180deg);
}

.matchup-section-collapse[open] .matchup-section {
  margin-top: 1rem;
}

/* 我的挂单 */
.limit-orders-section {
  background: linear-gradient(145deg, #1a2744, #0f172a);
  border: 1px solid #2563eb;
  border-radius: 1rem;
  padding: 1.5rem;
  margin-bottom: 1rem;
}

.limit-orders-list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.limit-order-card {
  background: rgba(30, 41, 59, 0.7);
  border: 1px solid #334155;
  border-radius: 0.75rem;
  padding: 1rem;
  transition: all 0.2s ease;
}

.limit-order-card:hover {
  border-color: #2563eb;
  box-shadow: 0 0 10px rgba(37, 99, 235, 0.3);
}

.limit-order-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.75rem;
}

.order-team {
  font-weight: 600;
  color: #f1f5f9;
}

.order-status.pending {
  background: linear-gradient(90deg, #f59e0b, #d97706);
  color: white;
  padding: 0.25rem 0.5rem;
  border-radius: 4px;
  font-size: 0.75rem;
  font-weight: 600;
}

.limit-order-body {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.odds-compare {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 1rem;
  background: rgba(0, 0, 0, 0.3);
  border-radius: 0.5rem;
  padding: 0.75rem;
}

.target-odds,
.current-odds {
  text-align: center;
}

.target-odds .label,
.current-odds .label {
  font-size: 0.7rem;
  color: #94a3b8;
  display: block;
  margin-bottom: 0.25rem;
}

.target-odds .value {
  font-size: 1.25rem;
  font-weight: 700;
  color: #22c55e;
}

.current-odds .value {
  font-size: 1.25rem;
  font-weight: 700;
  color: #f1f5f9;
}

.odds-arrow {
  font-size: 1.5rem;
  color: #64748b;
}

.order-amount {
  display: flex;
  justify-content: space-between;
  color: #94a3b8;
  font-size: 0.875rem;
}

.order-amount strong {
  color: #f1f5f9;
}

.order-progress {
  height: 4px;
  background: #1e293b;
  border-radius: 2px;
  overflow: hidden;
}

.order-progress .progress-bar {
  height: 100%;
  background: linear-gradient(90deg, #2563eb, #22c55e);
  transition: width 0.3s ease;
}

.progress-text {
  font-size: 0.75rem;
  color: #64748b;
  text-align: right;
}

.limit-order-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 0.75rem;
  padding-top: 0.75rem;
  border-top: 1px solid #334155;
}

.order-time {
  font-size: 0.75rem;
  color: #64748b;
}

.btn-cancel-order {
  padding: 0.5rem 1rem;
  background: rgba(239, 68, 68, 0.2);
  border: 1px solid #ef4444;
  border-radius: 6px;
  color: #ef4444;
  font-size: 0.875rem;
  cursor: pointer;
  transition: all 0.2s ease;
}

.btn-cancel-order:hover:not(:disabled) {
  background: rgba(239, 68, 68, 0.4);
}

.btn-cancel-order:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* 我的预测 */
.my-predictions-section {
  background: linear-gradient(145deg, #0f172a, #000000);
  border: 1px solid #1e293b;
  border-radius: 1rem;
  padding: 1.5rem;
}

.predictions-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 1rem;
}

.prediction-card {
  background-color: #000000;
  border: 1px solid #334155;
  border-radius: 0.5rem;
  padding: 1rem;
  transition: all 0.2s;
}

.prediction-card:hover {
  border-color: #f97316;
  transform: translateY(-2px);
}

.prediction-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1rem;
  padding-bottom: 0.75rem;
  border-bottom: 1px solid #1e293b;
}

.prediction-type {
  font-weight: 600;
  color: #e2e8f0;
}

.prediction-status {
  padding: 0.25rem 0.75rem;
  border-radius: 1rem;
  font-size: 0.8rem;
  font-weight: 600;
}

.prediction-status.active {
  background-color: #10b981;
  color: white;
}

.prediction-status.won {
  background-color: #3b82f6;
  color: white;
}

.prediction-status.lost {
  background-color: #ef4444;
  color: white;
}

.prediction-details {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin-bottom: 1rem;
}

.detail-row {
  display: flex;
  justify-content: space-between;
  color: #94a3b8;
  font-size: 0.9rem;
}

.detail-row .value {
  color: #e2e8f0;
  font-weight: 600;
}

.detail-row .profit {
  color: #10b981;
}

.prediction-time {
  font-size: 0.8rem;
  color: #64748b;
}

/* 订单结果样式 */
.prediction-card.order-win {
  border-color: #10b981;
  background: linear-gradient(145deg, rgba(16, 185, 129, 0.1), #000000);
}

.prediction-card.order-lose {
  border-color: #64748b;
  opacity: 0.7;
}

.prediction-result {
  padding: 0.25rem 0.5rem;
  border-radius: 0.25rem;
  font-size: 0.75rem;
  font-weight: 600;
}

.prediction-result.win {
  background: rgba(16, 185, 129, 0.2);
  color: #10b981;
}

.prediction-result.lose {
  background: rgba(100, 116, 139, 0.2);
  color: #64748b;
}

.detail-row .payout {
  color: #10b981;
  font-size: 1rem;
}

.prediction-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-top: 0.75rem;
  border-top: 1px solid #1e293b;
}

/* 领取收益按钮 */
.btn-claim {
  padding: 0.5rem 1rem;
  background: linear-gradient(135deg, #10b981, #059669);
  border: none;
  border-radius: 0.5rem;
  color: #fff;
  font-weight: 600;
  font-size: 0.85rem;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-claim:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(16, 185, 129, 0.4);
}

.btn-claim:disabled {
  opacity: 0.6;
  cursor: not-allowed;
  transform: none;
}

/* 取消订单按钮 */
.btn-cancel {
  padding: 0.5rem 1rem;
  background: linear-gradient(135deg, #ef4444, #dc2626);
  border: none;
  border-radius: 0.5rem;
  color: #fff;
  font-weight: 600;
  font-size: 0.85rem;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-cancel:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(239, 68, 68, 0.4);
}

.btn-cancel:disabled {
  opacity: 0.6;
  cursor: not-allowed;
  transform: none;
}

.btn-cashout {
  padding: 0.4rem 0.8rem;
  background: linear-gradient(135deg, #10b981, #059669);
  color: white;
  border: none;
  border-radius: 6px;
  font-size: 0.75rem;
  cursor: pointer;
  transition: all 0.2s ease;
  margin-left: 0.5rem;
}

.btn-cashout:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(16, 185, 129, 0.4);
}

.claimed-badge {
  padding: 0.5rem 1rem;
  background: rgba(16, 185, 129, 0.2);
  border-radius: 0.5rem;
  color: #10b981;
  font-size: 0.85rem;
  font-weight: 600;
}

.no-predictions {
  text-align: center;
  padding: 3rem;
  color: #64748b;
}

.no-predictions p {
  font-size: 1.1rem;
}

/* 球员卡片可点击 */
.player-card {
  cursor: pointer;
}

/* 球队统计表格 - 5列布局 */
.stats-row {
  grid-template-columns: 2fr 1fr 1fr 1fr 1fr;
}

/* 对阵信息居中 */
.match-result {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 1rem;
  margin-bottom: 0.5rem;
  color: #e2e8f0;
  font-weight: 600;
}

.match-teams {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 1rem;
  margin-bottom: 0.5rem;
  color: #e2e8f0;
  font-weight: 600;
}

/* 球员详情模态框 */
.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background-color: rgba(0, 0, 0, 0.8);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 2000;
  animation: fadeIn 0.2s ease;
}

@keyframes fadeIn {
  from {
    opacity: 0;
  }

  to {
    opacity: 1;
  }
}

.player-modal {
  background: linear-gradient(145deg, #000000, #000000);
  border: 1px solid #334155;
  border-radius: 1rem;
  width: 500px;
  max-width: 90%;
  position: relative;
  animation: slideUp 0.3s ease;
  box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.5);
}

@keyframes slideUp {
  from {
    transform: translateY(50px);
    opacity: 0;
  }

  to {
    transform: translateY(0);
    opacity: 1;
  }
}

.modal-close-btn {
  position: absolute;
  top: 1rem;
  right: 1rem;
  background: none;
  border: none;
  color: #94a3b8;
  font-size: 2rem;
  cursor: pointer;
  transition: all 0.2s;
  width: 40px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
}

.modal-close-btn:hover {
  background-color: rgba(239, 68, 68, 0.2);
  color: #ef4444;
}

.player-modal-content {
  padding: 2rem;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.player-avatar {
  margin-bottom: 1.5rem;
}

.avatar-circle {
  width: 100px;
  height: 100px;
  border-radius: 50%;
  background: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 3rem;
  font-weight: 700;
  color: #000000;
  box-shadow: 0 8px 16px rgba(249, 115, 22, 0.3);
}

.player-modal-name {
  font-size: 1.75rem;
  font-weight: 700;
  color: #f1f5f9;
  margin-bottom: 0.5rem;
  text-align: center;
}

.player-modal-team {
  font-size: 1.1rem;
  color: #f97316;
  margin-bottom: 2rem;
  text-align: center;
}

.player-details-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1rem;
  width: 100%;
}

.detail-item {
  background-color: #000000;
  border: 1px solid #334155;
  border-radius: 0.5rem;
  padding: 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  transition: all 0.2s;
}

.detail-item:hover {
  border-color: #f97316;
  transform: translateY(-2px);
}

.detail-label {
  color: #94a3b8;
  font-size: 0.85rem;
  font-weight: 500;
}

.detail-value {
  color: #e2e8f0;
  font-size: 1.1rem;
  font-weight: 700;
}

/* 比赛详情模态框样式 */
.match-modal {
  background: linear-gradient(145deg, #0f172a, #000000);
  border: 1px solid #334155;
  border-radius: 1rem;
  width: 800px;
  max-width: 95%;
  max-height: 90vh;
  position: relative;
  display: flex;
  flex-direction: column;
  animation: slideUp 0.3s ease;
  box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.5);
  overflow: hidden;
}

.match-modal-header {
  padding: 1.5rem 2rem;
  border-bottom: 1px solid #1e293b;
  background-color: rgba(0, 0, 0, 0.3);
}

.match-modal-title {
  font-size: 1.5rem;
  font-weight: 700;
  color: #f1f5f9;
  margin-bottom: 0.5rem;
}

.match-modal-subtitle {
  display: flex;
  align-items: center;
  gap: 1rem;
  color: #94a3b8;
  font-size: 1rem;
}

.match-wl {
  font-weight: 700;
  padding: 0.1rem 0.5rem;
  border-radius: 4px;
}

.match-wl.win {
  color: #10b981;
  background-color: rgba(16, 185, 129, 0.1);
}

.match-wl.loss {
  color: #ef4444;
  background-color: rgba(239, 68, 68, 0.1);
}

.match-stats-scroll {
  padding: 2rem;
  overflow-y: auto;
}

.match-stats-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 2rem;
}

.stat-group {
  background-color: #000000;
  border: 1px solid #334155;
  border-radius: 0.5rem;
  padding: 1rem;
}

.stat-group-title {
  font-size: 1.1rem;
  color: #f97316;
  margin-bottom: 1rem;
  padding-bottom: 0.5rem;
  border-bottom: 1px solid #1e293b;
}

.stat-item {
  display: flex;
  justify-content: space-between;
  margin-bottom: 0.75rem;
  font-size: 0.9rem;
}

.stat-item .label {
  color: #94a3b8;
}

.stat-item .value {
  color: #e2e8f0;
  font-weight: 600;
}

.stat-item .value.highlight {
  color: #f97316;
  font-size: 1.1rem;
}

/* 增加列表项点击手形 */
.history-match-card,
.future-match-card {
  cursor: pointer;
}

/* 下注进度指示器 */
.betting-progress {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem;
  background: rgba(249, 115, 22, 0.1);
  border: 1px solid rgba(249, 115, 22, 0.3);
  border-radius: 0.5rem;
  margin-bottom: 1rem;
}

.progress-step {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  opacity: 0.4;
  transition: all 0.3s;
}

.progress-step.active {
  opacity: 1;
}

.progress-step.done {
  opacity: 0.8;
}

.progress-step.done .step-icon {
  background: #10b981;
  border-color: #10b981;
}

.step-icon {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: #1e293b;
  border: 2px solid #f97316;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: 0.9rem;
  color: #f97316;
  transition: all 0.3s;
}

.progress-step.active .step-icon {
  background: #f97316;
  color: #fff;
  animation: pulse-step 1s infinite;
}

.step-text {
  font-size: 0.75rem;
  color: #94a3b8;
}

@keyframes pulse-step {
  0%, 100% { transform: scale(1); box-shadow: 0 0 0 0 rgba(249, 115, 22, 0.5); }
  50% { transform: scale(1.05); box-shadow: 0 0 0 8px rgba(249, 115, 22, 0); }
}

/* 赛后禁用状态 */
.btn-disabled {
  background: #64748b !important;
  cursor: not-allowed !important;
}

.btn-disabled:hover {
  background: #64748b !important;
  transform: none !important;
}

/* 赔率选项禁用样式 */
.odd-item.disabled-finished {
  opacity: 0.5;
  cursor: not-allowed;
}

.odd-item.disabled-finished:hover {
  transform: none;
  border-color: #1e293b;
}

/* =============== 赛后结果面板 =============== */
.betting-panel.is-finished {
  background: linear-gradient(145deg, #0f172a, #1e293b);
}

.match-result-panel {
  text-align: center;
}

.result-header {
  margin-bottom: 1.5rem;
}

.result-badge {
  display: inline-block;
  padding: 0.5rem 1.5rem;
  background: linear-gradient(135deg, #f97316, #ea580c);
  border-radius: 2rem;
  color: #fff;
  font-weight: 700;
  font-size: 1.1rem;
}

/* 最终比分 */
.final-score-display {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 1rem;
  margin-bottom: 1rem;
}

.team-score {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  padding: 1rem;
  background: rgba(255, 255, 255, 0.05);
  border-radius: 0.5rem;
  min-width: 100px;
}

.team-score.winner {
  background: rgba(16, 185, 129, 0.15);
  border: 1px solid #10b981;
}

.team-score .team-name {
  font-size: 0.9rem;
  color: #94a3b8;
}

.team-score .score {
  font-size: 2.5rem;
  font-weight: 700;
  color: #f1f5f9;
}

.team-score.winner .score {
  color: #10b981;
}

.score-divider {
  font-size: 2rem;
  font-weight: 700;
  color: #64748b;
}

/* 获胜方显示 */
.winner-display {
  margin-bottom: 1.5rem;
}

.winner-text {
  font-size: 1.2rem;
  color: #10b981;
  font-weight: 600;
}

/* 最终赔率 */
.final-odds {
  display: flex;
  justify-content: center;
  gap: 2rem;
  margin-bottom: 1.5rem;
}

.final-odds .odds-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.25rem;
  padding: 0.75rem 1.5rem;
  background: rgba(255, 255, 255, 0.05);
  border-radius: 0.5rem;
}

.final-odds .odds-item.odds-winner {
  background: rgba(249, 115, 22, 0.15);
  border: 1px solid #f97316;
}

.final-odds .odds-label {
  font-size: 0.85rem;
  color: #94a3b8;
}

.final-odds .odds-value {
  font-size: 1.3rem;
  font-weight: 700;
  color: #f97316;
}

/* 订单摘要 */
.orders-summary {
  background: rgba(255, 255, 255, 0.05);
  border-radius: 0.75rem;
  padding: 1rem;
  margin-bottom: 1rem;
}

.orders-summary h4 {
  margin: 0 0 1rem;
  color: #f1f5f9;
  font-size: 1rem;
}

.summary-stats {
  display: flex;
  justify-content: space-around;
  gap: 1rem;
}

.summary-stats .stat-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.25rem;
}

.summary-stats .stat-label {
  font-size: 0.8rem;
  color: #94a3b8;
}

.summary-stats .stat-value {
  font-size: 1rem;
  font-weight: 700;
  color: #e2e8f0;
}

.summary-stats .stat-value.win {
  color: #10b981;
}

.summary-stats .stat-value.payout {
  color: #f97316;
}
</style>
