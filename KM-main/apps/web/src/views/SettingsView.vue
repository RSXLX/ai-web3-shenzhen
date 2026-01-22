<template>
  <div class="settings-view">
    <!-- 页面标题 -->
    <div class="page-header">
      <h1 class="page-title">{{ t('settings.settings') }}</h1>
      <p class="page-subtitle">{{ t('settings.manageAccount') }}</p>
    </div>

    <!-- 设置选项卡 -->
    <div class="settings-tabs">
      <button 
        v-for="tab in ['profile', 'preferences', 'notifications']"
        :key="tab"
        class="settings-tab" 
        :class="{ active: activeTab === tab }"
        @click="activeTab = tab"
      >
        {{ t(`settings.${tab}`) }}
      </button>
    </div>

    <!-- 设置内容区域 -->
    <div class="settings-content">
      
      <!-- 个人资料设置 -->
      <div v-if="activeTab === 'profile'" class="settings-card">
        <h2 class="card-title">{{ t('settings.personalInformation') }}</h2>
        
        <div class="avatar-upload-section">
          <div class="avatar-preview" @click="triggerFileInput">
            <img :src="avatarPreview || userStore.userProfile?.avatar_url || '/images/default-avatar.png'" alt="Avatar" class="avatar-img" />
            <div class="avatar-overlay">
              <span class="upload-icon">📷</span>
            </div>
          </div>
          <div class="avatar-info">
            <p class="avatar-help">点击上传新头像</p>
            <p class="avatar-format">支持 JPG, PNG (最大 2MB)</p>
          </div>
          <input 
            type="file" 
            ref="fileInput" 
            class="hidden-input" 
            accept="image/jpeg,image/png" 
            @change="handleFileChange"
          />
        </div>

        <div class="form-grid">
          <div class="form-group">
            <label for="username">{{ t('settings.username') }}</label>
            <input 
              id="username" 
              type="text" 
              class="input"
              v-model="formData.username" 
              placeholder="Enter your username"
            />
          </div>
          
          <div class="form-group">
            <label for="email">{{ t('settings.emailAddress') }}</label>
            <input 
              id="email" 
              type="email" 
              class="input"
              v-model="formData.email" 
              placeholder="Enter your email"
            />
            <p class="form-hint">Email is optional but recommended for notifications.</p>
          </div>
        </div>
      </div>

      <!-- 偏好设置 -->
      <div v-if="activeTab === 'preferences'" class="settings-card">
        <h2 class="card-title">{{ t('settings.preferences') }}</h2>
        
        <div class="form-grid">
          <div class="form-group">
            <label for="language">{{ t('settings.language') }}</label>
            <select id="language" class="select" v-model="preferences.language">
              <option value="en">English</option>
              <option value="zh">简体中文</option>
            </select>
          </div>

          <div class="form-group">
            <label for="oddsFormat">{{ t('settings.oddsFormat') }}</label>
            <select id="oddsFormat" class="select" v-model="preferences.oddsFormat">
              <option value="decimal">Decimal (2.50)</option>
              <option value="american">American (+150)</option>
              <option value="percentage">Percentage (40%)</option>
            </select>
          </div>

          <div class="form-group">
            <label for="timezone">{{ t('settings.timezone') }}</label>
            <select id="timezone" class="select" v-model="preferences.timezone">
              <option value="UTC">UTC</option>
              <option value="Asia/Shanghai">Asia/Shanghai (GMT+8)</option>
              <option value="America/New_York">America/New_York (GMT-5)</option>
            </select>
          </div>
        </div>
      </div>

      <!-- 通知设置 -->
      <div v-if="activeTab === 'notifications'" class="settings-card">
        <h2 class="card-title">{{ t('settings.notifications') }}</h2>
        
        <div class="notification-list">
          <label class="checkbox-item">
            <div class="checkbox-info">
              <span class="checkbox-label">{{ t('settings.emailNotifications') }}</span>
              <span class="checkbox-desc">Receive updates via email</span>
            </div>
            <div class="toggle-switch" :class="{ active: notifications.email }" @click="notifications.email = !notifications.email"></div>
          </label>

          <label class="checkbox-item">
            <div class="checkbox-info">
              <span class="checkbox-label">{{ t('settings.betNotifications') }}</span>
              <span class="checkbox-desc">Notify when orders are matched</span>
            </div>
            <div class="toggle-switch" :class="{ active: notifications.bets }" @click="notifications.bets = !notifications.bets"></div>
          </label>

          <label class="checkbox-item">
            <div class="checkbox-info">
              <span class="checkbox-label">{{ t('settings.resultNotifications') }}</span>
              <span class="checkbox-desc">Notify when markets are resolved</span>
            </div>
            <div class="toggle-switch" :class="{ active: notifications.results }" @click="notifications.results = !notifications.results"></div>
          </label>
        </div>
      </div>

      <!-- 底部操作栏 -->
      <div class="settings-actions">
        <button class="btn-secondary" @click="handleReset">{{ t('settings.cancel') }}</button>
        <button class="btn-primary" :disabled="isSaving" @click="handleSave">
          {{ isSaving ? t('common.saving') : t('settings.saveChanges') }}
        </button>
      </div>

    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useUserStore } from '../stores/user';
import { updateProfile } from '../api/user';
import { ElMessage } from 'element-plus';

const { t, locale } = useI18n();
const userStore = useUserStore();

// 状态
const activeTab = ref('profile');
const fileInput = ref<HTMLInputElement | null>(null);
const avatarPreview = ref<string | null>(null);
const isSaving = ref(false);

// 表单数据
const formData = reactive({
  username: '',
  email: '',
  expected_version: 0
});

// 偏好设置
const preferences = reactive({
  language: localStorage.getItem('kmarket_language') || 'en',
  oddsFormat: localStorage.getItem('kmarket_odds_format') || 'decimal',
  timezone: localStorage.getItem('kmarket_timezone') || 'UTC'
});

// 通知设置
const notifications = reactive({
  email: true,
  bets: true,
  results: false
});

// 加载表单数据
function loadFormData() {
  if (userStore.userProfile) {
    formData.username = userStore.userProfile.username || '';
    formData.email = userStore.userProfile.email || '';
    formData.expected_version = userStore.userProfile.version || 0;
  }
}

// 监听 userProfile 变化
watch(() => userStore.userProfile, (newProfile) => {
  if (newProfile) {
    loadFormData();
  }
}, { immediate: true });

onMounted(async () => {
  if (userStore.isLoggedIn && !userStore.userProfile) {
    await userStore.fetchProfile();
  }
  loadFormData();
});

function triggerFileInput() {
  fileInput.value?.click();
}

async function handleFileChange(event: Event) {
  const target = event.target as HTMLInputElement;
  const file = target.files?.[0];

  if (!file) return;

  if (file.size > 2 * 1024 * 1024) {
    ElMessage.error('File size too large (max 2MB)');
    return;
  }

  const reader = new FileReader();
  reader.onload = (e) => {
    avatarPreview.value = e.target?.result as string;
  };
  reader.readAsDataURL(file);

  try {
    await userStore.uploadUserAvatar(file);
    await userStore.fetchProfile();
    ElMessage.success('Avatar updated successfully');
  } catch (e) {
    console.error('Avatar upload failed', e);
    ElMessage.error('Avatar upload failed');
  }
}

async function handleSave() {
  if (activeTab.value === 'preferences') {
    savePreferences();
    return;
  }
  
  if (!userStore.walletAddress) {
    ElMessage.warning('Please connect your wallet first');
    return;
  }

  isSaving.value = true;

  try {
    await updateProfile(
      userStore.walletAddress,
      {
        expected_version: formData.expected_version,
        username: formData.username || undefined,
        email: formData.email || undefined
      },
      userStore.token || undefined
    );

    await userStore.fetchProfile();
    ElMessage.success('Settings saved successfully');
  } catch (e: any) {
    console.error('Save failed:', e);
    ElMessage.error(e.message || 'Failed to save settings');
  } finally {
    isSaving.value = false;
  }
}

function handleReset() {
  loadFormData();
  ElMessage.info('Changes discarded');
}

function savePreferences() {
  localStorage.setItem('kmarket_language', preferences.language);
  localStorage.setItem('kmarket_odds_format', preferences.oddsFormat);
  localStorage.setItem('kmarket_timezone', preferences.timezone);

  if (preferences.language !== locale.value) {
    locale.value = preferences.language;
  }

  ElMessage.success('Preferences saved');
}
</script>

<style scoped>
.settings-view {
  display: flex;
  flex-direction: column;
  gap: 2rem;
  padding: 2rem 1.5rem;
  max-width: 800px;
  margin: 0 auto;
  color: var(--text-primary);
}

/* 页面标题 */
.page-header {
  text-align: center;
  margin-bottom: 2rem;
}

.page-title {
  font-size: 2rem;
  font-weight: 700;
  color: var(--text-primary);
  margin-bottom: 0.5rem;
  font-family: 'Inter', sans-serif;
}

.page-subtitle {
  font-size: 1rem;
  color: var(--text-secondary);
}

/* 设置选项卡 */
.settings-tabs {
  display: flex;
  gap: 1rem;
  padding-bottom: 1px;
  border-bottom: 1px solid var(--border-main);
  overflow-x: auto;
}

.settings-tab {
  background: transparent;
  border: none;
  color: var(--text-secondary);
  padding: 0.75rem 1rem;
  border-bottom: 2px solid transparent;
  font-size: 1rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
  white-space: nowrap;
}

.settings-tab:hover {
  color: var(--text-primary);
}

.settings-tab.active {
  color: var(--color-brand);
  border-bottom-color: var(--color-brand);
}

/* 设置内容 */
.settings-content {
  display: flex;
  flex-direction: column;
  gap: 2rem;
}

.settings-card {
  background: var(--bg-card);
  border: 1px solid var(--border-main);
  border-radius: var(--border-radius-xl);
  padding: 2rem;
  box-shadow: var(--shadow-card);
}

.card-title {
  font-size: 1.25rem;
  font-weight: 600;
  margin-bottom: 1.5rem;
  color: var(--text-primary);
  padding-bottom: 1rem;
  border-bottom: 1px solid var(--border-main);
}

.form-grid {
  display: grid;
  gap: 1.5rem;
  max-width: 500px;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.form-group label {
  font-size: 0.9375rem;
  font-weight: 500;
  color: var(--text-secondary);
}

.form-hint {
  font-size: 0.8125rem;
  color: var(--text-tertiary);
  margin-top: 0.25rem;
}

/* 输入框 & 选择框 */
.input,
.select {
  background: var(--bg-tertiary);
  border: 1px solid var(--border-main);
  border-radius: var(--border-radius);
  padding: 0.75rem 1rem;
  color: var(--text-primary);
  font-size: 1rem;
  transition: all 0.2s ease;
  width: 100%;
}

.input:focus,
.select:focus {
  outline: none;
  border-color: var(--color-brand);
  box-shadow: 0 0 0 3px var(--color-brand-bg);
}

/* 头像上传 */
.avatar-upload-section {
  display: flex;
  align-items: center;
  gap: 1.5rem;
  margin-bottom: 2rem;
  padding: 1.5rem;
  background: var(--bg-tertiary);
  border-radius: var(--border-radius-lg);
  border: 1px dashed var(--border-main);
}

.avatar-preview {
  position: relative;
  width: 80px;
  height: 80px;
  border-radius: 50%;
  overflow: hidden;
  cursor: pointer;
  border: 2px solid var(--border-main);
  background: var(--bg-card);
}

.avatar-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.avatar-overlay {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: 0;
  transition: opacity 0.2s;
}

.avatar-preview:hover .avatar-overlay {
  opacity: 1;
}

.upload-icon {
  font-size: 1.5rem;
}

.hidden-input {
  display: none;
}

.avatar-info {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.avatar-help {
  font-weight: 500;
  color: var(--text-primary);
}

.avatar-format {
  font-size: 0.8125rem;
  color: var(--text-tertiary);
}

/* 通知列表 */
.notification-list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.checkbox-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem;
  background: var(--bg-tertiary);
  border-radius: var(--border-radius);
  cursor: pointer;
}

.checkbox-info {
  display: flex;
  flex-direction: column;
}

.checkbox-label {
  font-weight: 500;
  color: var(--text-primary);
}

.checkbox-desc {
  font-size: 0.8125rem;
  color: var(--text-tertiary);
}

/* 开关 Toggle Switch */
.toggle-switch {
  width: 44px;
  height: 24px;
  background: var(--border-main);
  border-radius: 12px;
  position: relative;
  transition: background 0.2s ease;
}

.toggle-switch.active {
  background: var(--color-brand);
}

.toggle-switch::after {
  content: '';
  width: 20px;
  height: 20px;
  background: #FFFFFF;
  border-radius: 50%;
  position: absolute;
  top: 2px;
  left: 2px;
  transition: transform 0.2s ease;
  box-shadow: 0 1px 2px rgba(0,0,0,0.2);
}

.toggle-switch.active::after {
  transform: translateX(20px);
}

/* 底部操作按钮 */
.settings-actions {
  display: flex;
  gap: 1rem;
  justify-content: flex-end;
  padding-top: 1.5rem;
}

.btn-primary {
  background: var(--color-brand);
  color: #FFFFFF;
  border: none;
  padding: 0.75rem 1.75rem;
  border-radius: var(--border-radius);
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ease;
}

.btn-primary:hover:not(:disabled) {
  background: var(--color-brand-hover);
  transform: translateY(-1px);
  box-shadow: var(--shadow-md);
}

.btn-primary:disabled {
  opacity: 0.7;
  cursor: not-allowed;
}

.btn-secondary {
  background: transparent;
  color: var(--text-secondary);
  border: 1px solid var(--border-main);
  padding: 0.75rem 1.5rem;
  border-radius: var(--border-radius);
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
}

.btn-secondary:hover {
  background: var(--bg-tertiary);
  border-color: var(--border-hover);
  color: var(--text-primary);
}

/* 响应式 */
@media (max-width: 640px) {
  .settings-view {
    padding: 1rem;
  }
  
  .settings-tabs {
    padding-bottom: 0.5rem;
  }
}
</style>
