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

const dict: Record<Locale, Record<string, string>> = {
  en: flatten(en as Messages),
  zh: flatten(zh as Messages),
}

export function getTranslator(locale: Locale) {
  const current = dict[locale] || dict.en
  const fallback = dict.en
  const t = (key: string, params?: Record<string, string | number>) => {
    const raw = current[key] ?? fallback[key] ?? key
    if (!params) return raw
    return raw.replace(/\{(.*?)\}/g, (_, p) => String(params[p] ?? `{${p}}`))
  }
  return { t }
}

export function getMessages(locale: Locale) {
  return dict[locale] || dict.en
}