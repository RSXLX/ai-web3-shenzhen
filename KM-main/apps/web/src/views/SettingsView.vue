<template>
  <div class="settings-view">
    <!-- 页面标题 -->
    <div class="page-header">
      <h1>{{ t('settings.settings') }}</h1>
      <p>{{ t('settings.manageAccount') }}</p>
    </div>

    <!-- 设置选项卡 -->
    <div class="settings-tabs">
      <button 
        class="settings-tab" 
        :class="{ active: activeTab === 'profile' }"
        @click="activeTab = 'profile'"
      >{{ t('settings.profile') }}</button>
      <button 
        class="settings-tab"
        :class="{ active: activeTab === 'account' }"
        @click="activeTab = 'account'"
      >{{ t('settings.account') }}</button>
      <button 
        class="settings-tab"
        :class="{ active: activeTab === 'notifications' }"
        @click="activeTab = 'notifications'"
      >{{ t('settings.notifications') }}</button>
    </div>

    <!-- 设置内容 -->
    <div class="settings-content">
      <!-- Profile Section -->
      <div v-show="activeTab === 'profile'" class="settings-section">
        <h2 class="section-title">{{ t('settings.personalInformation') }}</h2>
        
        <!-- Avatar Upload -->
        <div class="avatar-upload-section">
          <div class="avatar-preview">
            <img :src="avatarPreview || userStore.userProfile?.avatar_url || '/images/default-avatar.png'" alt="Avatar" class="avatar-img" />
            <div class="avatar-overlay" @click="triggerFileInput">
              <span class="upload-icon">📷</span>
            </div>
          </div>
          <input 
            type="file" 
            ref="fileInput" 
            accept="image/*" 
            class="hidden-input" 
            @change="handleFileChange"
          />
          <div class="avatar-info">
            <p class="avatar-help">Click to upload new avatar</p>
            <p class="avatar-format">JPG, PNG, GIF max 2MB</p>
          </div>
        </div>

        <div class="settings-form">
          <div class="form-group">
            <label for="username">{{ t('settings.username') }}</label>
            <input 
              type="text" 
              id="username" 
              v-model="formData.username"
              placeholder="Enter your username"
            />
          </div>
          <div class="form-group">
            <label for="email">{{ t('settings.emailAddress') }}</label>
            <input 
              type="email" 
              id="email" 
              v-model="formData.email"
              placeholder="Enter your email"
            />
            <span class="form-hint">Email is optional but recommended for notifications</span>
          </div>
        </div>
      </div>

      <!-- Account Settings -->
      <div v-show="activeTab === 'account'" class="settings-section">
        <h2 class="section-title">{{ t('settings.accountSettings') }}</h2>
        <div class="settings-form">
          <div class="form-group">
            <label>{{ t('settings.language') }}</label>
            <select v-model="preferences.language" class="form-select" @change="savePreferences">
              <option value="en">English</option>
              <option value="zh">中文</option>
            </select>
          </div>
          <div class="form-group">
            <label>{{ t('settings.oddsFormat') }}</label>
            <select v-model="preferences.oddsFormat" class="form-select" @change="savePreferences">
              <option value="decimal">Decimal (2.50)</option>
              <option value="american">American (+150)</option>
            </select>
          </div>
          <div class="form-group">
            <label>{{ t('settings.timezone') }}</label>
            <select v-model="preferences.timezone" class="form-select" @change="savePreferences">
              <option value="UTC">UTC</option>
              <option value="Asia/Shanghai">Asia/Shanghai (GMT+8)</option>
              <option value="America/New_York">America/New_York (EST)</option>
              <option value="Europe/London">Europe/London (GMT)</option>
            </select>
          </div>
        </div>
      </div>

      <!-- 通知设置 -->
      <div v-show="activeTab === 'notifications'" class="settings-section">
        <h2 class="section-title">{{ t('settings.notificationSettings') }}</h2>
        <div class="settings-form">
          <div class="form-group checkbox">
            <input type="checkbox" id="emailNotifications" v-model="notifications.email" />
            <label for="emailNotifications">{{ t('settings.emailNotifications') }}</label>
          </div>
          <div class="form-group checkbox">
            <input type="checkbox" id="betNotifications" v-model="notifications.bets" />
            <label for="betNotifications">{{ t('settings.betNotifications') }}</label>
          </div>
          <div class="form-group checkbox">
            <input type="checkbox" id="resultNotifications" v-model="notifications.results" />
            <label for="resultNotifications">{{ t('settings.resultNotifications') }}</label>
          </div>
        </div>
      </div>

      <!-- 保存按钮 -->
      <div class="settings-actions">
        <button 
          class="btn-primary" 
          @click="handleSave"
          :disabled="isSaving"
        >
          {{ isSaving ? 'Saving...' : t('settings.saveChanges') }}
        </button>
        <button class="btn-secondary" @click="handleReset">{{ t('settings.cancel') }}</button>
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

// 从 userProfile 加载表单数据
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
  // 确保加载用户数据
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
  
  // Validate size (2MB)
  if (file.size > 2 * 1024 * 1024) {
    ElMessage.error('File size too large (max 2MB)');
    return;
  }

  // Preview
  const reader = new FileReader();
  reader.onload = (e) => {
    avatarPreview.value = e.target?.result as string;
  };
  reader.readAsDataURL(file);

  // Upload
  try {
    await userStore.uploadUserAvatar(file);
    await userStore.fetchProfile();
    ElMessage.success('Avatar updated successfully');
  } catch (e) {
    console.error('Avatar upload failed', e);
    ElMessage.error('Avatar upload failed');
  }
}

// 保存个人设置
async function handleSave() {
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
    
    // 刷新 profile 获取最新数据（包括新的 version）
    await userStore.fetchProfile();
    
    ElMessage.success('Settings saved successfully');
  } catch (e: any) {
    console.error('Save failed:', e);
    ElMessage.error(e.message || 'Failed to save settings');
  } finally {
    isSaving.value = false;
  }
}

// 重置表单
function handleReset() {
  loadFormData();
  ElMessage.info('Changes discarded');
}

function savePreferences() {
  localStorage.setItem('kmarket_language', preferences.language);
  localStorage.setItem('kmarket_odds_format', preferences.oddsFormat);
  localStorage.setItem('kmarket_timezone', preferences.timezone);
  
  // Apply language change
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
  padding: 2rem;
  max-width: 800px;
  margin: 0 auto;
}

/* 页面标题 */
.page-header {
  text-align: center;
  margin-bottom: 1rem;
}

.page-header h1 {
  font-size: 2rem;
  margin-bottom: 0.5rem;
  color: #e2e8f0;
}

.page-header p {
  font-size: 1rem;
  color: #94a3b8;
}

/* 设置选项卡 */
.settings-tabs {
  display: flex;
  gap: 0.5rem;
  overflow-x: auto;
  padding-bottom: 0.5rem;
  border-bottom: 1px solid #334155;
}

.settings-tab {
  background-color: transparent;
  border: none;
  color: #94a3b8;
  padding: 0.75rem 1.5rem;
  border-bottom: 2px solid transparent;
  font-size: 0.9rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
  white-space: nowrap;
}

.settings-tab:hover {
  color: #e2e8f0;
}

.settings-tab.active {
  color: #f97316;
  border-bottom-color: #f97316;
}

/* 设置内容 */
.settings-content {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.settings-section {
  background-color: #0f172a;
  border: 1px solid #334155;
  border-radius: 0.75rem;
  padding: 1.5rem;
}

.section-title {
  font-size: 1.25rem;
  font-weight: 600;
  margin-bottom: 1.5rem;
  color: #e2e8f0;
}

/* 设置表单 */
.settings-form {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.form-group label {
  font-size: 0.9rem;
  font-weight: 500;
  color: #cbd5e1;
}

.form-group input,
.form-group select {
  background-color: #1e293b;
  border: 1px solid #334155;
  border-radius: 0.5rem;
  padding: 0.75rem 1rem;
  color: #e2e8f0;
  font-size: 0.95rem;
  transition: all 0.2s ease;
}

.form-group input:focus,
.form-group select:focus {
  outline: none;
  border-color: #f97316;
  box-shadow: 0 0 0 3px rgba(249, 115, 22, 0.1);
}

.form-group input:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.form-hint {
  font-size: 0.75rem;
  color: #64748b;
}

/* 头像上传 */
.avatar-upload-section {
  display: flex;
  align-items: center;
  gap: 20px;
  margin-bottom: 24px;
  padding: 16px;
  background: rgba(255, 255, 255, 0.03);
  border-radius: 12px;
}

.avatar-preview {
  position: relative;
  width: 80px;
  height: 80px;
  border-radius: 50%;
  overflow: hidden;
  cursor: pointer;
  border: 2px solid #334155;
  background-color: #1e293b;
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
  font-size: 24px;
}

.hidden-input {
  display: none;
}

.avatar-info {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.avatar-help {
  font-weight: 500;
  color: #e2e8f0;
  margin: 0;
}

.avatar-format {
  font-size: 12px;
  color: #94a3b8;
  margin: 0;
}

/* 复选框 */
.form-group.checkbox {
  flex-direction: row;
  align-items: center;
  gap: 0.75rem;
}

.form-group.checkbox input[type="checkbox"] {
  width: 1.1rem;
  height: 1.1rem;
  cursor: pointer;
  accent-color: #f97316;
}

/* 按钮样式 */
.btn-primary,
.btn-secondary {
  padding: 0.75rem 1.5rem;
  border-radius: 0.5rem;
  font-size: 0.95rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ease;
}

.btn-primary {
  background-color: #f97316;
  border: 1px solid #f97316;
  color: white;
}

.btn-primary:hover:not(:disabled) {
  background-color: #ea580c;
}

.btn-primary:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.btn-secondary {
  background-color: transparent;
  border: 1px solid #334155;
  color: #e2e8f0;
}

.btn-secondary:hover {
  background-color: rgba(255, 255, 255, 0.05);
}

/* 保存按钮 */
.settings-actions {
  display: flex;
  gap: 1rem;
  justify-content: flex-end;
  padding-top: 1rem;
  border-top: 1px solid #334155;
}
</style>
