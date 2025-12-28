'use client'

import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import en from '@/messages/en.json'
import zh from '@/messages/zh.json'

export type Locale = 'en' | 'zh'

type Messages = Record<string, any>

function flatten(obj: Messages, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {}
  for (const k of Object.keys(obj)) {
    const key = prefix ? `${prefix}.${k}` : k
    const val = (obj as any)[k]
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      Object.assign(out, flatten(val, key))
    } else {
      out[key] = String(val)
    }
  }
  return out
}

const DICT: Record<Locale, Record<string, string>> = {
  en: flatten(en as Messages),
  zh: flatten(zh as Messages),
}

type Ctx = {
  locale: Locale
  t: (key: string, params?: Record<string, string | number>) => string
  setLocale: (next: Locale) => void
}

const I18nContext = createContext<Ctx | null>(null)

export function I18nProvider({ children, initialLocale }: { children: React.ReactNode; initialLocale: Locale }) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale)

  useEffect(() => {
    try {
      const fromCookie = document.cookie.split(';').map(s => s.trim()).find(s => s.startsWith('locale='))
      const val = fromCookie ? (fromCookie.split('=')[1] as Locale) : null
      let fromLocal: Locale | null = null
      try { const lv = localStorage.getItem('locale'); if (lv && (lv === 'en' || lv === 'zh')) fromLocal = lv as Locale } catch {}
      const useVal = fromLocal ?? val
      if (useVal && (useVal === 'en' || useVal === 'zh')) setLocaleState(useVal)
    } catch {}
  }, [])

  const setLocale = (next: Locale) => {
    setLocaleState(next)
    try {
      document.cookie = `locale=${next};path=/;max-age=${60 * 60 * 24 * 365}`
      localStorage.setItem('locale', next)
    } catch {}
  }

  const t = useMemo(() => {
    const current = DICT[locale] || DICT.en
    const fallback = DICT.en
    return (key: string, params?: Record<string, string | number>) => {
      const raw = current[key] ?? fallback[key] ?? key
      if (!params) return raw
      return raw.replace(/\{(.*?)\}/g, (_, p) => String(params[p] ?? `{${p}}`))
    }
  }, [locale])

  const value: Ctx = { locale, t, setLocale }
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n() {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error('I18nProvider missing')
  return ctx
}