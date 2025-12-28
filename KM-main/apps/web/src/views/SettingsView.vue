<template>
  <div class="settings-view">
    <!-- 页面标题 -->
    <div class="page-header">
      <h1>{{ t('settings.settings') }}</h1>
      <p>{{ t('settings.manageAccount') }}</p>
    </div>

    <!-- 设置选项卡 -->
    <div class="settings-tabs">
      <button class="settings-tab active">{{ t('settings.profile') }}</button>
      <button class="settings-tab">{{ t('settings.account') }}</button>
      <button class="settings-tab">{{ t('settings.notifications') }}</button>
      <button class="settings-tab">{{ t('settings.security') }}</button>
      <button class="settings-tab">{{ t('settings.preferences') }}</button>
    </div>

    <!-- 设置内容 -->
    <div class="settings-content">
      <!-- 个人资料设置 -->
      <div class="settings-section">
        <h2 class="section-title">{{ t('settings.personalInformation') }}</h2>
        <div class="settings-form">
          <div class="form-group">
            <label for="fullName">{{ t('settings.fullName') }}</label>
            <input type="text" id="fullName" placeholder="Enter your full name" value="John Doe">
          </div>
          <div class="form-group">
            <label for="email">{{ t('settings.emailAddress') }}</label>
            <input type="email" id="email" placeholder="Enter your email" value="john.doe@example.com" disabled>
          </div>
          <div class="form-group">
            <label for="username">{{ t('settings.username') }}</label>
            <input type="text" id="username" placeholder="Enter your username" value="johndoe123">
          </div>
          <div class="form-group">
            <label for="avatar">{{ t('settings.profilePicture') }}</label>
            <div class="avatar-upload">
              <div class="avatar-preview">
                <span class="avatar-icon">👤</span>
              </div>
              <button class="btn-secondary">{{ t('settings.changeAvatar') }}</button>
            </div>
          </div>
        </div>
      </div>

      <!-- 账户设置 -->
      <div class="settings-section">
        <h2 class="section-title">{{ t('settings.accountSettings') }}</h2>
        <div class="settings-form">
          <div class="form-group">
            <label for="currency">{{ t('settings.currency') }}</label>
            <select id="currency">
              <option value="eur">Euro (€)</option>
              <option value="usd">US Dollar ($)</option>
              <option value="gbp">British Pound (£)</option>
              <option value="cad">Canadian Dollar (C$)</option>
            </select>
          </div>
          <div class="form-group">
            <label for="language">{{ t('settings.language') }}</label>
            <select id="language">
              <option value="en">English</option>
              <option value="es">Español</option>
              <option value="fr">Français</option>
              <option value="de">Deutsch</option>
              <option value="it">Italiano</option>
            </select>
          </div>
          <div class="form-group">
            <label for="timezone">{{ t('settings.timezone') }}</label>
            <select id="timezone">
              <option value="utc">UTC</option>
              <option value="gmt+1">GMT+1 (Central European Time)</option>
              <option value="gmt-5">GMT-5 (Eastern Standard Time)</option>
              <option value="gmt+8">GMT+8 (China Standard Time)</option>
            </select>
          </div>
        </div>
      </div>

      <!-- 通知设置 -->
      <div class="settings-section">
        <h2 class="section-title">{{ t('settings.notificationSettings') }}</h2>
        <div class="settings-form">
          <div class="form-group checkbox">
            <input type="checkbox" id="emailNotifications" checked>
            <label for="emailNotifications">{{ t('settings.emailNotifications') }}</label>
          </div>
          <div class="form-group checkbox">
            <input type="checkbox" id="promoEmails" checked>
            <label for="promoEmails">{{ t('settings.promoEmails') }}</label>
          </div>
          <div class="form-group checkbox">
            <input type="checkbox" id="betNotifications" checked>
            <label for="betNotifications">{{ t('settings.betNotifications') }}</label>
          </div>
          <div class="form-group checkbox">
            <input type="checkbox" id="resultNotifications">
            <label for="resultNotifications">{{ t('settings.resultNotifications') }}</label>
          </div>
          <div class="form-group checkbox">
            <input type="checkbox" id="jackpotAlerts" checked>
            <label for="jackpotAlerts">{{ t('settings.jackpotAlerts') }}</label>
          </div>
        </div>
      </div>

      <!-- 安全设置 -->
      <div class="settings-section">
        <h2 class="section-title">{{ t('settings.securitySettings') }}</h2>
        <div class="settings-form">
          <div class="form-group">
            <label for="currentPassword">{{ t('settings.currentPassword') }}</label>
            <input type="password" id="currentPassword" placeholder="Enter your current password">
          </div>
          <div class="form-group">
            <label for="newPassword">{{ t('settings.newPassword') }}</label>
            <input type="password" id="newPassword" placeholder="Enter your new password">
          </div>
          <div class="form-group">
            <label for="confirmPassword">{{ t('settings.confirmPassword') }}</label>
            <input type="password" id="confirmPassword" placeholder="Confirm your new password">
          </div>
          <div class="form-group checkbox">
            <input type="checkbox" id="twoFactorAuth">
            <label for="twoFactorAuth">{{ t('settings.twoFactorAuth') }}</label>
          </div>
          <div class="form-group">
            <label>{{ t('settings.loginHistory') }}</label>
            <div class="login-history">
              <div class="login-item">
                <div class="login-info">
                  <div class="login-time">Today, 10:30 AM</div>
                  <div class="login-device">Chrome on Windows 10</div>
                </div>
                <div class="login-status">{{ t('settings.active') }}</div>
              </div>
              <div class="login-item">
                <div class="login-info">
                  <div class="login-time">Yesterday, 8:15 PM</div>
                  <div class="login-device">Safari on iOS</div>
                </div>
                <div class="login-status">{{ t('settings.active') }}</div>
              </div>
              <div class="login-item">
                <div class="login-info">
                  <div class="login-time">2 days ago</div>
                  <div class="login-device">Firefox on MacOS</div>
                </div>
                <div class="login-status">{{ t('settings.active') }}</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 保存按钮 -->
      <div class="settings-actions">
        <button class="btn-primary">{{ t('settings.saveChanges') }}</button>
        <button class="btn-secondary">{{ t('settings.cancel') }}</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n';

const { t } = useI18n();
</script>

<style scoped>
.settings-view {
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
  text-decoration: underline;
  text-underline-offset: 4px;
}

.settings-tab.active {
  color: #3b82f6;
  border-bottom-color: #3b82f6;
}

/* 设置内容 */
.settings-content {
  display: flex;
  flex-direction: column;
  gap: 2rem;
}

.settings-section {
  background-color: #000000;
  border: 1px solid #334155;
  border-radius: 0.5rem;
  padding: 1.5rem;
}

.section-title {
  font-size: 1.25rem;
  font-weight: 600;
  margin-bottom: 1rem;
  color: #e2e8f0;
}

/* 设置表单 */
.settings-form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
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
  background-color: #000000;
  border: 1px solid #334155;
  border-radius: 0.375rem;
  padding: 0.75rem;
  color: #e2e8f0;
  font-size: 0.9rem;
  transition: all 0.2s ease;
}

.form-group input:focus,
.form-group select:focus {
  outline: none;
  border-color: #3b82f6;
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
}

.form-group input:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

/* 头像上传 */
.avatar-upload {
  display: flex;
  gap: 1rem;
  align-items: center;
}

.avatar-preview {
  width: 80px;
  height: 80px;
  border-radius: 50%;
  background-color: #000000;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 2px solid #334155;
}

.avatar-icon {
  font-size: 2rem;
}

/* 复选框 */
.form-group.checkbox {
  flex-direction: row;
  align-items: center;
  gap: 0.5rem;
}

.form-group.checkbox input[type="checkbox"] {
  width: 1rem;
  height: 1rem;
  cursor: pointer;
}

/* 登录历史 */
.login-history {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin-top: 0.5rem;
}

.login-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem;
  background-color: #000000;
  border-radius: 0.375rem;
}

.login-info {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.login-time {
  font-size: 0.85rem;
  font-weight: 500;
  color: #e2e8f0;
}

.login-device {
  font-size: 0.75rem;
  color: #94a3b8;
}

.login-status {
  font-size: 0.75rem;
  font-weight: 600;
  color: #10b981;
}

/* 按钮样式 */
.btn-primary,
.btn-secondary {
  padding: 0.75rem 1.5rem;
  border-radius: 0.375rem;
  font-size: 0.9rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ease;
}

.btn-primary {
  background-color: #f97316;
  border: 1px solid #f97316;
  color: white;
}

.btn-primary:hover {
  text-decoration: underline;
  text-underline-offset: 4px;
  background-color: transparent;
}

.btn-secondary {
  background-color: #000000;
  border: 1px solid #334155;
  color: #e2e8f0;
}

.btn-secondary:hover {
  text-decoration: underline;
  text-underline-offset: 4px;
  background-color: transparent;
}

/* 保存按钮 */
.settings-actions {
  display: flex;
  gap: 1rem;
  justify-content: flex-end;
  margin-top: 1rem;
}
</style>