<template>
  <div class="sport-detail">
    <!-- 返回按钮 -->
    <button class="back-button" @click="goBack">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="M19 12H5M12 19l-7-7 7-7" />
      </svg>
      {{ t("common.back") }}
    </button>

    <!-- 模拟控制面板 (测试功能) -->
    <div
      class="simulation-controls"
      v-if="(matchData as any).gameId || matchData.id"
    >
      <div class="sim-header">
        <span class="sim-label">{{ t("sportDetail.simulation.title") }}</span>
        <span class="sim-status" v-if="isSimulating">
          <span class="status-dot-active"></span>
          {{ t("sportDetail.simulation.running") }}
        </span>
      </div>
      <div class="sim-actions">
        <button
          class="sim-btn start"
          @click="startSimulation"
          :disabled="isSimulating"
        >
          {{ t("sportDetail.simulation.start") }}
        </button>
        <button
          class="sim-btn stop"
          @click="stopSimulation"
          :disabled="!isSimulating"
        >
          {{ t("sportDetail.simulation.stop") }}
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
          <span class="match-status" :class="matchData.status">{{
            getStatusText(matchData.status)
          }}</span>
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
            <h2 class="team-name">
              {{ teamInfo1?.info?.name || matchData.homeTeam.name }}
            </h2>
          </div>
          <div class="score-section">
            <div class="score">
              {{ matchData.score.home }} : {{ matchData.score.away }}
            </div>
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
            <h2 class="team-name">
              {{ teamInfo2?.info?.name || matchData.awayTeam.name }}
            </h2>
          </div>
        </div>
      </div>
    </div>

    <!-- 下注面板 + 赔率折线图 -->
    <div class="betting-chart-section">
      <!-- 左列：赔率折线图 + 我的预测 -->
      <div class="left-column">
        <!-- 赔率折线图 (复用 WinRateChart 组件) -->
        <div class="chart-section">
          <WinRateChart
            ref="oddsChartRef"
            :marketId="realMarketId || String(matchData.id)"
            :homeTeamName="matchData.homeTeam.name"
            :awayTeamName="matchData.awayTeam.name"
            :homeOdds="matchData.odds.home"
            :awayOdds="matchData.odds.away"
          />
        </div>

        <!-- 我的预测模块（左列内） -->
        <div class="my-predictions-section">
          <h3 class="section-title">{{ t("common.myPredictions") }}</h3>
          <div v-if="userOrders.length > 0" class="predictions-list">
            <div
              v-for="order in userOrders"
              :key="order.id"
              class="prediction-card"
              :class="{
                'order-win': order.result === 'win',
                'order-lose': order.result === 'lose',
              }"
            >
              <div class="prediction-header">
                <span class="prediction-type">{{ order.type }}</span>
                <span class="prediction-status" :class="order.status">{{
                  order.status
                }}</span>
                <span
                  v-if="order.result"
                  class="prediction-result"
                  :class="order.result"
                >
                  {{
                    order.result === "win"
                      ? t("sportDetail.prediction.win")
                      : t("sportDetail.prediction.lose")
                  }}
                </span>
              </div>
              <div class="prediction-details">
                <div class="detail-row">
                  <span>{{ t("common.betAmount") }}:</span>
                  <span class="value">{{ order.amount }} KMARK</span>
                </div>

                <!-- 赔率对比显示 -->
                <div class="odds-comparison" v-if="order.status === 'placed'">
                  <div class="odds-compare-row">
                    <div class="odds-item buy">
                      <span class="odds-label">买入赔率</span>
                      <span class="odds-value">@{{ order.odds }}</span>
                    </div>
                    <svg
                      class="odds-arrow"
                      xmlns="http://www.w3.org/2000/svg"
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                    >
                      <path d="M5 12h14M12 5l7 7-7 7" />
                    </svg>
                    <div class="odds-item current">
                      <span class="odds-label">当前赔率</span>
                      <span class="odds-value" :class="getOddsTrendClass(order)"
                        >@{{ getCurrentOdds(order) }}</span
                      >
                    </div>
                  </div>
                  <div class="odds-diff-info" :class="getOddsDiffClass(order)">
                    <span class="diff-label">{{ getOddsDiffText(order) }}</span>
                    <span class="diff-value">{{
                      calculateCurrentProfit(order)
                    }}</span>
                  </div>
                </div>

                <!-- 已结算订单显示结算赔率 -->
                <div
                  class="odds-settled"
                  v-else-if="order.status === 'settled'"
                >
                  <div class="detail-row">
                    <span>买入赔率:</span>
                    <span class="value">@{{ order.odds }}</span>
                  </div>
                  <div class="detail-row">
                    <span>结算赔率:</span>
                    <span class="value"
                      >@{{ (order as any).close_odds || order.odds }}</span
                    >
                  </div>
                </div>

                <!-- 其他状态显示单一赔率 -->
                <div class="detail-row" v-else>
                  <span>{{ t("common.odds") }}:</span>
                  <span class="value">{{ order.odds }}</span>
                </div>

                <div class="detail-row">
                  <span>{{ t("common.leverage") }}:</span>
                  <span class="value">{{ order.leverage }}x</span>
                </div>
                <div class="detail-row" v-if="order.result !== 'win'">
                  <span>{{ t("common.potentialProfit") }}:</span>
                  <span class="value profit"
                    >{{ order.potentialProfit }} KMARK</span
                  >
                </div>
                <div class="detail-row" v-if="order.result === 'win'">
                  <span>{{ t("sportDetail.prediction.claimableProfit") }}</span>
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
                  <span v-if="cancellingOrderId === order.id">{{
                    t("sportDetail.prediction.cancelling")
                  }}</span>
                  <span v-else>{{
                    t("sportDetail.prediction.cancelOrder")
                  }}</span>
                </button>

                <!-- 平仓按钮（仅限placed状态） -->
                <button
                  v-if="order.status === 'placed'"
                  class="btn-cashout"
                  @click="handleCashOutOrder(order)"
                >
                  {{ t("sportDetail.prediction.cashOut") }}
                </button>

                <!-- 赛后获胜订单显示领取按钮 -->
                <button
                  v-if="
                    isMatchFinished && order.result === 'win' && !order.claimed
                  "
                  class="btn-claim"
                  :disabled="claimingOrderId === order.id"
                  @click="handleClaimOrder(order.id)"
                >
                  <span v-if="claimingOrderId === order.id">{{
                    t("sportDetail.prediction.claiming")
                  }}</span>
                  <span v-else>{{
                    t("sportDetail.prediction.claimProfit")
                  }}</span>
                </button>
                <span v-if="order.claimed" class="claimed-badge">{{
                  t("sportDetail.prediction.claimed")
                }}</span>
              </div>
            </div>
          </div>
          <div v-else class="no-predictions">
            <p>{{ t("common.noPredictions") }}</p>
          </div>
        </div>
      </div>

      <!-- 下注面板 -->
      <div
        class="betting-panel"
        :class="{ 'is-betting': isBetting, 'is-finished': isMatchFinished }"
      >
        <!-- =============== 赛后结果面板 =============== -->
        <template v-if="isMatchFinished">
          <div class="match-result-panel">
            <div class="result-header">
              <span class="result-badge">{{
                t("sportDetail.result.finished")
              }}</span>
            </div>

            <!-- 最终比分 -->
            <div class="final-score-display">
              <div
                class="team-score"
                :class="{ winner: matchData.score.home > matchData.score.away }"
              >
                <span class="team-name">{{ matchData.homeTeam.name }}</span>
                <span class="score">{{ matchData.score.home }}</span>
              </div>
              <span class="score-divider">:</span>
              <div
                class="team-score"
                :class="{ winner: matchData.score.away > matchData.score.home }"
              >
                <span class="score">{{ matchData.score.away }}</span>
                <span class="team-name">{{ matchData.awayTeam.name }}</span>
              </div>
            </div>

            <!-- 获胜方 -->
            <div class="winner-display">
              <span
                v-if="matchData.score.home > matchData.score.away"
                class="winner-text"
              >
                {{
                  t("sportDetail.result.winner", {
                    team: matchData.homeTeam.name,
                  })
                }}
              </span>
              <span
                v-else-if="matchData.score.away > matchData.score.home"
                class="winner-text"
              >
                {{
                  t("sportDetail.result.winner", {
                    team: matchData.awayTeam.name,
                  })
                }}
              </span>
              <span v-else class="winner-text">{{
                t("sportDetail.result.draw")
              }}</span>
            </div>

            <!-- 最终赔率 -->
            <div class="final-odds">
              <div
                class="odds-item"
                :class="{
                  'odds-winner': matchData.score.home > matchData.score.away,
                }"
              >
                <span class="odds-label">{{ matchData.homeTeam.name }}</span>
                <span class="odds-value">{{
                  matchData.odds.home.toFixed(2)
                }}</span>
              </div>
              <div
                class="odds-item"
                :class="{
                  'odds-winner': matchData.score.away > matchData.score.home,
                }"
              >
                <span class="odds-label">{{ matchData.awayTeam.name }}</span>
                <span class="odds-value">{{
                  matchData.odds.away.toFixed(2)
                }}</span>
              </div>
            </div>

            <!-- 用户订单摘要 -->
            <div v-if="userOrders.length > 0" class="orders-summary">
              <h4>{{ t("sportDetail.result.myResults") }}</h4>
              <div class="summary-stats">
                <div class="stat-item">
                  <span class="stat-label">{{
                    t("sportDetail.result.totalBet")
                  }}</span>
                  <span class="stat-value"
                    >{{
                      userOrders
                        .reduce((sum, o) => sum + o.amount, 0)
                        .toFixed(2)
                    }}
                    KMARK</span
                  >
                </div>
                <div class="stat-item">
                  <span class="stat-label">{{
                    t("sportDetail.result.winOrders")
                  }}</span>
                  <span class="stat-value win"
                    >{{ userOrders.filter((o) => o.result === "win").length }}
                    {{ t("sportDetail.result.orders") }}</span
                  >
                </div>
                <div class="stat-item">
                  <span class="stat-label">{{
                    t("sportDetail.result.claimable")
                  }}</span>
                  <span class="stat-value payout"
                    >{{
                      userOrders
                        .filter((o) => o.result === "win" && !o.claimed)
                        .reduce((sum, o) => sum + o.payout, 0)
                        .toFixed(2)
                    }}
                    KMARK</span
                  >
                </div>
              </div>
            </div>

            <!-- 余额显示 -->
            <div class="balance-display" v-if="userStore.isLoggedIn">
              <span class="balance-label">{{
                t("sportDetail.result.currentBalance")
              }}</span>
              <span class="balance-value"
                >{{ kmarkBalance.toFixed(2) }} KMARK</span
              >
              <button
                class="refresh-btn"
                @click="fetchKmarkBalance"
                :disabled="isLoadingBalance"
              >
                {{ isLoadingBalance ? "..." : "↻" }}
              </button>
            </div>
          </div>
        </template>

        <!-- =============== 赛前/赛中下注面板 =============== -->
        <template v-else>
          <h3 class="panel-title">{{ t("common.bettingPanel") }}</h3>

          <!-- 余额显示 -->
          <div class="balance-display" v-if="userStore.isLoggedIn">
            <span class="balance-label">{{
              t("sportDetail.balance.label")
            }}</span>
            <span class="balance-value"
              >{{ kmarkBalance.toFixed(2) }} KMARK</span
            >
            <button
              class="refresh-btn"
              @click="fetchKmarkBalance"
              :disabled="isLoadingBalance"
            >
              {{ isLoadingBalance ? "..." : "↻" }}
            </button>
          </div>

          <!-- 连接状态指示器 -->
          <div class="connection-status" :class="sseConnectionStatus">
            <span class="status-dot"></span>
            <span class="status-text">{{
              sseConnectionStatus === "connected"
                ? t("sportDetail.connection.connected")
                : sseConnectionStatus === "connecting"
                  ? t("sportDetail.connection.connecting")
                  : sseConnectionStatus === "reconnecting"
                    ? t("sportDetail.connection.reconnecting")
                    : t("sportDetail.connection.disconnected")
            }}</span>
          </div>

          <div class="odds-display">
            <div
              class="odd-item"
              :class="{
                selected: selectedOption === 1,
                'odds-up': oddsChange.home > 0,
                'odds-down': oddsChange.home < 0,
              }"
              @click="!isBetting && (selectedOption = 1)"
            >
              <span class="odd-label">{{ matchData.homeTeam.name }}</span>
              <span class="odd-value">{{
                matchData.odds.home.toFixed(2)
              }}</span>
              <span v-if="oddsChange.home !== 0" class="odds-indicator">
                {{ oddsChange.home > 0 ? "▲" : "▼" }}
              </span>
            </div>
            <div class="odd-item disabled">
              <span class="odd-label">{{ t("common.draw") }}</span>
              <span class="odd-value">{{ matchData.odds.draw }}</span>
            </div>
            <div
              class="odd-item"
              :class="{
                selected: selectedOption === 2,
                'odds-up': oddsChange.away > 0,
                'odds-down': oddsChange.away < 0,
              }"
              @click="!isBetting && (selectedOption = 2)"
            >
              <span class="odd-label">{{ matchData.awayTeam.name }}</span>
              <span class="odd-value">{{
                matchData.odds.away.toFixed(2)
              }}</span>
              <span v-if="oddsChange.away !== 0" class="odds-indicator">
                {{ oddsChange.away > 0 ? "▲" : "▼" }}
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
              >
                {{ t("sportDetail.orderType.market") }}
              </button>
              <button
                class="type-tab"
                :class="{ active: orderType === 'limit' }"
                @click="orderType = 'limit'"
                :disabled="isBetting"
              >
                {{ t("sportDetail.orderType.limit") }}
              </button>
            </div>
          </div>

          <!-- 限价单目标赔率 -->
          <div v-if="orderType === 'limit'" class="limit-odds-section">
            <label class="input-label">{{
              t("sportDetail.orderType.targetOdds")
            }}</label>
            <input
              v-model.number="limitOdds"
              type="number"
              step="0.01"
              min="1.01"
              class="bet-input"
              :placeholder="t('sportDetail.orderType.enterTargetOdds')"
              :disabled="isBetting"
            />
            <div class="limit-hint">
              {{
                t("sportDetail.orderType.whenOddsReach", {
                  odds: limitOdds.toFixed(2),
                })
              }}
            </div>
          </div>

          <div class="bet-amount-section">
            <label class="input-label">{{ t("common.betAmount") }}</label>
            <div class="amount-input-wrapper">
              <input
                v-model="betAmount"
                type="number"
                class="bet-input"
                :placeholder="t('common.enterAmount')"
                :disabled="isBetting"
                :class="{ 'input-error': betAmount * leverage > kmarkBalance }"
              />
            </div>
            <!-- 金额快捷选择 -->
            <div class="amount-shortcuts">
              <button
                class="amount-shortcut-btn"
                @click="!isBetting && (betAmount = 10)"
              >
                $10
              </button>
              <button
                class="amount-shortcut-btn"
                @click="!isBetting && (betAmount = 50)"
              >
                $50
              </button>
              <button
                class="amount-shortcut-btn"
                @click="!isBetting && (betAmount = 100)"
              >
                $100
              </button>
              <button
                class="amount-shortcut-btn"
                @click="
                  !isBetting &&
                  (betAmount = Math.floor(kmarkBalance / leverage))
                "
              >
                Max
              </button>
            </div>

            <div
              v-if="betAmount * leverage > kmarkBalance"
              class="amount-warning"
            >
              {{
                t("sportDetail.balance.exceed", {
                  amount: (betAmount * leverage).toFixed(2),
                })
              }}
            </div>
          </div>

          <div class="leverage-section">
            <label class="input-label"
              >{{ t("common.leverage") }}: {{ leverage }}x</label
            >
            <input
              v-model="leverage"
              type="range"
              min="1"
              max="10"
              step="0.5"
              class="leverage-slider"
              :disabled="isBetting"
            />
            <div v-if="leverage >= 5" class="leverage-warning">
              {{ t("sportDetail.leverage.warning") }}
            </div>
            <div class="leverage-marks">
              <span>1x</span>
              <span>5x</span>
              <span>10x</span>
            </div>
            <!-- 实际投入显示 -->
            <div class="actual-invest">
              {{ t("sportDetail.leverage.actualInvest") }}
              <strong>{{ (betAmount * leverage).toFixed(2) }} KMARK</strong>
            </div>
          </div>

          <div class="potential-profit">
            <span>{{ t("common.potentialProfit") }}:</span>
            <span class="profit-amount">${{ calculateProfit() }}</span>
          </div>

          <!-- 止盈止损设置 -->
          <TpSlPanel
            :currentOdds="
              selectedTeam === 'home'
                ? matchData.odds.home
                : matchData.odds.away
            "
            :betAmount="betAmount"
            :leverage="leverage"
            :isMatchFinished="isMatchFinished"
            @update:tpsl="handleTpSlUpdate"
          />

          <!-- 下注进度指示器 -->
          <div v-if="isBetting" class="betting-progress">
            <div
              class="progress-step"
              :class="{ active: bettingStep >= 1, done: bettingStep > 1 }"
            >
              <span class="step-icon">1</span>
              <span class="step-text">{{
                t("sportDetail.progress.step1")
              }}</span>
            </div>
            <div
              class="progress-step"
              :class="{ active: bettingStep >= 2, done: bettingStep > 2 }"
            >
              <span class="step-icon">2</span>
              <span class="step-text">{{
                t("sportDetail.progress.step2")
              }}</span>
            </div>
            <div
              class="progress-step"
              :class="{ active: bettingStep >= 3, done: bettingStep > 3 }"
            >
              <span class="step-icon">3</span>
              <span class="step-text">{{
                t("sportDetail.progress.step3")
              }}</span>
            </div>
          </div>

          <div class="action-buttons">
            <button
              class="btn-confirm"
              @click="confirmBet"
              :disabled="
                isBetting ||
                betAmount <= 0 ||
                betAmount * leverage > kmarkBalance
              "
            >
              <span v-if="isBetting" class="btn-loading">
                <span class="spinner"></span>
                {{ bettingStatus }}
              </span>
              <span v-else>{{
                orderType === "limit"
                  ? t("sportDetail.button.submitLimit")
                  : t("common.confirmBet")
              }}</span>
            </button>
          </div>
        </template>
      </div>
    </div>

    <!-- 赔率分析面板 -->
    <div class="odds-analysis-section">
      <OddsAnalysisPanel
        :homeOdds="matchData.odds.home"
        :awayOdds="matchData.odds.away"
        :homeTeam="matchData.homeTeam.name"
        :awayTeam="matchData.awayTeam.name"
      />

      <!-- 赔率走势图 -->
      <OddsTrendChart
        :marketId="String(matchData.id)"
        :homeTeam="matchData.homeTeam.name"
        :awayTeam="matchData.awayTeam.name"
      />
    </div>

    <!-- 球队详情模块 -->
    <div class="team-details-section">
      <div class="team-detail-card">
        <h3 class="section-title">
          {{ matchData.homeTeam.name }} ({{ t("common.home") }})
        </h3>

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

        <h4 class="subsection-title">{{ t("common.lineup") }}</h4>
        <div class="lineup-grid">
          <div
            v-for="player in teamInfo1?.players || []"
            :key="player.id"
            class="player-card"
            @click="openPlayerModal(player, teamInfo1?.info?.name)"
          >
            <div
              class="player-avatar-small"
              style="position: relative; overflow: hidden"
            >
              {{ player.name.charAt(0) }}
              <img
                :src="`https://cdn.nba.com/headshots/nba/latest/1040x760/${player.id}.png`"
                @error="
                  (e) => ((e.target as HTMLElement).style.display = 'none')
                "
                style="
                  position: absolute;
                  top: 0;
                  left: 0;
                  width: 100%;
                  height: 100%;
                  object-fit: cover;
                "
              />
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
        <h3 class="section-title">
          {{ matchData.awayTeam.name }} ({{ t("common.away") }})
        </h3>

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

        <h4 class="subsection-title">{{ t("common.lineup") }}</h4>
        <div class="lineup-grid">
          <div
            v-for="player in teamInfo2?.players || []"
            :key="player.id"
            class="player-card"
            @click="openPlayerModal(player, teamInfo2?.info?.name)"
          >
            <div
              class="player-avatar-small"
              style="position: relative; overflow: hidden"
            >
              {{ player.name.charAt(0) }}
              <img
                :src="`https://cdn.nba.com/headshots/nba/latest/1040x760/${player.id}.png`"
                @error="
                  (e) => ((e.target as HTMLElement).style.display = 'none')
                "
                style="
                  position: absolute;
                  top: 0;
                  left: 0;
                  width: 100%;
                  height: 100%;
                  object-fit: cover;
                "
              />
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
        <span>{{ t("sportDetail.history.title") }}</span>
        <span class="collapse-icon">▼</span>
      </summary>
      <div class="matchup-section">
        <div class="history-matches">
          <h4 class="subsection-title">
            {{
              t("sportDetail.history.recentRecord", {
                team: matchData.homeTeam.name,
              })
            }}
          </h4>
          <div class="match-list">
            <div
              v-for="match in historicalMatch1?.data || []"
              :key="match.id"
              class="history-match-card"
              @click="openMatchModal(match)"
            >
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
          <h4 class="subsection-title">
            {{
              t("sportDetail.history.recentRecord", {
                team: matchData.awayTeam.name,
              })
            }}
          </h4>
          <div class="match-list">
            <div
              v-for="match in historicalMatch2?.data || []"
              :key="match.id"
              class="future-match-card"
              @click="openMatchModal(match)"
            >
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
    <div
      class="limit-orders-section"
      v-if="pendingLimitOrders.length > 0 && !isMatchFinished"
    >
      <h3 class="section-title">{{ t("sportDetail.limitOrder.title") }}</h3>
      <div class="limit-orders-list">
        <div
          v-for="order in pendingLimitOrders"
          :key="order.id"
          class="limit-order-card"
        >
          <div class="limit-order-header">
            <span class="order-team">{{ order.type }}</span>
            <span class="order-status pending">{{
              t("sportDetail.limitOrder.pending")
            }}</span>
          </div>
          <div class="limit-order-body">
            <div class="odds-compare">
              <div class="target-odds">
                <span class="label">{{
                  t("sportDetail.limitOrder.targetOdds")
                }}</span>
                <span class="value">{{
                  order.limitOdds?.toFixed(2) || "--"
                }}</span>
              </div>
              <div class="odds-arrow">→</div>
              <div class="current-odds">
                <span class="label">{{
                  t("sportDetail.limitOrder.currentOdds")
                }}</span>
                <span class="value">{{ matchData.odds.home.toFixed(2) }}</span>
              </div>
            </div>
            <div class="order-amount">
              <span>{{ t("sportDetail.limitOrder.amount") }}</span>
              <strong>{{ order.amount }} KMARK</strong>
            </div>
            <div class="order-progress">
              <div
                class="progress-bar"
                :style="{ width: calculateLimitOrderProgress(order) + '%' }"
              ></div>
            </div>
            <div class="progress-text">
              {{ t("sportDetail.limitOrder.distance") }}
              {{ calculateOddsDistance(order) }}
            </div>
          </div>
          <div class="limit-order-footer">
            <span class="order-time">{{ order.time }}</span>
            <button
              class="btn-cancel-order"
              :disabled="cancellingOrderId === order.id"
              @click="handleCancelLimitOrder(order.id)"
            >
              <span v-if="cancellingOrderId === order.id">{{
                t("sportDetail.limitOrder.cancelling")
              }}</span>
              <span v-else>{{ t("sportDetail.limitOrder.cancel") }}</span>
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- 球员详情模态框 -->
    <PlayerModal
      :visible="showPlayerModal"
      :player="selectedPlayer"
      :team-name="selectedPlayerTeam"
      @close="closePlayerModal"
    />
  </div>

  <!-- 比赛详情模态框 -->
  <MatchStatsModal
    :visible="showMatchModal"
    :match="selectedMatch"
    @close="closeMatchModal"
  />

  <!-- 平仓确认弹窗 -->
  <CashOutDialog
    :visible="showCashOutDialog"
    :quote="cashOutDialogQuote"
    :orderInfo="cashOutDialogOrder"
    @close="closeCashOutDialog"
    @confirm="confirmCashOut"
  />
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed, watch } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import * as echarts from "echarts";
import CashOutDialog from "../../components/CashOutDialog.vue";
import OddsAnalysisPanel from "../../components/sport/OddsAnalysisPanel.vue";
import TpSlPanel from "../../components/sport/TpSlPanel.vue";
import PlayerModal from "../../components/sport/PlayerModal.vue";
import MatchStatsModal from "../../components/sport/MatchStatsModal.vue";
import WinRateChart from "../../components/sport/WinRateChart.vue";

const { t, locale } = useI18n();
const router = useRouter();

// 返回上一页
const goBack = () => {
  router.back();
};

// 球员模态框
const showPlayerModal = ref(false);
const selectedPlayer = ref<any>(null);
const selectedPlayerTeam = ref("");

const openPlayerModal = (player: any, teamName: string) => {
  selectedPlayer.value = player;
  selectedPlayerTeam.value = teamName;
  showPlayerModal.value = true;
};

const closePlayerModal = () => {
  showPlayerModal.value = false;
  selectedPlayer.value = null;
  selectedPlayerTeam.value = "";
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


// ECharts 图表相关
const chartRef = ref<HTMLElement | null>(null);
const chartInstance = ref<echarts.ECharts | null>(null);
const MAX_CHART_POINTS = 200; // 图表最大数据点数

// 下注数据
const betAmount = ref(100);

// 止盈止损设置
const tpSlSettings = ref<{
  takeProfitOdds: number | null;
  stopLossOdds: number | null;
}>({
  takeProfitOdds: null,
  stopLossOdds: null,
});

// 处理止盈止损更新
function handleTpSlUpdate(settings: {
  takeProfitOdds: number | null;
  stopLossOdds: number | null;
}) {
  tpSlSettings.value = settings;
  console.log("TP/SL settings updated:", settings);
}
const leverage = ref(1);
const selectedOption = ref<1 | 2>(1); // 1=主队, 2=客队
const selectedTeam = computed(() =>
  selectedOption.value === 1 ? "home" : "away",
);
const isBetting = ref(false); // 下注中状态
const bettingStatus = ref(""); // 下注状态文本

// KMARK 余额
const kmarkBalance = ref(0);
const isLoadingBalance = ref(false);

// 赔率变化追踪
const oddsChange = ref({ home: 0, away: 0 });

// 处理 Logo 加载失败
function handleLogoError(e: Event) {
  const img = e.target as HTMLImageElement;
  img.style.display = "none";
}

// 限价单相关
const orderType = ref<"market" | "limit">("market"); // 订单类型
const limitOdds = ref(2.0); // 限价单目标赔率

// 比赛阶段计算属性
const isMatchFinished = computed(
  () =>
    matchData.value.status === "finished" || matchData.value.status === "final",
);
// const isMatchLive = computed(() => matchData.value.status === 'live');
// const isMatchPre = computed(() =>
//   matchData.value.status === 'upcoming' ||
//   matchData.value.status === 'pre'
// );

// 内部市场 ID (DB Primary Key)
const internalMarketId = ref<number>(0);

// 下注进度步骤
const bettingStep = ref(0); // 0=未开始, 1=获取签名, 2=钱包签名, 3=提交订单, 4=完成

// 获取 KMARK 余额
async function fetchKmarkBalance() {
  if (!userStore.walletAddress) return;

  isLoadingBalance.value = true;
  try {
    const response = await fetch(
      `/api/v1/wallets/${userStore.walletAddress}/kmark_balance`,
    );
    const result = await response.json();
    if (result.success && result.data) {
      kmarkBalance.value = parseFloat(result.data.amount) || 0;
    }
  } catch (error) {
    console.error("获取余额失败:", error);
  } finally {
    isLoadingBalance.value = false;
  }
}

// 用户订单（我的预测）
const userOrders = ref<
  Array<{
    id: number;
    type: string;
    status: string;
    result: string | null; // 订单结果: win / lose / null
    amount: number;
    odds: number;
    leverage: number;
    potentialProfit: number;
    payout: number; // 可领取金额
    claimed: boolean; // 是否已领取
    claimId: number | null; // 领取记录 ID
    time: string;
    orderType?: string; // 订单类型: market / limit
    limitOdds?: number; // 限价单目标赔率
    filledAt?: string | null; // 限价单成交时间
    option?: number; // 选项: 1=主队, 2=客队
  }>
>([]);

// 领取中的订单 ID
const claimingOrderId = ref<number | null>(null);

// 取消中的订单 ID
const cancellingOrderId = ref<number | null>(null);

// 挂单中的限价单（从 userOrders 中过滤）
const pendingLimitOrders = computed(() => {
  return userOrders.value.filter(
    (order) =>
      order.orderType === "limit" &&
      order.status === "placed" &&
      !order.filledAt,
  );
});

// 计算限价单距离目标的进度
function calculateLimitOrderProgress(order: any): number {
  if (!order.limitOdds) return 0;
  const currentOdds =
    order.option === 1 ? matchData.value.odds.home : matchData.value.odds.away;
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
  if (!order.limitOdds) return "--";
  const currentOdds =
    order.option === 1 ? matchData.value.odds.home : matchData.value.odds.away;
  const diff = order.limitOdds - currentOdds;
  if (diff <= 0) return "已达标";
  return `${diff.toFixed(2)}`;
}

// 取消限价单
async function handleCancelLimitOrder(orderId: number) {
  if (!userStore.walletAddress) {
    ElMessage.warning("请先连接钱包");
    return;
  }

  // 添加二次确认
  try {
    await ElMessageBox.confirm(
      "确定要取消这笔挂单吗？取消后冻结金额将退还到您的账户。",
      "取消挂单确认",
      {
        confirmButtonText: "确认取消",
        cancelButtonText: "保留挂单",
        type: "warning",
      },
    );
  } catch {
    return; // 用户点击取消
  }

  cancellingOrderId.value = orderId;

  try {
    const response = await fetch(`/api/v1/orders/${orderId}`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
    });

    const result = await response.json();

    if (result.success) {
      ElMessage.success("限价单已取消，冻结金额已退还");
      // 刷新订单列表
      await fetchUserOrders(realMarketId.value);
      // 刷新余额（退款已到账）
      await fetchKmarkBalance();
    } else {
      ElMessage.error(result.message || "取消失败");
    }
  } catch (error: any) {
    console.error("取消限价单失败:", error);
    ElMessage.error(`取消失败: ${error.message || "未知错误"}`);
  } finally {
    cancellingOrderId.value = null;
  }
}

// 取消市价订单（带确认对话框）
async function handleCancelOrder(order: {
  id: number;
  amount: number;
  type: string;
}) {
  if (!userStore.walletAddress) {
    ElMessage.warning("请先连接钱包");
    return;
  }

  try {
    // 确认对话框
    await ElMessageBox.confirm(
      `确定要取消这笔订单吗？\n\n下注选项: ${order.type}\n下注金额: ${order.amount} KMARK\n\n取消后金额将退还到您的账户。`,
      "取消订单确认",
      {
        confirmButtonText: "确认取消",
        cancelButtonText: "保留订单",
        type: "warning",
      },
    );

    cancellingOrderId.value = order.id;

    // 调用取消API
    const result = await cancelOrder(
      order.id,
      userStore.walletAddress,
      userStore.token || undefined,
    );

    ElMessage.success(
      `订单已取消，${result.close_price || order.amount} KMARK 已退还`,
    );
    // 刷新订单列表
    await fetchUserOrders(realMarketId.value);
    // 刷新余额
    await fetchKmarkBalance();
  } catch (error: any) {
    if (error === "cancel") {
      // 用户点击了"保留订单"
      return;
    }
    console.error("取消订单失败:", error);
    ElMessage.error(`取消失败: ${error.message || "未知错误"}`);
  } finally {
    cancellingOrderId.value = null;
  }
}

// 平仓弹窗状态
const showCashOutDialog = ref(false);
const cashOutDialogQuote = ref<CashOutQuote | null>(null);
const cashOutDialogOrder = ref<{ id: number; type: string; amount: number }>({
  id: 0,
  type: "",
  amount: 0,
});
const cashOutDialogRef = ref<InstanceType<typeof CashOutDialog> | null>(null);

// 平仓指定订单（使用新组件）
async function handleCashOutOrder(order: {
  id: number;
  amount: number;
  type: string;
  leverage: number;
}) {
  if (!userStore.walletAddress) {
    ElMessage.warning("请先连接钱包");
    return;
  }

  try {
    // 1. 获取平仓报价
    ElMessage.info("正在获取平仓报价...");
    const quote = await getCashOutQuote(order.id, userStore.walletAddress);

    // 2. 设置弹窗数据并打开
    cashOutDialogQuote.value = quote;
    cashOutDialogOrder.value = {
      id: order.id,
      type: order.type,
      amount: order.amount,
    };
    showCashOutDialog.value = true;
  } catch (error: any) {
    console.error("获取平仓报价失败:", error);
    ElMessage.error(`获取报价失败: ${error.message || "未知错误"}`);
  }
}

// 关闭平仓弹窗
function closeCashOutDialog() {
  showCashOutDialog.value = false;
  cashOutDialogRef.value?.resetSubmitting();
}

// 确认平仓
async function confirmCashOut(slippageBps: number) {
  if (!cashOutDialogQuote.value || !userStore.walletAddress) return;

  try {
    ElMessage.info("正在执行平仓...");
    const result = await executeCashOut(
      cashOutDialogOrder.value.id,
      userStore.walletAddress,
      cashOutDialogQuote.value.cash_out_value,
      slippageBps,
      userStore.token || undefined,
    );

    const resultProfitSign = result.profit >= 0 ? "+" : "";
    ElMessage.success(
      `平仓成功！获得 ${result.cash_out_value.toFixed(2)} KMARK (${resultProfitSign}${result.profit.toFixed(2)})`,
    );

    // 刷新数据
    await fetchUserOrders(realMarketId.value);
    await fetchKmarkBalance();
  } catch (error: any) {
    console.error("平仓失败:", error);
    ElMessage.error(`平仓失败: ${error.message || "未知错误"}`);
  } finally {
    closeCashOutDialog();
  }
}

// 获取用户在当前比赛的订单
async function fetchUserOrders(marketId: string) {
  if (!userStore.walletAddress) return;

  try {
    const response = await fetch(
      `/api/v1/users/${userStore.walletAddress}/orders`,
    );
    const result = await response.json();

    if (result.success && result.data) {
      // API 返回结构是 { success: true, data: { orders: [], ... } }
      const allOrders = result.data.orders || [];

      console.log("[fetchUserOrders] marketId参数:", marketId);
      console.log(
        "[fetchUserOrders] 所有订单:",
        allOrders.map((o: any) => ({
          id: o.id,
          market_id: o.market_id,
          fixture_id: o.fixture_id,
          api_match_id: o.api_match_id,
        })),
      );

      // 过滤当前比赛的订单 (使用 fixture_id 匹配业务ID，或 market_id 匹配内部ID)
      const orders = allOrders.filter(
        (o: any) =>
          String(o.fixture_id) === marketId ||
          String(o.market_id) === marketId ||
          (internalMarketId.value > 0 &&
            String(o.market_id) === String(internalMarketId.value)) ||
          String(o.api_match_id) === marketId,
      );

      console.log("[fetchUserOrders] 过滤后订单数:", orders.length);

      userOrders.value = orders.map((o: any) => {
        const amount = parseFloat(o.amount) || 0;
        const odds = parseFloat(o.odds) || 1;
        const profit = amount * odds - amount;
        const isSettled = o.status === "settled";
        const closePnl = o.close_pnl ? parseFloat(o.close_pnl) : null;
        const isWin = isSettled && closePnl !== null && closePnl > 0;

        // 状态显示映射
        const statusMap: Record<
          string,
          { label: string; color: string; icon: string }
        > = {
          pending: { label: "待成交", color: "#FFA500", icon: "⏳" },
          placed: { label: "进行中", color: "#22C55E", icon: "🟢" },
          cancelled: { label: "已取消", color: "#9CA3AF", icon: "⊘" },
          settled: isWin
            ? { label: "已结算-胜利", color: "#22C55E", icon: "✅" }
            : { label: "已结算-失败", color: "#EF4444", icon: "❌" },
          liquidated: { label: "已强平", color: "#F97316", icon: "⚡" },
          expired: { label: "已过期", color: "#9CA3AF", icon: "⏰" },
        };

        const statusInfo = statusMap[o.status] || {
          label: o.status,
          color: "#9CA3AF",
          icon: "?",
        };

        return {
          // 订单标识
          id: o.id,
          orderId: o.order_id,
          fixtureId: o.fixture_id,

          // 下单方向: 1=主队(Home), 2=客队(Away)
          option: o.option,
          optionLabel: o.option === 1 ? "主队" : "客队",
          betTeamName:
            o.option === 1
              ? matchData.value.homeTeam.name
              : matchData.value.awayTeam.name,
          type:
            o.option === 1
              ? matchData.value.homeTeam.name
              : matchData.value.awayTeam.name,

          // 金额
          amount: amount,
          odds: odds,
          oddsDisplay: `@ ${odds.toFixed(2)}`,
          leverage: o.leverage || 1,

          // 订单类型
          orderType: o.order_type || "market",
          orderTypeLabel: o.order_type === "limit" ? "限价单" : "市价单",
          limitOdds: o.limit_odds ? parseFloat(o.limit_odds) : undefined,
          filledAt: o.filled_at || null,

          // 状态
          status: o.status || "placed",
          statusLabel: statusInfo.label,
          statusColor: statusInfo.color,
          statusIcon: statusInfo.icon,
          result: isSettled ? (isWin ? "win" : "lose") : null,

          // 盈亏
          potentialProfit: parseFloat(profit.toFixed(2)),
          potentialPayout: parseFloat((amount * odds).toFixed(2)),
          closePnl: closePnl,
          pnlDisplay:
            closePnl !== null
              ? `${closePnl >= 0 ? "+" : ""}${closePnl.toFixed(2)} KMARK`
              : null,
          isProfit: closePnl !== null ? closePnl > 0 : null,
          payout: isWin ? parseFloat((amount * odds).toFixed(2)) : 0,

          // 结算
          closedAt: o.closed_at,
          claimed: o.claimed || o.payout_status === "completed",
          claimId: o.claim_id || null,
          claimable:
            isSettled &&
            isWin &&
            !(o.claimed || o.payout_status === "completed"),

          // 时间
          time: new Date(o.created_at).toLocaleString("zh-CN"),
          createdAt: o.created_at,

          // 操作权限
          actions: {
            canCancel: o.status === "placed" || o.status === "pending",
            canClaim:
              isSettled &&
              isWin &&
              !(o.claimed || o.payout_status === "completed"),
            canView: true,
          },
        };
      });
    }
  } catch (error) {
    console.error("获取订单失败:", error);
  }
}

// 领取订单收益
async function handleClaimOrder(orderId: number) {
  if (!userStore.walletAddress) {
    ElMessage.warning("请先连接钱包");
    return;
  }

  claimingOrderId.value = orderId;

  try {
    const result = await claimOrder(
      orderId,
      userStore.walletAddress,
      userStore.token || undefined,
    );
    console.log("领取结果:", result);

    ElMessage.success(
      `领取请求已提交！${result.estimatedTime ? `预计${result.estimatedTime}到账` : ""}`,
    );

    // 刷新订单列表
    if (realMarketId.value) {
      await fetchUserOrders(realMarketId.value);
    }

    // 刷新余额
    await fetchKmarkBalance();
  } catch (error: any) {
    console.error("领取失败:", error);
    ElMessage.error(`领取失败: ${error.message || "未知错误"}`);
  } finally {
    claimingOrderId.value = null;
  }
}

// 用户 Store
import { useUserStore } from "../../stores/user";
const userStore = useUserStore();

// 监听登录状态，自动获取余额
watch(
  () => userStore.isLoggedIn,
  (isLoggedIn) => {
    if (isLoggedIn) {
      fetchKmarkBalance();
    } else {
      kmarkBalance.value = 0;
    }
  },
  { immediate: true },
);

// 订单 API
import {
  createOrder,
  getSignMessageTemplate,
  claimOrder,
  cancelOrder,
  getCashOutQuote,
  executeCashOut,
  type CashOutQuote,
} from "../../api/orders";

// 实时赛事 API
import {
  getLiveView,
  createLiveWebSocket,
  getHistoryOdds,
  type SSEUpdateMessage,
} from "../../api/sportsLive";

// 实时市场数据
const realMarketId = ref<string>(""); // 真实的 market_id
const liveOdds = ref({ home: 0, away: 0 }); // 实时赔率
const liveScore = ref({ home: 0, away: 0 }); // 实时比分
const sseCloseFunc = ref<(() => void) | null>(null); // SSE 关闭函数
const sseConnectionStatus = ref<
  "connecting" | "connected" | "disconnected" | "reconnecting"
>("connecting"); // SSE 连接状态

// 页面状态
const isLoading = ref(true); // 页面加载状态
const homeTeamId = ref<number | null>(null); // 主队 NBA ID
const awayTeamId = ref<number | null>(null); // 客队 NBA ID

// Web3Modal
import { useWeb3ModalProvider } from "@web3modal/ethers5/vue";
import { ethers } from "ethers";

// 引入 Store
import { useSportDetailStore } from "../../stores/sportDetail";
import { storeToRefs } from "pinia";
import { useRoute } from "vue-router";

const route = useRoute();

const sportDetailStore = useSportDetailStore();
// storeToRefs 只用于响应式数据(refs),方法需要直接从 store 实例访问
const { matchData } = storeToRefs(sportDetailStore);
// 方法直接从 store 解构或访问: sportDetailStore.getGameTeam()
const { getGameTeam, getTeamInfo, historicalMatch } = sportDetailStore;

// 处理路由参数类型：将 string | string[] | undefined 转换为 string
const gameId = Array.isArray(route.params.id)
  ? route.params.id[0] || "1"
  : route.params.id || "1";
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
      historicalMatch2.value = await historicalMatch(
        gameteam.data.visitorTeamId,
      );

      // 使用 NBA API 数据填充 matchData（作为 initLiveData 的回退）
      if (teamInfo1.value?.info) {
        matchData.value.homeTeam.name = teamInfo1.value.info.name || "";
        matchData.value.homeTeam.short =
          teamInfo1.value.info.abbreviation ||
          teamInfo1.value.info.name?.substring(0, 3).toUpperCase() ||
          "";
      }
      if (teamInfo2.value?.info) {
        matchData.value.awayTeam.name = teamInfo2.value.info.name || "";
        matchData.value.awayTeam.short =
          teamInfo2.value.info.abbreviation ||
          teamInfo2.value.info.name?.substring(0, 3).toUpperCase() ||
          "";
      }

      // 使用 NBA API 比分 (优先从 gameteam)
      if (
        gameteam.data.homeScore !== undefined &&
        gameteam.data.homeScore > 0
      ) {
        matchData.value.score.home = gameteam.data.homeScore;
        matchData.value.score.away = gameteam.data.awayScore;
      } else {
        // 从 historicalMatch 数据中查找当前比赛的比分
        const currentGameId = gameId.replace(/^0+/, ""); // 去除前导零
        const allGames = [
          ...(historicalMatch1.value?.data || []),
          ...(historicalMatch2.value?.data || []),
        ];
        const currentGame = allGames.find((g: any) => {
          const gid = String(g.GAME_ID).replace(/^0+/, "");
          return gid === currentGameId;
        });

        if (
          currentGame &&
          (currentGame.HOME_SCORE > 0 || currentGame.AWAY_SCORE > 0)
        ) {
          // 判断主客队
          const isHomeTeam =
            String(currentGame.HOME_TEAM_ID) ===
            String(gameteam.data.homeTeamId);
          if (isHomeTeam) {
            matchData.value.score.home = currentGame.HOME_SCORE || 0;
            matchData.value.score.away = currentGame.AWAY_SCORE || 0;
          } else {
            matchData.value.score.home = currentGame.AWAY_SCORE || 0;
            matchData.value.score.away = currentGame.HOME_SCORE || 0;
          }
          console.log("从 historicalMatch 获取到比分:", matchData.value.score);
        }
      }

      // 使用 NBA API 状态
      if (gameteam.data.gameStatus) {
        const statusText = gameteam.data.gameStatus.toLowerCase();
        if (statusText.includes("final")) {
          matchData.value.status = "finished";
          matchData.value.time = "Final";
        } else if (statusText.includes("pm") || statusText.includes("am")) {
          matchData.value.status = "upcoming";
          matchData.value.time = gameteam.data.gameStatus;
        } else {
          matchData.value.status = "live";
          matchData.value.time = gameteam.data.gameStatus;
        }
      }

      console.log("init 完成:", {
        teamInfo1: teamInfo1.value,
        teamInfo2: teamInfo2.value,
        score: matchData.value.score,
        historicalMatch1: historicalMatch1.value,
        historicalMatch2: historicalMatch2.value,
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

    console.log("获取实时市场数据:", liveView);

    // 2. 保存真实的 market_id (去除前导零，确保与后端一致)
    realMarketId.value = String(parseInt(liveView.market_id, 10));
    // 保存内部 ID (如果后端返回了 id)
    if (liveView.id) {
      internalMarketId.value = liveView.id;
      console.log("Internal Market ID set to:", internalMarketId.value);
    }
    homeTeamId.value = liveView.homeTeamId || null;
    awayTeamId.value = liveView.awayTeamId || null;

    // 3. 更新 matchData - 球队信息
    matchData.value.homeTeam.name = liveView.homeTeam;
    matchData.value.awayTeam.name = liveView.awayTeam;
    matchData.value.homeTeam.short = liveView.homeTeam
      .substring(0, 3)
      .toUpperCase();
    matchData.value.awayTeam.short = liveView.awayTeam
      .substring(0, 3)
      .toUpperCase();

    // 4. 更新比分 (只有后端有有效比分时才更新，保护 NBA API 的比分)
    const hasLiveScore = liveView.homeScore > 0 || liveView.awayScore > 0;

    // 只有当后端返回有效比分时才更新
    if (hasLiveScore) {
      matchData.value.score.home = liveView.homeScore;
      matchData.value.score.away = liveView.awayScore;
      liveScore.value = { home: liveView.homeScore, away: liveView.awayScore };
    } else {
      // 保持当前比分，只更新 liveScore 引用当前值
      liveScore.value = {
        home: matchData.value.score.home,
        away: matchData.value.score.away,
      };
    }

    // 5. 更新状态和时间
    matchData.value.status = liveView.status;
    matchData.value.league = "NBA";

    // 更新比赛时间显示
    if (liveView.status === "live" && liveView.elapsedSecs > 0) {
      const mins = Math.floor(liveView.elapsedSecs / 60);
      const secs = liveView.elapsedSecs % 60;
      matchData.value.time = `${mins}:${String(secs).padStart(2, "0")}`;
    } else if (liveView.kickoff_time) {
      const kickoff = new Date(liveView.kickoff_time);
      matchData.value.time = kickoff.toLocaleTimeString("zh-CN", {
        hour: "2-digit",
        minute: "2-digit",
      });
    } else {
      matchData.value.time = "--:--";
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
        console.warn("获取主队信息失败:", e);
      }
    }

    if (liveView.awayTeamId) {
      try {
        const awayTeam = await getTeamInfo(String(liveView.awayTeamId));
        if (awayTeam) {
          teamInfo2.value = awayTeam;
        }
      } catch (e) {
        console.warn("获取客队信息失败:", e);
      }
    }

    // 8. 建立 WebSocket 连接（替代SSE）
    const closeFunc = createLiveWebSocket(
      liveView.market_id,
      (data: SSEUpdateMessage) => {
        // console.log('WebSocket 收到更新:', data);

        if (data.kind === "odds" && data.home && data.away) {
          // 追踪赔率变化
          const prevHome = matchData.value.odds.home;
          const prevAway = matchData.value.odds.away;

          // 更新实时赔率
          liveOdds.value = { home: data.home, away: data.away };
          matchData.value.odds.home = data.home;
          matchData.value.odds.away = data.away;

          // 计算变化方向（上涨=1，下跌=-1，不变=0）
          oddsChange.value = {
            home: data.home > prevHome ? 1 : data.home < prevHome ? -1 : 0,
            away: data.away > prevAway ? 1 : data.away < prevAway ? -1 : 0,
          };

          // 2秒后重置变化指示器
          setTimeout(() => {
            oddsChange.value = { home: 0, away: 0 };
          }, 2000);

          // 实时更新图表
          updateChartWithLiveOdds(data.home, data.away);
        } else if (data.kind === "scores" && typeof data.home === "number") {
          // 更新比分 (防止 0:0 覆盖已有比分)
          const newHome = data.home;
          const newAway = data.away || 0;
          const hasNewScore = newHome > 0 || newAway > 0;
          const hasCurrentScore =
            matchData.value.score.home > 0 || matchData.value.score.away > 0;

          if (hasNewScore || !hasCurrentScore) {
            liveScore.value = { home: newHome, away: newAway };
            matchData.value.score.home = newHome;
            matchData.value.score.away = newAway;
          }
        } else if (data.kind === "status") {
          // 处理状态变更
          const statusData = data as any;
          if (statusData.status === "final") {
            // 比赛结束 - 切换到赛后面板
            // console.log('🏆 比赛已结束:', statusData);
            matchData.value.status = "final";

            // 更新最终比分
            if (typeof statusData.home_score === "number") {
              matchData.value.score.home = statusData.home_score;
              matchData.value.score.away = statusData.away_score || 0;
            }

            // 刷新订单列表获取结算结果
            fetchUserOrders(realMarketId.value);

            // 显示结束通知
            ElMessage.success("🏆 比赛已结束，正在显示结算结果...");
          } else if (statusData.status) {
            // 其他状态 (如连接状态)
            sseConnectionStatus.value = statusData.status;
          }
        }
      },
      (_error) => {
        // console.error('SSE 错误:', error);
      },
    );

    sseCloseFunc.value = closeFunc;
  } catch (error) {
    console.error("初始化实时数据失败:", error);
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
onUnmounted(() => {
  if (sseCloseFunc.value) {
    sseCloseFunc.value();
    sseCloseFunc.value = null;
  }
});

// 计算潜在收益
const calculateProfit = () => {
  const odds =
    selectedOption.value === 1
      ? matchData.value.odds.home
      : matchData.value.odds.away;
  const profit = betAmount.value * leverage.value * (odds - 1);
  return profit.toFixed(2);
};

// 确认下注
const confirmBet = async () => {
  // 0. 检查比赛是否已结束
  if (isMatchFinished.value) {
    ElMessage.warning("市场已关闭，无法下注");
    return;
  }

  // 1. 验证钱包连接
  if (!userStore.isLoggedIn || !userStore.walletAddress) {
    ElMessage.warning(t("common.pleaseConnectWallet") || "请先连接钱包");
    return;
  }

  // 2. 验证输入
  if (betAmount.value <= 0) {
    ElMessage.warning(t("common.invalidAmount") || "请输入有效金额");
    return;
  }

  // 获取比赛的 market_id
  const marketIdStr =
    realMarketId.value ||
    String((matchData.value as any).marketId || matchData.value.id || gameId);
  const marketId = parseInt(marketIdStr, 10);
  if (!marketId || isNaN(marketId)) {
    ElMessage.error("无法获取市场信息，请刷新页面");
    return;
  }

  console.log("使用 market_id:", marketId);

  // 获取 Web3Modal Provider（统一使用）
  const { walletProvider } = useWeb3ModalProvider();
  if (!walletProvider.value) {
    ElMessage.error("钱包未连接，请刷新页面后重新连接");
    return;
  }

  isBetting.value = true;
  bettingStep.value = 1;
  bettingStatus.value = "检查授权状态...";

  try {
    // ========== 步骤1: 检查并完成授权（在签名之前） ==========
    const { needsApproval, approveKmark, getPlatformAddress } = await import(
      "../../utils/wallet"
    );
    const requiredAmount = betAmount.value * leverage.value;
    const needApprove = await needsApproval(
      userStore.walletAddress,
      requiredAmount,
    ).catch(() => true);

    if (needApprove) {
      bettingStatus.value = "需要授权平台扣款...";

      // 弹出提示 (不再阻断用户)
      ElMessage.info("首次下注需授权平台扣款，请在钱包中确认");

      bettingStatus.value = "请在钱包中确认授权...";

      // 执行授权（传入 walletProvider 确保使用正确的钱包）
      try {
        const platformAddress = getPlatformAddress();
        const { status } = await approveKmark(
          platformAddress,
          undefined,
          walletProvider.value,
        );

        if (status !== "confirmed") {
          throw new Error("授权交易失败");
        }

        ElMessage.success("授权成功！继续下注...");
        console.log("[confirmBet] Approval successful");

        // 刷新用户授权状态
        userStore.fetchApprovalStatus();
      } catch (approveError: any) {
        if (
          approveError.code === 4001 ||
          approveError.message.includes("取消")
        ) {
          ElMessage.warning("您取消了授权");
          return;
        }
        throw new Error(`授权失败: ${approveError.message}`);
      }
    }

    // ========== 步骤2: 获取签名消息模板 ==========
    bettingStep.value = 2;
    bettingStatus.value = "获取签名消息...";

    const signTemplate = await getSignMessageTemplate(
      marketId,
      betAmount.value,
      selectedOption.value,
      userStore.walletAddress,
    );

    console.log("签名消息模板:", signTemplate);

    // ========== 步骤3: 钱包签名 ==========
    bettingStep.value = 3;
    bettingStatus.value = "请在钱包中签名...";

    const provider = new ethers.providers.Web3Provider(walletProvider.value);
    const signer = provider.getSigner();
    const signature = await signer.signMessage(signTemplate.message);

    console.log("签名完成:", signature);

    // ========== 步骤4: 提交订单 ==========
    bettingStep.value = 4;
    bettingStatus.value = "提交订单中...";

    const currentOdds =
      selectedOption.value === 1
        ? matchData.value.odds.home
        : matchData.value.odds.away;

    const actualAmount = betAmount.value * leverage.value;
    const result = await createOrder(
      {
        walletAddress: userStore.walletAddress,
        marketId,
        amount: actualAmount,
        odds: orderType.value === "limit" ? limitOdds.value : currentOdds,
        oddsTs: Date.now(),
        // option: 1 = 主队(Home), 2 = 客队(Away) - 后端 API 规范
        option: selectedOption.value as 1 | 2, // selectedOption 已经是 1 或 2
        signature,
        orderType: orderType.value,
        limitOdds: orderType.value === "limit" ? limitOdds.value : undefined,
        leverage: leverage.value,
        margin: betAmount.value,
        takeProfitOdds: tpSlSettings.value.takeProfitOdds || undefined,
        stopLossOdds: tpSlSettings.value.stopLossOdds || undefined,
      },
      userStore.token || undefined,
    );

    console.log("下注成功:", result);
    bettingStep.value = 5;

    ElMessage.success(
      `${t("common.betConfirmed") || "下注成功"}！订单ID: ${result.orderId}`,
    );

    // 刷新余额和订单
    await fetchKmarkBalance();
    if (realMarketId.value) {
      await fetchUserOrders(realMarketId.value);
    }
  } catch (error: any) {
    console.error("下注失败:", error);

    // 用户取消签名
    if (error.code === 4001 || error.code === "ACTION_REJECTED") {
      ElMessage.warning("您取消了签名");
      return;
    }

    ElMessage.error(`下注失败: ${error.message || "未知错误"}`);
  } finally {
    isBetting.value = false;
    bettingStep.value = 0;
  }
};

// 获取状态文本
const getStatusText = (status: string) => {
  const statusMap: Record<string, string> = {
    live: t("common.live"),
    upcoming: t("common.upcoming"),
    finished: t("common.finished"),
  };
  return statusMap[status] || status;
};

// 赔率历史数据
const oddsHistory = ref<Array<{ ts: string; home: number; away: number }>>([]);

// 根据时间范围过滤赔率历史数据
function getFilteredOddsHistory(): Array<{ ts: string; home: number; away: number }> {
  // 直接返回全部历史数据（未来可扩展时间范围过滤）
  return oddsHistory.value;
}

// 模拟控制状态
const isSimulating = ref(false);

const startSimulation = async () => {
  if (!realMarketId.value) return;
  try {
    isSimulating.value = true;
    ElMessage.success("模拟已启动: 数据将每秒更新");
    const baseUrl = import.meta.env.VITE_API_URL || "http://localhost:8080/api";
    await fetch(`${baseUrl}/v1/sports/live/sim/start`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fixture_id: realMarketId.value,
        tick_ms: 1000,
      }),
    });
  } catch (e) {
    console.error("Start sim failed", e);
    ElMessage.error("启动模拟失败");
    isSimulating.value = false;
  }
};

const stopSimulation = async () => {
  if (!realMarketId.value) return;
  try {
    const baseUrl = import.meta.env.VITE_API_URL || "http://localhost:8080/api";
    await fetch(`${baseUrl}/v1/sports/live/sim/stop`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fixture_id: realMarketId.value }),
    });
    isSimulating.value = false;
    ElMessage.success("模拟已停止");
  } catch (e) {
    console.error("Stop sim failed", e);
    ElMessage.error("停止模拟失败");
  }
};

// 初始化图表
const initChart = async () => {
  if (!chartRef.value) return;

  // 获取真实赔率历史数据
  if (realMarketId.value) {
    try {
      console.log("Fetching history odds for market:", realMarketId.value);
      const historyData = await getHistoryOdds(realMarketId.value, 200);
      if (historyData.ok && historyData.series) {
        oddsHistory.value = historyData.series;
      }
    } catch (e) {
      console.warn("获取赔率历史失败:", e);
    }
  }

  // 确保不重复初始化
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let chart: any = chartInstance.value;
  if (!chart) {
    chart = echarts.getInstanceByDom(chartRef.value);
    if (!chart) {
      chart = echarts.init(chartRef.value);
      // 响应式 resize
      const currentChart = chart;
      window.addEventListener("resize", () => {
        currentChart?.resize();
      });
    }
    chartInstance.value = chart;
  }

  // 使用过滤后的数据（基于时间范围选择）
  const filteredHistory = getFilteredOddsHistory();
  const hasRealData = filteredHistory.length > 0;

  // 如果无历史数据，使用当前实时赔率作为单点数据
  if (!hasRealData && matchData.value.odds.home > 0) {
    const now = new Date();
    oddsHistory.value = [
      {
        ts: now.toISOString(),
        home: matchData.value.odds.home,
        away: matchData.value.odds.away,
      },
    ];
  }

  const displayData = hasRealData ? filteredHistory : oddsHistory.value;

  const timeData =
    displayData.length > 0
      ? displayData.map((d: { ts: string; home: number; away: number }) => {
          const date = new Date(d.ts);
          return `${date.getHours()}:${String(date.getMinutes()).padStart(2, "0")}`;
        })
      : ["当前"];

  const homeOdds =
    displayData.length > 0
      ? displayData.map(
          (d: { ts: string; home: number; away: number }) => d.home,
        )
      : [matchData.value.odds.home || 1.9];

  const awayOdds =
    displayData.length > 0
      ? displayData.map(
          (d: { ts: string; home: number; away: number }) => d.away,
        )
      : [matchData.value.odds.away || 1.9];

  // 计算赔率变化百分比（用于 tooltip 显示）
  const calcChange = (data: number[]) => {
    if (data.length < 2) return 0;
    const first = data[0] ?? 0;
    const last = data[data.length - 1] ?? 0;
    if (first === 0) return 0;
    return ((last - first) / first) * 100;
  };
  const homeChangePercent = calcChange(homeOdds);
  const awayChangePercent = calcChange(awayOdds);

  const option = {
    backgroundColor: "transparent",
    animation: true,
    animationDuration: 300,
    tooltip: {
      trigger: "axis",
      backgroundColor: "rgba(20, 21, 23, 0.98)",
      borderColor: "rgba(232, 165, 102, 0.5)",
      borderWidth: 1,
      borderRadius: 12,
      padding: 0,
      textStyle: {
        color: "#fff",
        fontSize: 13,
      },
      extraCssText:
        "box-shadow: 0 12px 32px rgba(0, 0, 0, 0.5); backdrop-filter: blur(8px);",
      formatter: (params: any) => {
        const time = params[0].axisValue;
        const homeValue = params[0]?.value ?? 0;
        const awayValue = params[1]?.value ?? 0;
        const homeName = matchData.value.homeTeam.name;
        const awayName = matchData.value.awayTeam.name;

        // 计算当前点的变化百分比
        const homeChange = homeChangePercent;
        const awayChange = awayChangePercent;
        const totalChange = (homeChange + awayChange) / 2;
        const changeColor = totalChange >= 0 ? "#22C55E" : "#EF4444";
        const changeSymbol = totalChange >= 0 ? "+" : "";

        return `
          <div style="min-width: 200px; font-family: 'Inter', sans-serif;">
            <!-- 顶部时间栏 -->
            <div style="padding: 10px 14px; background: rgba(255,255,255,0.05); border-bottom: 1px solid rgba(255,255,255,0.08); border-radius: 12px 12px 0 0;">
              <div style="display: flex; align-items: center; gap: 6px;">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#9AA0A6" stroke-width="2">
                  <circle cx="12" cy="12" r="10"/>
                  <path d="M12 6v6l4 2"/>
                </svg>
                <span style="font-size: 12px; color: #9AA0A6; font-weight: 500;">${time}</span>
              </div>
            </div>
            
            <!-- 数据区域 -->
            <div style="padding: 12px 14px;">
              <!-- 主队数据 -->
              <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px;">
                <div style="display: flex; align-items: center; gap: 8px;">
                  <span style="width: 10px; height: 10px; border-radius: 50%; background: linear-gradient(135deg, #22C55E, #16A34A); box-shadow: 0 0 8px rgba(34, 197, 94, 0.5);"></span>
                  <span style="font-size: 13px; color: #E5E7EB; font-weight: 500;">${homeName}</span>
                </div>
                <span style="font-size: 16px; font-weight: 700; color: #22C55E;">${homeValue.toFixed(2)}</span>
              </div>
              
              <!-- 客队数据 -->
              <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px;">
                <div style="display: flex; align-items: center; gap: 8px;">
                  <span style="width: 10px; height: 10px; border-radius: 50%; background: linear-gradient(135deg, #EF4444, #DC2626); box-shadow: 0 0 8px rgba(239, 68, 68, 0.5);"></span>
                  <span style="font-size: 13px; color: #E5E7EB; font-weight: 500;">${awayName}</span>
                </div>
                <span style="font-size: 16px; font-weight: 700; color: #EF4444;">${awayValue.toFixed(2)}</span>
              </div>
              
              <!-- 变化百分比 -->
              <div style="display: flex; align-items: center; justify-content: space-between; padding-top: 10px; border-top: 1px solid rgba(255,255,255,0.08);">
                <span style="font-size: 11px; color: #6B7280;">${locale.value === "zh" ? "整体变化" : "Overall Change"}</span>
                <div style="display: flex; align-items: center; gap: 4px;">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="${changeColor}" stroke="none">
                    ${
                      totalChange >= 0
                        ? '<path d="M12 4l8 8H4z"/>'
                        : '<path d="M12 20l-8-8h16z"/>'
                    }
                  </svg>
                  <span style="font-size: 13px; font-weight: 600; color: ${changeColor};">${changeSymbol}${Math.abs(totalChange).toFixed(2)}%</span>
                </div>
              </div>
            </div>
          </div>
        `;
      },
      axisPointer: {
        type: "cross",
        crossStyle: {
          color: "rgba(232, 165, 102, 0.4)",
        },
        lineStyle: {
          color: "rgba(232, 165, 102, 0.6)",
          width: 1,
          type: "dashed",
        },
        label: {
          backgroundColor: "rgba(232, 165, 102, 0.9)",
          color: "#141517",
          fontSize: 10,
          fontWeight: 600,
          padding: [4, 8],
          borderRadius: 4,
        },
      },
    },
    // 不显示内置图例（已在模板中实现）
    legend: { show: false },
    grid: {
      left: "3%",
      right: "4%",
      bottom: "8%",
      top: "8%",
      containLabel: true,
    },
    xAxis: {
      type: "category",
      boundaryGap: false,
      data: timeData,
      axisLine: {
        lineStyle: { color: "rgba(255, 255, 255, 0.08)" },
      },
      axisLabel: {
        color: "rgba(255, 255, 255, 0.4)",
        fontSize: 10,
        interval: "auto",
        showMaxLabel: true,
        showMinLabel: true,
      },
      axisTick: { show: false },
      splitLine: { show: false },
    },
    yAxis: {
      type: "value",
      scale: true,
      min: (value: any) => Math.floor(value.min * 0.95 * 100) / 100,
      max: (value: any) => Math.ceil(value.max * 1.05 * 100) / 100,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: {
        color: "rgba(255, 255, 255, 0.4)",
        fontSize: 10,
        formatter: (value: number) => value.toFixed(2),
      },
      splitLine: {
        lineStyle: {
          color: "rgba(255, 255, 255, 0.04)",
          type: "dashed",
        },
      },
    },
    series: [
      {
        name: matchData.value.homeTeam.name,
        type: "line",
        smooth: true,
        symbol: "circle",
        symbolSize: 6,
        showSymbol: false,
        emphasis: {
          focus: "series",
          scale: 1.5,
          itemStyle: {
            borderWidth: 3,
            borderColor: "#fff",
            shadowBlur: 12,
            shadowColor: "rgba(34, 197, 94, 0.6)",
          },
        },
        data: homeOdds,
        itemStyle: {
          color: "#22C55E",
          borderColor: "#fff",
          borderWidth: 2,
        },
        lineStyle: {
          color: "#22C55E",
          width: 2.5,
          shadowBlur: 4,
          shadowColor: "rgba(34, 197, 94, 0.3)",
        },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: "rgba(34, 197, 94, 0.25)" },
            { offset: 1, color: "rgba(34, 197, 94, 0)" },
          ]),
        },
      },
      {
        name: matchData.value.awayTeam.name,
        type: "line",
        smooth: true,
        symbol: "circle",
        symbolSize: 6,
        showSymbol: false,
        emphasis: {
          focus: "series",
          scale: 1.5,
          itemStyle: {
            borderWidth: 3,
            borderColor: "#fff",
            shadowBlur: 12,
            shadowColor: "rgba(239, 68, 68, 0.6)",
          },
        },
        data: awayOdds,
        itemStyle: {
          color: "#EF4444",
          borderColor: "#fff",
          borderWidth: 2,
        },
        lineStyle: {
          color: "#EF4444",
          width: 2.5,
          shadowBlur: 4,
          shadowColor: "rgba(239, 68, 68, 0.3)",
        },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: "rgba(239, 68, 68, 0.25)" },
            { offset: 1, color: "rgba(239, 68, 68, 0)" },
          ]),
        },
      },
    ],
  };

  chart.setOption(option);
};

// 实时更新图表（SSE 推送时调用）
function updateChartWithLiveOdds(homeOdds: number, awayOdds: number) {
  if (!chartInstance.value) return;

  const now = new Date();
  const timeLabel = `${now.getHours()}:${String(now.getMinutes()).padStart(2, "0")}`;

  // 追加到历史数据
  oddsHistory.value.push({
    ts: now.toISOString(),
    home: homeOdds,
    away: awayOdds,
  });

  // 限制数据点数量
  if (oddsHistory.value.length > MAX_CHART_POINTS) {
    oddsHistory.value = oddsHistory.value.slice(-MAX_CHART_POINTS);
  }

  // 获取当前图表配置
  const currentOption = chartInstance.value.getOption() as {
    xAxis: Array<{ data: string[] }>;
    series: Array<{ data: number[] }>;
  };

  // 安全访问数组元素
  if (
    !currentOption.xAxis?.[0]?.data ||
    !currentOption.series?.[0]?.data ||
    !currentOption.series?.[1]?.data
  ) {
    return;
  }

  const xAxisData = currentOption.xAxis[0].data;
  const homeSeriesData = currentOption.series[0].data;
  const awaySeriesData = currentOption.series[1].data;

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
    series: [{ data: homeSeriesData }, { data: awaySeriesData }],
  });
}

// 监听 realMarketId，获取到后立即更新图表
watch(realMarketId, (newVal) => {
  if (newVal) {
    console.log("realMarketId available:", newVal, "refreshing chart...");
    initChart();
  }
});

onMounted(() => {
  initChart();
});

// ============================================
// 订单赔率对比功能
// ============================================

/**
 * 获取订单的当前实时赔率
 */
function getCurrentOdds(order: any): string {
  if (!order || !matchData.value) return order.odds;

  // 根据订单的 option 返回对应的当前赔率
  if (order.option === 1) {
    return matchData.value.odds.home.toFixed(2);
  } else if (order.option === 2) {
    return matchData.value.odds.away.toFixed(2);
  }
  return order.odds;
}

/**
 * 获取赔率趋势样式类
 */
function getOddsTrendClass(order: any): string {
  const buyOdds = parseFloat(order.odds);
  const currentOdds = parseFloat(getCurrentOdds(order));

  if (currentOdds > buyOdds) {
    return "odds-up"; // 赔率上涨（绿色）
  } else if (currentOdds < buyOdds) {
    return "odds-down"; // 赔率下跌（红色）
  }
  return "";
}

/**
 * 获取赔率差异文本
 */
function getOddsDiffText(order: any): string {
  const buyOdds = parseFloat(order.odds);
  const currentOdds = parseFloat(getCurrentOdds(order));
  const diff = currentOdds - buyOdds;

  if (diff > 0) {
    return `赔率上涨 +${diff.toFixed(2)}`;
  } else if (diff < 0) {
    return `赔率下跌 ${diff.toFixed(2)}`;
  }
  return "赔率持平";
}

/**
 * 获取赔率差异样式类
 */
function getOddsDiffClass(order: any): string {
  const buyOdds = parseFloat(order.odds);
  const currentOdds = parseFloat(getCurrentOdds(order));
  const diff = currentOdds - buyOdds;

  if (diff > 0) {
    return "profit-positive";
  } else if (diff < 0) {
    return "profit-negative";
  }
  return "";
}

/**
 * 计算基于当前赔率的预估收益
 */
function calculateCurrentProfit(order: any): string {
  const amount = parseFloat(order.amount);
  const buyOdds = parseFloat(order.odds);
  const currentOdds = parseFloat(getCurrentOdds(order));

  // 新公式：收益 = 本金 × (当前赔率 - 买入赔率)
  const profit = amount * (currentOdds - buyOdds);

  if (profit > 0) {
    return `+${profit.toFixed(2)} KMARK`;
  } else if (profit < 0) {
    return `${profit.toFixed(2)} KMARK`;
  }
  return "0.00 KMARK";
}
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
  0% {
    background-position: 200% 0;
  }
  100% {
    background-position: -200% 0;
  }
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
  color: var(--color-brand);
}

/* 返回按钮 */
.back-button {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 1.5rem;
  background-color: var(--bg-card);
  border: 1px solid var(--border-main);
  border-radius: 0.5rem;
  color: var(--text-primary);
  font-size: 1rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
  margin-bottom: 1.5rem;
}

.back-button:hover {
  background-color: var(--color-brand);
  border-color: var(--color-brand);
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
  background: var(--bg-card);
  border: 1px solid var(--border-main);
  border-radius: 1rem;
  padding: 2rem;
  margin-bottom: 2rem;
  box-shadow: var(--shadow-card);
}

.league-info {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1.5rem;
  padding-bottom: 1rem;
  border-bottom: 1px solid var(--border-main);
}

.league-name {
  font-size: 1.2rem;
  color: var(--text-secondary);
  font-weight: 600;
}

.match-status {
  padding: 0.5rem 1rem;
  border-radius: 2rem;
  font-size: 0.875rem;
  font-weight: 600;
}

.match-status.live {
  background-color: var(--color-error);
  color: white;
  animation: pulse 2s infinite;
}

.match-status.upcoming {
  background-color: var(--color-info);
  color: white;
}

.match-status.finished {
  background-color: var(--text-tertiary);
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
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 2.5rem;
  font-weight: 700;
  color: var(--text-primary);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
}

.team-name {
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--text-primary);
  text-align: center;
}

.team-win-rate {
  font-size: 1rem;
  color: var(--color-brand);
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
  color: var(--text-primary);
  text-shadow: 0 2px 8px rgba(0, 0, 0, 0.5);
}

.match-time {
  font-size: 1.2rem;
  color: var(--text-secondary);
  font-weight: 600;
}

/* 下注面板 + 图表区域 */
.betting-chart-section {
  display: grid;
  grid-template-columns: 1fr 400px;
  gap: 2rem;
  margin-bottom: 2rem;
}

/* 左列容器：图表 + 我的预测 */
.left-column {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

/* ===== 图表容器样式 (Kalshi/Polymarket 风格) ===== */
.chart-container {
  background: var(--bg-card);
  border: 1px solid var(--border-light);
  border-radius: var(--radius-lg);
  padding: 1.25rem;
}

/* 顶部区域：图例 + 时间 Tabs */
.chart-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.75rem;
}

.chart-legend-inline {
  display: flex;
  align-items: center;
  gap: 1.25rem;
}

.chart-container .legend-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.chart-container .legend-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.chart-container .legend-item.home .legend-dot {
  background: var(--color-yes);
}

.chart-container .legend-item.away .legend-dot {
  background: var(--color-no);
}

.chart-container .team-name {
  font-size: 0.8rem;
  font-weight: 500;
  color: var(--text-secondary);
}

/* 时间范围 Tabs */
.time-range-tabs {
  display: flex;
  align-items: center;
  gap: 2px;
  background: var(--bg-tertiary);
  padding: 3px;
  border-radius: var(--radius-md);
}

.time-tab {
  padding: 0.35rem 0.7rem;
  font-size: 0.7rem;
  font-weight: 500;
  background: transparent;
  color: var(--text-tertiary);
  border: none;
  border-radius: var(--radius-sm);
  cursor: pointer;
  transition: all 0.15s ease;
  letter-spacing: 0.02em;
}

.time-tab:hover {
  color: var(--text-secondary);
  background: rgba(255, 255, 255, 0.05);
}

.time-tab.active {
  background: var(--bg-card);
  color: var(--text-primary);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
}

/* 图表区域 */
.chart {
  width: 100%;
  height: 280px;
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
  border: 1px solid var(--border-main);
}

.connection-status .status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #64748b;
}

.connection-status.connected {
  border-color: var(--color-error);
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
  border-color: var(--color-warning);
}
.connection-status.connecting .status-dot,
.connection-status.reconnecting .status-dot {
  background: var(--bg-card);
  animation: pulse-yellow 1s infinite;
}
.connection-status.connecting .status-text,
.connection-status.reconnecting .status-text {
  color: var(--color-warning);
}

.connection-status.disconnected {
  border-color: var(--color-error);
}
.connection-status.disconnected .status-dot {
  background: #ef4444;
}
.connection-status.disconnected .status-text {
  color: var(--color-error);
}

@keyframes pulse-green {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.5;
  }
}

@keyframes pulse-yellow {
  0%,
  100% {
    transform: scale(1);
    opacity: 1;
  }
  50% {
    transform: scale(1.2);
    opacity: 0.7;
  }
}

.betting-panel {
  background: var(--bg-card);
  border: 1px solid var(--border-main);
  border-radius: 1rem;
  padding: 1.5rem;
  box-shadow: var(--shadow-card);
}

.panel-title {
  font-size: 1.25rem;
  font-weight: 600;
  color: var(--text-primary);
  margin-bottom: 1.5rem;
  padding-bottom: 0.75rem;
  border-bottom: 1px solid var(--border-main);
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
  background-color: var(--bg-card);
  border: 1px solid var(--border-main);
  border-radius: 0.5rem;
  transition: all 0.2s;
}

.odd-item:hover {
  border-color: var(--color-brand);
  background-color: rgba(249, 115, 22, 0.1);
  cursor: pointer;
}

.odd-item.selected {
  border-color: var(--color-brand);
  background-color: rgba(249, 115, 22, 0.2);
  box-shadow: 0 0 12px rgba(249, 115, 22, 0.3);
}

.odd-item.disabled {
  opacity: 0.5;
  cursor: not-allowed;
  pointer-events: none;
}

.odd-label {
  color: var(--text-secondary);
  font-size: 0.9rem;
}

.odd-value {
  color: var(--color-brand);
  font-size: 1.1rem;
  font-weight: 700;
  transition: color 0.3s;
}

/* 赔率变化动画 */
.odd-item.odds-up .odd-value {
  color: var(--color-success);
  animation: pulse-green 0.5s ease;
}

.odd-item.odds-down .odd-value {
  color: var(--color-error);
  animation: pulse-red 0.5s ease;
}

.odds-indicator {
  font-size: 0.75rem;
  margin-left: 4px;
}

.odd-item.odds-up .odds-indicator {
  color: var(--color-success);
}
.odd-item.odds-down .odds-indicator {
  color: var(--color-error);
}

@keyframes pulse-green {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.6;
    transform: scale(1.1);
  }
}

@keyframes pulse-red {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.6;
    transform: scale(1.1);
  }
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
  color: var(--text-secondary);
  font-size: 0.9rem;
}

.balance-value {
  color: var(--color-success);
  font-weight: 700;
  font-size: 1rem;
}

.refresh-btn {
  background: none;
  border: none;
  color: var(--text-secondary);
  cursor: pointer;
  font-size: 1rem;
  padding: 0.25rem;
  transition: color 0.2s;
}

.refresh-btn:hover {
  color: var(--color-brand);
}
.refresh-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* 金额警告 */
.amount-warning {
  color: var(--color-warning);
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
  to {
    transform: rotate(360deg);
  }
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
  color: var(--text-secondary);
  cursor: pointer;
  transition: all 0.2s;
  font-size: 0.9rem;
}

.type-tab:hover {
  background: rgba(255, 255, 255, 0.1);
}

.type-tab.active {
  background: linear-gradient(
    135deg,
    var(--color-brand),
    var(--color-brand-dark)
  );
  border-color: var(--color-brand);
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
  color: var(--text-tertiary);
  margin-top: 0.5rem;
}

/* 实际投入显示 */
.actual-invest {
  margin-top: 0.5rem;
  padding: 0.5rem;
  background: rgba(249, 115, 22, 0.1);
  border-radius: 0.25rem;
  font-size: 0.9rem;
  color: var(--color-brand);
}

/* 杠杆风险警告 */
.leverage-warning {
  margin-top: 0.5rem;
  padding: 0.5rem 0.75rem;
  background: rgba(239, 68, 68, 0.1);
  border: 1px solid rgba(239, 68, 68, 0.3);
  border-radius: 0.25rem;
  font-size: 0.85rem;
  color: #f87171;
}

/* 输入错误状态 */
.bet-input.input-error {
  border-color: var(--color-error);
  background-color: rgba(239, 68, 68, 0.05);
}

.bet-amount-section,
.leverage-section {
  margin-bottom: 1.5rem;
}

.input-label {
  display: block;
  color: var(--text-secondary);
  font-size: 0.9rem;
  margin-bottom: 0.5rem;
}

.bet-input {
  width: 100%;
  padding: 0.75rem;
  background-color: var(--bg-tertiary);
  border: 1px solid var(--border-main);
  border-radius: 0.5rem;
  color: var(--text-primary);
  font-size: 1rem;
  transition: all 0.2s;
}

.bet-input:focus {
  outline: none;
  border-color: var(--color-brand);
  background-color: var(--bg-card);
}

.amount-shortcuts {
  display: flex;
  gap: 0.5rem;
  margin-top: 0.75rem;
}

.amount-shortcut-btn {
  background: var(--bg-tertiary);
  color: var(--text-secondary);
  border: 1px solid var(--border-main);
  border-radius: 6px;
  padding: 0.375rem 0.75rem;
  font-size: 0.875rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.15s ease;
  flex: 1;
}

.amount-shortcut-btn:hover {
  background: var(--bg-card-hover);
  border-color: var(--border-hover);
  color: var(--text-primary);
}

.leverage-slider {
  width: 100%;
  height: 6px;
  background: #1e293b;
  border-radius: 3px;
  outline: none;
  -webkit-appearance: none;
  appearance: none;
}

.leverage-slider::-webkit-slider-thumb {
  appearance: none;
  -webkit-appearance: none;
  width: 20px;
  height: 20px;
  background: var(--color-brand);
  border-radius: 50%;
  cursor: pointer;
}

.leverage-slider::-moz-range-thumb {
  width: 20px;
  height: 20px;
  background: var(--color-brand);
  border-radius: 50%;
  cursor: pointer;
  border: none;
}

.leverage-marks {
  display: flex;
  justify-content: space-between;
  margin-top: 0.5rem;
  color: var(--text-tertiary);
  font-size: 0.8rem;
}

.potential-profit {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem;
  background-color: rgba(249, 115, 22, 0.1);
  border: 1px solid var(--color-brand);
  border-radius: 0.5rem;
  margin-bottom: 1.5rem;
  color: var(--text-primary);
}

.profit-amount {
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--color-brand);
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
  background-color: var(--color-success);
  color: white;
}

.btn-confirm:hover {
  background-color: var(--color-warning);
  transform: translateY(-2px);
}

/* 图表容器 */
.chart-container {
  background: var(--bg-app);
  border: 1px solid var(--border-main);
  border-radius: 1rem;
  padding: 1.5rem;
}

.chart {
  width: 100%;
  height: 400px;
}

/* 球队详情 */
.odds-analysis-section {
  margin-bottom: 1.5rem;
}

.team-details-section {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 2rem;
  margin-bottom: 2rem;
}

.team-detail-card {
  background: var(--bg-app);
  border: 1px solid var(--border-main);
  border-radius: 1rem;
  padding: 1.5rem;
}

.section-title {
  font-size: 1.25rem;
  font-weight: 600;
  color: var(--text-primary);
  margin-bottom: 1.5rem;
  padding-bottom: 0.75rem;
  border-bottom: 1px solid var(--border-main);
}

.subsection-title {
  font-size: 1.1rem;
  font-weight: 600;
  color: var(--text-secondary);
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
  background-color: var(--bg-card);
  border: 1px solid var(--border-main);
  border-radius: 0.5rem;
}

.info-label {
  color: var(--text-secondary);
  font-size: 0.9rem;
}

.info-value {
  color: var(--text-primary);
  font-weight: 600;
}

.lineup-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
  gap: 0.75rem;
  margin-bottom: 1.5rem;
}

.player-card {
  background-color: var(--bg-card);
  border: 1px solid var(--border-main);
  border-radius: 0.5rem;
  padding: 0.75rem;
  text-align: center;
  transition: all 0.2s;
  cursor: pointer;
}

.player-card:hover {
  border-color: var(--color-brand);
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
  color: var(--color-brand);
  margin-bottom: 0.25rem;
}

.player-name {
  font-size: 0.9rem;
  color: var(--text-primary);
  margin-bottom: 0.25rem;
}

.player-position {
  font-size: 0.8rem;
  color: var(--text-tertiary);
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
  background-color: var(--bg-card);
  border: 1px solid var(--border-main);
  border-radius: 0.5rem;
  align-items: center;
}

.stats-header {
  background-color: var(--bg-card);
  font-weight: 600;
  color: var(--text-secondary);
}

.stats-row span {
  color: var(--text-primary);
}

.rating {
  color: var(--color-brand);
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
  background: var(--bg-app);
  border: 1px solid var(--border-main);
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
  background-color: var(--bg-card);
  border: 1px solid var(--border-main);
  border-radius: 0.5rem;
  padding: 1rem;
  transition: all 0.2s;
}

.history-match-card:hover,
.future-match-card:hover {
  border-color: var(--color-brand);
  transform: translateX(4px);
}

.match-date {
  font-size: 0.85rem;
  color: var(--text-tertiary);
  margin-bottom: 0.5rem;
}

.match-result,
.match-teams {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.5rem;
  color: var(--text-primary);
  font-weight: 600;
}

.score-text {
  color: var(--color-brand);
  font-size: 1.1rem;
  font-weight: 700;
}

.vs-text {
  color: var(--text-tertiary);
  font-weight: 700;
}

.match-league-small {
  font-size: 0.8rem;
  color: var(--text-secondary);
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
  background: var(--bg-app);
  border: 1px solid var(--border-main);
  border-radius: 0.75rem;
  cursor: pointer;
  font-size: 1.1rem;
  font-weight: 600;
  color: var(--text-primary);
  list-style: none;
}

.collapse-header::-webkit-details-marker {
  display: none;
}

.collapse-header:hover {
  border-color: var(--color-brand);
  background: linear-gradient(145deg, #1e293b, #0f172a);
}

.collapse-icon {
  transition: transform 0.3s;
  color: var(--text-secondary);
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
  border: 1px solid var(--border-main);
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
  color: var(--text-primary);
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
  color: var(--text-secondary);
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
  color: var(--text-primary);
}

.odds-arrow {
  font-size: 1.5rem;
  color: var(--text-tertiary);
}

.order-amount {
  display: flex;
  justify-content: space-between;
  color: var(--text-secondary);
  font-size: 0.875rem;
}

.order-amount strong {
  color: var(--text-primary);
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
  color: var(--text-tertiary);
  text-align: right;
}

.limit-order-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 0.75rem;
  padding-top: 0.75rem;
  border-top: 1px solid var(--border-main);
}

.order-time {
  font-size: 0.75rem;
  color: var(--text-tertiary);
}

.btn-cancel-order {
  padding: 0.5rem 1rem;
  background: rgba(239, 68, 68, 0.2);
  border: 1px solid #ef4444;
  border-radius: 6px;
  color: var(--color-error);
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

/* 赔率图表区域 */
.chart-section {
  margin-bottom: 1.5rem;
}

/* 我的预测 */
.my-predictions-section {
  background: var(--bg-app);
  border: 1px solid var(--border-main);
  border-radius: 1rem;
  padding: 1.5rem;
}

.predictions-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 1rem;
}

.prediction-card {
  background-color: var(--bg-card);
  border: 1px solid var(--border-main);
  border-radius: 0.5rem;
  padding: 1rem;
  transition: all 0.2s;
}

.prediction-card:hover {
  border-color: var(--color-brand);
  transform: translateY(-2px);
}

.prediction-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1rem;
  padding-bottom: 0.75rem;
  border-bottom: 1px solid var(--border-main);
}

.prediction-type {
  font-weight: 600;
  color: var(--text-primary);
}

.prediction-status {
  padding: 0.25rem 0.75rem;
  border-radius: 1rem;
  font-size: 0.8rem;
  font-weight: 600;
}

.prediction-status.active {
  background-color: var(--color-success);
  color: white;
}

.prediction-status.won {
  background-color: var(--color-info);
  color: white;
}

.prediction-status.lost {
  background-color: var(--color-error);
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
  color: var(--text-secondary);
  font-size: 0.9rem;
}

.detail-row .value {
  color: var(--text-primary);
  font-weight: 600;
}

.detail-row .profit {
  color: var(--color-success);
}

.prediction-time {
  font-size: 0.8rem;
  color: var(--text-tertiary);
}

/* 订单结果样式 */
.prediction-card.order-win {
  border-color: var(--color-success);
  background: linear-gradient(145deg, rgba(16, 185, 129, 0.1), #000000);
}

.prediction-card.order-lose {
  border-color: var(--text-tertiary);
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
  color: var(--color-success);
}

.prediction-result.lose {
  background: rgba(100, 116, 139, 0.2);
  color: var(--text-tertiary);
}

.detail-row .payout {
  color: var(--color-success);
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
  background: var(--color-success);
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
  background: var(--color-error);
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
  background: var(--color-success);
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
  color: var(--color-success);
  font-size: 0.85rem;
  font-weight: 600;
}

.no-predictions {
  text-align: center;
  padding: 3rem;
  color: var(--text-tertiary);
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
  color: var(--text-primary);
  font-weight: 600;
}

.match-teams {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 1rem;
  margin-bottom: 0.5rem;
  color: var(--text-primary);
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
  border: 1px solid var(--border-main);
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
  color: var(--text-secondary);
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
  color: var(--color-error);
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
  color: var(--text-primary);
  margin-bottom: 0.5rem;
  text-align: center;
}

.player-modal-team {
  font-size: 1.1rem;
  color: var(--color-brand);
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
  background-color: var(--bg-card);
  border: 1px solid var(--border-main);
  border-radius: 0.5rem;
  padding: 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  transition: all 0.2s;
}

.detail-item:hover {
  border-color: var(--color-brand);
  transform: translateY(-2px);
}

.detail-label {
  color: var(--text-secondary);
  font-size: 0.85rem;
  font-weight: 500;
}

.detail-value {
  color: var(--text-primary);
  font-size: 1.1rem;
  font-weight: 700;
}

/* 比赛详情模态框样式 */
.match-modal {
  background: var(--bg-app);
  border: 1px solid var(--border-main);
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
  border-bottom: 1px solid var(--border-main);
  background-color: rgba(0, 0, 0, 0.3);
}

.match-modal-title {
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--text-primary);
  margin-bottom: 0.5rem;
}

.match-modal-subtitle {
  display: flex;
  align-items: center;
  gap: 1rem;
  color: var(--text-secondary);
  font-size: 1rem;
}

.match-wl {
  font-weight: 700;
  padding: 0.1rem 0.5rem;
  border-radius: 4px;
}

.match-wl.win {
  color: var(--color-success);
  background-color: rgba(16, 185, 129, 0.1);
}

.match-wl.loss {
  color: var(--color-error);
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
  background-color: var(--bg-card);
  border: 1px solid var(--border-main);
  border-radius: 0.5rem;
  padding: 1rem;
}

.stat-group-title {
  font-size: 1.1rem;
  color: var(--color-brand);
  margin-bottom: 1rem;
  padding-bottom: 0.5rem;
  border-bottom: 1px solid var(--border-main);
}

.stat-item {
  display: flex;
  justify-content: space-between;
  margin-bottom: 0.75rem;
  font-size: 0.9rem;
}

.stat-item .label {
  color: var(--text-secondary);
}

.stat-item .value {
  color: var(--text-primary);
  font-weight: 600;
}

.stat-item .value.highlight {
  color: var(--color-brand);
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
  background: var(--color-success);
  border-color: var(--color-success);
}

.step-icon {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: #1e293b;
  border: 2px solid var(--color-brand);
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: 0.9rem;
  color: var(--color-brand);
  transition: all 0.3s;
}

.progress-step.active .step-icon {
  background: var(--color-brand);
  color: #fff;
  animation: pulse-step 1s infinite;
}

.step-text {
  font-size: 0.75rem;
  color: var(--text-secondary);
}

@keyframes pulse-step {
  0%,
  100% {
    transform: scale(1);
    box-shadow: 0 0 0 0 rgba(249, 115, 22, 0.5);
  }
  50% {
    transform: scale(1.05);
    box-shadow: 0 0 0 8px rgba(249, 115, 22, 0);
  }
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
  border-color: var(--color-success);
}

/* =============== 赛后结果面板 =============== */
.betting-panel.is-finished {
  background: transparent;
  border: none;
  padding: 0;
}

.match-result-panel {
  text-align: center;
  background: linear-gradient(
    145deg,
    rgba(30, 41, 59, 0.4),
    rgba(15, 23, 42, 0.6)
  );
  border: 1px solid var(--border-main);
  border-radius: 1rem;
  padding: 2rem;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.2);
  backdrop-filter: blur(10px);
}

.result-header {
  margin-bottom: 2rem;
  position: relative;
}

.result-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.6rem 2rem;
  background: linear-gradient(
    135deg,
    var(--color-brand),
    var(--color-brand-dark)
  );
  border-radius: 2rem;
  color: #fff;
  font-weight: 700;
  font-size: 1.1rem;
  box-shadow: 0 4px 15px rgba(232, 165, 102, 0.3);
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

/* 最终比分 */
.final-score-display {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 2rem;
  margin-bottom: 2rem;
}

.team-score {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  padding: 1.5rem;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.05);
  border-radius: 1rem;
  min-width: 140px;
  transition: all 0.3s ease;
}

.team-score.winner {
  background: linear-gradient(
    180deg,
    rgba(34, 197, 94, 0.05),
    rgba(34, 197, 94, 0.15)
  );
  border: 1px solid rgba(34, 197, 94, 0.3);
  box-shadow: 0 0 20px rgba(34, 197, 94, 0.1);
  transform: scale(1.05);
}

.team-score .team-name {
  font-size: 1rem;
  color: var(--text-secondary);
  font-weight: 600;
}

.team-score.winner .team-name {
  color: #fff;
}

.team-score .score {
  font-size: 3.5rem;
  font-weight: 800;
  line-height: 1;
  color: var(--text-primary);
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.5);
  font-variant-numeric: tabular-nums;
}

.team-score.winner .score {
  color: var(--color-success);
  text-shadow: 0 0 15px rgba(34, 197, 94, 0.4);
}

.score-divider {
  font-size: 3rem;
  font-weight: 300;
  color: var(--text-tertiary);
  opacity: 0.5;
  margin-top: -1rem;
}

/* 获胜方显示 */
.winner-display {
  margin-bottom: 2.5rem;
  min-height: 2rem;
}

.winner-text {
  font-size: 1.35rem;
  background: linear-gradient(90deg, #4ade80, #22c55e);
  background-clip: text;
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  filter: drop-shadow(0 0 5px rgba(34, 197, 94, 0.3));
}

/* 最终赔率 */
.final-odds {
  display: flex;
  justify-content: center;
  gap: 1.5rem;
  margin-bottom: 2rem;
}

.final-odds .odds-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  padding: 1rem 2rem;
  background: rgba(0, 0, 0, 0.2);
  border: 1px solid var(--border-light);
  border-radius: 0.75rem;
  min-width: 120px;
}

.final-odds .odds-item.odds-winner {
  background: linear-gradient(
    135deg,
    rgba(232, 165, 102, 0.1),
    rgba(232, 165, 102, 0.05)
  );
  border: 1px solid var(--color-brand);
  box-shadow: 0 0 10px rgba(232, 165, 102, 0.1);
}

.final-odds .odds-label {
  font-size: 0.9rem;
  color: var(--text-secondary);
}

.final-odds .odds-value {
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--color-brand);
}

/* 订单摘要 */
.orders-summary {
  background: rgba(255, 255, 255, 0.02);
  border: 1px solid var(--border-light);
  border-radius: 1rem;
  padding: 1.5rem;
  margin-bottom: 1.5rem;
}

.orders-summary h4 {
  margin: 0 0 1.25rem;
  color: var(--text-primary);
  font-size: 1.1rem;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.orders-summary h4::before {
  content: "";
  display: block;
  width: 4px;
  height: 16px;
  background: var(--color-brand);
  border-radius: 2px;
}

.summary-stats {
  display: flex;
  justify-content: space-around;
  gap: 2rem;
}

.summary-stats .stat-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
}

.summary-stats .stat-label {
  font-size: 0.85rem;
  color: var(--text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.summary-stats .stat-value {
  font-size: 1.2rem;
  font-weight: 700;
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
}

.summary-stats .stat-value.win {
  color: var(--color-success);
}

.summary-stats .stat-value.payout {
  color: var(--color-brand);
  text-shadow: 0 0 10px rgba(232, 165, 102, 0.3);
}

.match-result-panel .balance-display {
  justify-content: center;
  background: rgba(15, 23, 42, 0.6);
  border: 1px solid var(--border-light);
  margin-bottom: 0;
}
.odds-comparison {
  background: rgba(59, 130, 246, 0.05);
  border: 1px solid rgba(59, 130, 246, 0.2);
  border-radius: 8px;
  padding: 12px;
  margin: 8px 0;
}

.odds-compare-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 8px;
}

.odds-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex: 1;
}

.odds-item.buy {
  text-align: left;
}

.odds-item.current {
  text-align: right;
}

.odds-label {
  font-size: 11px;
  color: rgba(255, 255, 255, 0.6);
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.odds-value {
  font-size: 16px;
  font-weight: 700;
  color: var(--color-brand);
}

.odds-value.odds-up {
  color: #10b981;
  animation: pulse-green 0.3s ease;
}

.odds-value.odds-down {
  color: #ef4444;
  animation: pulse-red 0.3s ease;
}

.odds-arrow {
  color: rgba(255, 255, 255, 0.4);
  flex-shrink: 0;
}

.odds-diff-info {
  display: flex;
  justify-content: space-between;
  padding: 8px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 600;
}

.odds-diff-info.profit-positive {
  background: rgba(16, 185, 129, 0.15);
  color: #10b981;
}

.odds-diff-info.profit-negative {
  background: rgba(239, 68, 68, 0.15);
  color: #ef4444;
}

.odds-settled {
  padding: 8px 0;
  border-top: 1px solid rgba(255, 255, 255, 0.1);
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
}
</style>
