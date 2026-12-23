import { describe, expect, it } from 'vitest'
import { sessionLoadingStage, sessionPickerStatus, sessionSelection } from '@/client/session-runtime'

describe('session model refresh', () => {
  it('uses the new session model instead of a retained catalog selection during a switch', () => {
    const previous = { provider: 'a', model: 'gpt-6.3-astra' }
    const selected = { provider: 'b', model: 'deepseek-flash', reasoningEffort: 'max' }
    expect(sessionSelection(selected, previous, true)).toEqual(selected)
  })

  it('retains max effort during catalog refresh and respects an explicit return to default', () => {
    const model = { provider: 'magpie', model: 'deepseek-flash' }
    const maximum = { ...model, reasoningEffort: 'max' }
    expect(sessionSelection(maximum, null, true)).toEqual(maximum)
    expect(sessionSelection(maximum, model, true)).toEqual(maximum)
    expect(sessionSelection(model, maximum, true)).toEqual(model)
    expect(sessionSelection(undefined, maximum, true)).toEqual(maximum)
    expect(sessionSelection(model, maximum, false)).toEqual(maximum)
  })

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
