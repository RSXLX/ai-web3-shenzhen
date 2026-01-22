<template>
  <div class="comments-tab">
    <!-- 评论子标签 -->
    <div class="comment-sub-tabs">
      <button 
        v-for="tab in subTabs" 
        :key="tab.key"
        class="sub-tab-btn"
        :class="{ active: activeSubTab === tab.key }"
        @click="activeSubTab = tab.key"
      >
        {{ tab.label }}
      </button>
    </div>

    <!-- 排序选项 -->
    <div class="sort-options">
      <button 
        v-for="option in sortOptions"
        :key="option.key"
        class="sort-btn"
        :class="{ active: sortBy === option.key }"
        @click="sortBy = option.key"
      >
        {{ option.label }}
      </button>
    </div>

    <!-- 评论输入区 -->
    <div class="comment-input-section">
      <div class="user-avatar">
        <img v-if="userAvatar" :src="userAvatar" alt="" />
        <span v-else class="avatar-fallback">{{ userName?.charAt(0) || '?' }}</span>
      </div>
      <div class="input-wrapper">
        <input 
          v-model="newComment"
          type="text"
          class="comment-input"
          :placeholder="t('sport.addComment') || '添加评论...'"
          maxlength="500"
          @keyup.enter="submitComment"
        />
        <div class="input-actions">
          <span class="char-count">{{ newComment.length }}/500</span>
          <button 
            class="post-btn"
            :disabled="!newComment.trim()"
            @click="submitComment"
          >
            Post
          </button>
        </div>
      </div>
    </div>

    <!-- 安全警告横幅 -->
    <div class="safety-warning">
      <span class="warning-icon">⚠️</span>
      <span class="warning-text">{{ t('sport.safetyWarning') || '警惕外部链接，谨防诈骗' }}</span>
    </div>

    <!-- 评论列表 -->
    <div class="comments-list">
      <div 
        v-for="comment in displayComments" 
        :key="comment.id"
        class="comment-item"
      >
        <!-- 用户信息 -->
        <div class="comment-user">
          <div class="user-avatar" :style="{ background: comment.avatarColor }">
            <span>{{ comment.userName.charAt(0) }}</span>
          </div>
          <div class="user-info">
            <div class="user-name-row">
              <span class="user-name">{{ comment.userName }}</span>
              <span v-if="comment.isVerified" class="badge verified">✓</span>
              <span v-if="comment.isAnalyst" class="badge analyst">📊 分析师</span>
              <span v-if="comment.isWhale" class="badge whale">🐋 大户</span>
            </div>
            <div class="user-meta">
              <span v-if="comment.position" class="position-badge">
                持仓 ${{ formatNumber(comment.position) }}
              </span>
              <span class="timestamp">{{ comment.timestamp }}</span>
            </div>
          </div>
        </div>

        <!-- 评论内容 -->
        <div class="comment-content">
          <p class="comment-text">{{ comment.text }}</p>
          
          <!-- 持仓快照卡片 -->
          <div v-if="comment.positionSnapshot" class="position-snapshot">
            <span class="snapshot-team">{{ comment.positionSnapshot.team }}</span>
            <span class="snapshot-odds">{{ comment.positionSnapshot.odds }}</span>
            <span class="snapshot-amount">x {{ comment.positionSnapshot.amount }}</span>
          </div>
        </div>

        <!-- 互动按钮 -->
        <div class="comment-actions">
          <button class="action-btn" @click="likeComment(comment.id)">
            <span class="icon">👍</span>
            <span>{{ comment.likes }}</span>
          </button>
          <button class="action-btn" @click="replyToComment(comment.id)">
            <span class="icon">💬</span>
            <span>{{ comment.replies }}</span>
          </button>
          <button class="action-btn">
            <span class="icon">↗️</span>
          </button>
          <button class="action-btn more">
            <span>•••</span>
          </button>
        </div>

        <!-- 嵌套回复 -->
        <div v-if="comment.replyList && comment.replyList.length > 0" class="nested-replies">
          <div 
            v-for="reply in comment.replyList" 
            :key="reply.id"
            class="reply-item"
          >
            <div class="reply-header">
              <span class="reply-user">{{ reply.userName }}</span>
              <span class="reply-to">回复 @{{ comment.userName }}</span>
            </div>
            <p class="reply-text">{{ reply.text }}</p>
          </div>
        </div>
      </div>
    </div>

    <!-- 加载更多 -->
    <button v-if="hasMore" class="load-more-btn" @click="loadMore">
      {{ t('sport.loadMore') || '加载更多评论' }} ({{ totalComments - displayComments.length }})
    </button>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import { useI18n } from 'vue-i18n';

const { t } = useI18n();

// Props
defineProps<{
  marketId: string;
  userAvatar?: string;
  userName?: string;
}>();

// 子标签
const subTabs = [
  { key: 'comments', label: '评论' },
  { key: 'whales', label: '持仓大户' },
  { key: 'activity', label: '活动记录' }
];
const activeSubTab = ref('comments');

// 排序选项
const sortOptions = [
  { key: 'latest', label: '最新' },
  { key: 'holders', label: '持仓者' }
];
const sortBy = ref('latest');

// 评论输入
const newComment = ref('');

// 模拟评论数据
const comments = ref([
  {
    id: 1,
    userName: 'CryptoKing',
    avatarColor: '#A855F7',
    isVerified: true,
    isAnalyst: true,
    isWhale: false,
    position: 2300,
    timestamp: '5分钟前',
    text: '湖人主场优势明显，詹姆斯状态火热，看好主队获胜',
    positionSnapshot: { team: 'LAL', odds: '1.85', amount: '1000' },
    likes: 24,
    replies: 5,
    replyList: [
      { id: 101, userName: 'BetMaster', text: '同意！湖人防守端表现出色' }
    ]
  },
  {
    id: 2,
    userName: 'NBAfan88',
    avatarColor: '#3B82F6',
    isVerified: false,
    isAnalyst: false,
    isWhale: true,
    position: 15000,
    timestamp: '12分钟前',
    text: '勇士近期状态回暖，库里三分手感正佳，客场爆冷可能性不小',
    positionSnapshot: { team: 'GSW', odds: '2.10', amount: '5000' },
    likes: 18,
    replies: 3,
    replyList: []
  },
  {
    id: 3,
    userName: 'SportsBet2024',
    avatarColor: '#22C55E',
    isVerified: true,
    isAnalyst: false,
    isWhale: false,
    position: 500,
    timestamp: '25分钟前',
    text: '根据历史数据分析，两队交锋湖人胜率65%，建议小额试水',
    positionSnapshot: null,
    likes: 12,
    replies: 1,
    replyList: []
  }
]);

const totalComments = ref(234);
const displayComments = computed(() => comments.value);
const hasMore = computed(() => comments.value.length < totalComments.value);

// 方法
function formatNumber(num: number): string {
  if (num >= 1000) {
    return `${(num / 1000).toFixed(1)}k`;
  }
  return String(num);
}

function submitComment() {
  if (!newComment.value.trim()) return;
  // TODO: 实现评论提交
  console.log('Submit comment:', newComment.value);
  newComment.value = '';
}

function likeComment(id: number) {
  const comment = comments.value.find(c => c.id === id);
  if (comment) {
    comment.likes++;
  }
}

function replyToComment(id: number) {
  console.log('Reply to:', id);
  // TODO: 实现回复功能
}

function loadMore() {
  console.log('Load more comments');
  // TODO: 实现加载更多
}
</script>

<style scoped>
.comments-tab {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

/* 子标签 */
.comment-sub-tabs {
  display: flex;
  gap: 0.25rem;
  background: var(--bg-tertiary, #1E2023);
  border-radius: var(--border-radius, 8px);
  padding: 4px;
}

.sub-tab-btn {
  flex: 1;
  padding: 0.5rem 1rem;
  background: transparent;
  border: none;
  border-radius: 6px;
  color: var(--text-secondary, #9AA0A6);
  font-size: 0.875rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
}

.sub-tab-btn.active {
  background: var(--bg-card, #141517);
  color: var(--text-primary, #FFFFFF);
}

/* 排序选项 */
.sort-options {
  display: flex;
  gap: 0.5rem;
}

.sort-btn {
  padding: 0.375rem 0.75rem;
  background: transparent;
  border: 1px solid var(--border-main, #2D2E30);
  border-radius: var(--border-radius-full, 9999px);
  color: var(--text-secondary, #9AA0A6);
  font-size: 0.8125rem;
  cursor: pointer;
  transition: all 0.2s ease;
}

.sort-btn.active {
  background: var(--color-brand-bg, rgba(221, 150, 86, 0.1));
  border-color: var(--color-brand, #DD9656);
  color: var(--color-brand, #DD9656);
}

/* 评论输入区 */
.comment-input-section {
  display: flex;
  gap: 0.75rem;
  padding: 1rem;
  background: var(--bg-card, #141517);
  border: 1px solid var(--border-main, #2D2E30);
  border-radius: var(--border-radius-lg, 12px);
}

.user-avatar {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: var(--color-brand, #DD9656);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  overflow: hidden;
}

.user-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.avatar-fallback {
  color: #FFFFFF;
  font-weight: 600;
  font-size: 0.875rem;
}

.input-wrapper {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.comment-input {
  width: 100%;
  padding: 0.625rem 0.875rem;
  background: var(--bg-tertiary, #1E2023);
  border: 1px solid var(--border-main, #2D2E30);
  border-radius: var(--border-radius, 8px);
  color: var(--text-primary, #FFFFFF);
  font-size: 0.9375rem;
  outline: none;
  transition: border-color 0.2s ease;
}

.comment-input:focus {
  border-color: var(--color-brand, #DD9656);
}

.comment-input::placeholder {
  color: var(--text-tertiary, #5F6368);
}

.input-actions {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.char-count {
  font-size: 0.75rem;
  color: var(--text-tertiary, #5F6368);
}

.post-btn {
  padding: 0.375rem 1rem;
  background: var(--color-yes, #22C55E);
  border: none;
  border-radius: 6px;
  color: #FFFFFF;
  font-size: 0.8125rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ease;
}

.post-btn:hover:not(:disabled) {
  background: var(--color-yes-hover, #16A34A);
}

.post-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* 安全警告 */
.safety-warning {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.625rem 0.875rem;
  background: var(--color-warning-bg, rgba(245, 158, 11, 0.1));
  border: 1px solid rgba(245, 158, 11, 0.3);
  border-radius: var(--border-radius, 8px);
  font-size: 0.8125rem;
  color: var(--color-warning, #F59E0B);
}

/* 评论列表 */
.comments-list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.comment-item {
  padding: 1rem;
  background: var(--bg-card, #141517);
  border: 1px solid var(--border-main, #2D2E30);
  border-radius: var(--border-radius-lg, 12px);
}

.comment-user {
  display: flex;
  gap: 0.75rem;
  margin-bottom: 0.75rem;
}

.comment-user .user-avatar {
  width: 40px;
  height: 40px;
  font-size: 1rem;
}

.user-info {
  flex: 1;
}

.user-name-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.25rem;
}

.user-name {
  font-weight: 600;
  color: var(--text-primary, #FFFFFF);
}

.badge {
  padding: 0.125rem 0.375rem;
  border-radius: 4px;
  font-size: 0.625rem;
  font-weight: 600;
}

.badge.verified {
  background: var(--color-success-bg, rgba(34, 197, 94, 0.15));
  color: var(--color-success, #22C55E);
}

.badge.analyst {
  background: rgba(139, 92, 246, 0.15);
  color: #8B5CF6;
}

.badge.whale {
  background: rgba(59, 130, 246, 0.15);
  color: #3B82F6;
}

.user-meta {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.75rem;
}

.position-badge {
  padding: 0.125rem 0.5rem;
  background: var(--color-warning-bg, rgba(245, 158, 11, 0.1));
  color: var(--color-warning, #F59E0B);
  border-radius: var(--border-radius-full, 9999px);
  font-weight: 500;
}

.timestamp {
  color: var(--text-tertiary, #5F6368);
}

/* 评论内容 */
.comment-content {
  margin-left: 52px;
}

.comment-text {
  color: var(--text-primary, #FFFFFF);
  font-size: 0.9375rem;
  line-height: 1.5;
  margin: 0 0 0.75rem 0;
}

.position-snapshot {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.75rem;
  background: var(--bg-tertiary, #1E2023);
  border: 1px solid var(--border-main, #2D2E30);
  border-radius: 6px;
  font-size: 0.8125rem;
}

.snapshot-team {
  font-weight: 600;
  color: var(--color-brand, #DD9656);
}

.snapshot-odds {
  color: var(--text-primary, #FFFFFF);
  font-weight: 500;
}

.snapshot-amount {
  color: var(--text-secondary, #9AA0A6);
}

/* 互动按钮 */
.comment-actions {
  display: flex;
  gap: 0.5rem;
  margin-left: 52px;
  margin-top: 0.75rem;
}

.action-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.375rem 0.625rem;
  background: transparent;
  border: 1px solid var(--border-main, #2D2E30);
  border-radius: 6px;
  color: var(--text-secondary, #9AA0A6);
  font-size: 0.8125rem;
  cursor: pointer;
  transition: all 0.15s ease;
}

.action-btn:hover {
  background: var(--bg-card-hover, #1A1C1E);
  border-color: var(--border-hover, #3D3E40);
}

.action-btn.more {
  padding: 0.375rem 0.5rem;
}

/* 嵌套回复 */
.nested-replies {
  margin-left: 52px;
  margin-top: 1rem;
  padding-left: 1rem;
  border-left: 2px solid var(--border-main, #2D2E30);
}

.reply-item {
  padding: 0.75rem 0;
}

.reply-item + .reply-item {
  border-top: 1px solid var(--border-main, #2D2E30);
}

.reply-header {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.375rem;
  font-size: 0.8125rem;
}

.reply-user {
  font-weight: 600;
  color: var(--text-primary, #FFFFFF);
}

.reply-to {
  color: var(--text-tertiary, #5F6368);
}

.reply-text {
  color: var(--text-secondary, #9AA0A6);
  font-size: 0.875rem;
  margin: 0;
  line-height: 1.4;
}

/* 加载更多 */
.load-more-btn {
  width: 100%;
  padding: 0.875rem;
  background: var(--bg-card, #141517);
  border: 1px solid var(--border-main, #2D2E30);
  border-radius: var(--border-radius, 8px);
  color: var(--text-secondary, #9AA0A6);
  font-size: 0.9375rem;
  cursor: pointer;
  transition: all 0.2s ease;
}

.load-more-btn:hover {
  background: var(--bg-card-hover, #1A1C1E);
  border-color: var(--border-hover, #3D3E40);
  color: var(--text-primary, #FFFFFF);
}
</style>
