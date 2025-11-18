'use client'
// Simplified i18n system without next-intl
import { useI18n, I18nProvider } from '@/lib/i18n/client'

export type Locale = 'en' | 'zh' | 'ja' | 'ko';

export const defaultLocale: Locale = 'en';

export const locales: Locale[] = ['en', 'zh', 'ja', 'ko'];

export const localeNames: Record<Locale, string> = {
  en: 'English',
  zh: '中文',
  ja: '日本語',
  ko: '한국어'
};

// Simple translations - we'll use English for now
export const translations: Record<string, string> = {}

export function useSimpleTranslation() {
  const { locale, t, setLocale } = useI18n()
  const changeLocale = (newLocale: Locale) => setLocale(newLocale as any)
  return { locale, t, changeLocale }
}

export { I18nProvider }