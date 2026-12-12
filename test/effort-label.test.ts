import { describe, expect, it } from 'vitest'
import { resolveEffortLabel } from '@/utils/effort-label'

describe('resolveEffortLabel', () => {
  it('maps every known thinking level to its Chinese display label', () => {
    const levels = ['off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'] as const
    expect(levels.map(id => resolveEffortLabel({ id, name: id }, 'zh'))).toEqual([
      '关闭',
      '最低',
      '低',
      '中',
      '高',
      '很高',
      '最高',
    ])
  })

  it('maps provider-supplied effort names and aliases by their canonical level', () => {
    expect(resolveEffortLabel({ id: 'x-high', name: 'Extra High' }, 'zh')).toBe('很高')
    expect(resolveEffortLabel({ id: 'reasoning-off', name: 'None' }, 'zh')).toBe('关闭')
    expect(resolveEffortLabel({ id: 'low', name: '低' }, 'zh')).toBe('低')
    expect(resolveEffortLabel({ id: 'max', name: '最高' }, 'zh')).toBe('最高')
  })

  it('keeps unknown provider labels and falls back to the identifier for an empty name', () => {
    expect(resolveEffortLabel({ id: 'turbo', name: 'Turbo' }, 'zh')).toBe('Turbo')
    expect(resolveEffortLabel({ id: 'turbo', name: '  ' }, 'zh')).toBe('turbo')
  })

  it('uses English canonical labels outside Chinese', () => {
    expect(resolveEffortLabel({ id: 'xhigh', name: 'xhigh' }, 'en')).toBe('XHigh')
    expect(resolveEffortLabel({ id: 'off', name: '关闭' }, 'en')).toBe('Off')
    expect(resolveEffortLabel({ id: 'turbo', name: 'Turbo' }, 'en')).toBe('Turbo')
  })
})
