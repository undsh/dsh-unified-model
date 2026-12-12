import { afterEach, describe, expect, it } from 'vitest'
import { config, shouldTakeOverComposer, subscribeComposer } from '@/client/config'
import { getPreferences, resetPreferences, updatePreferences } from '@/client/preferences'

describe('config.composer', () => {
  afterEach(() => {
    config.composer({ enable: true })
    resetPreferences()
  })

  it('yields the composer without overwriting the user preference and restores it on enable', () => {
    updatePreferences(current => ({ ...current, takeoverComposer: true }))
    expect(shouldTakeOverComposer()).toBe(true)
    const changes: boolean[] = []
    const unsubscribe = subscribeComposer(() => changes.push(shouldTakeOverComposer()))
    try {
      config.composer({ enable: false })
      config.composer({ enable: false })
      expect(getPreferences().takeoverComposer).toBe(true)
      expect(shouldTakeOverComposer()).toBe(false)
      config.composer({ enable: true })
      expect(shouldTakeOverComposer()).toBe(true)
    }
    finally {
      unsubscribe()
    }
    config.composer({ enable: false })
    expect(changes).toEqual([false, true])
  })

  it('keeps the composer unavailable across preference changes and never forces takeover', () => {
    config.composer({ enable: false })
    updatePreferences(current => ({ ...current, takeoverComposer: true }))
    expect(shouldTakeOverComposer()).toBe(false)
    resetPreferences()
    config.composer({ enable: true })
    expect(shouldTakeOverComposer()).toBe(false)
  })
})
