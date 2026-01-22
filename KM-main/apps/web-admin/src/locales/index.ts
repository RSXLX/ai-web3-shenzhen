import { createI18n } from 'vue-i18n'
import zh from './zh'
import en from './en'

const i18n = createI18n({
  locale: 'zh', // 默认显示语言
  fallbackLocale: 'en', // 备用语言
  messages: {
    zh,
    en
  },
  legacy: false, // 组合式 API 模式
  globalInjection: true // 全局注入 $t
})

export default i18n
