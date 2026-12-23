import { describe, expect, it } from 'vitest'
import { sessionLoadingStage, sessionPickerStatus } from '@/client/session-runtime'

describe('session model refresh', () => {
  it('distinguishes the initial catalog, session sync, and outstanding provider groups', () => {
    expect(sessionLoadingStage(true, false, false, true)).toBe('catalog')
    expect(sessionLoadingStage(true, true, false, true)).toBe('session')
    expect(sessionLoadingStage(false, true, true, true)).toBe('groups')
    expect(sessionLoadingStage(false, true, true, false)).toBeUndefined()
  })

  it('does not mistake a refreshing catalog with retained rows for an external group request', () => {
    expect(sessionLoadingStage(true, true, true, false)).toBe('catalog')
    expect(sessionLoadingStage(false, false, true, false)).toBeUndefined()
  })
})

describe('session model picker availability', () => {
  it('keeps an open conversation selectable when the list is late or omits its row', () => {
    for (const phase of ['pending', 'ready'] as const) {
      expect(sessionPickerStatus({ phase, listed: false, binding: 'live' })).toBe('available')
    }
  })

  it('waits for the initial list and only acquires a known session', () => {
    expect(sessionPickerStatus({ phase: 'pending', listed: false, binding: undefined })).toBe('loading')
    expect(sessionPickerStatus({ phase: 'ready', listed: false, binding: undefined })).toBe('unavailable')
    expect(sessionPickerStatus({ phase: 'ready', listed: true, binding: undefined })).toBe('available')
  })

  it('respects removal and subagent eligibility even if the session ID stays the same', () => {
    const target = { phase: 'ready', listed: true, binding: 'live' } as const
    expect(sessionPickerStatus({ ...target, binding: 'removed' })).toBe('unavailable')
    expect(sessionPickerStatus({ ...target, mode: 'unknown' })).toBe('unavailable')
    expect(sessionPickerStatus({ ...target, mode: 'continuable' })).toBe('available')
  })
})
