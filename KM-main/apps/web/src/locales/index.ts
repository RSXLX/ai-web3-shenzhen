import { createI18n } from 'vue-i18n';
import en from './en';
import zh from './zh';

const messages = {
  en,
  zh
};

const i18n = createI18n({
  legacy: false,
  locale: localStorage.getItem('language') || 'zh', // 默认使用中文
  fallbackLocale: 'en',
  messages
});

export default i18n;