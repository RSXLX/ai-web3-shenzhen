import { describe, it, expect } from 'vitest'
import { getTranslator } from '@/lib/i18n/server'

describe('i18n', () => {
  it('translates known keys', () => {
    const { t } = getTranslator('en')
    expect(t('common.loading')).toBeDefined()
    expect(t('navigation.home')).toBe('Home')
  })

  it('falls back to en when missing', () => {
    const { t } = getTranslator('zh')
    expect(t('navigation.home')).toBe('首页')
    expect(t('non.exist.key')).toBe('non.exist.key')
  })

  it('supports interpolation', () => {
    const { t } = getTranslator('en')
    const str = 'Hello, {name}!'
    expect(t(str, { name: 'KM' })).toBe('Hello, KM!')
  })
})