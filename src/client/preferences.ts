import type { ReasoningSliderConfig } from '@/utils/slider-config'
import { useSyncExternalStore } from 'react'
import { DEFAULT_SLIDER_CONFIG } from '@/utils/slider-config'

const STORAGE_KEY = 'dsh-unified-model:preferences:v1'

/** Persisted user preferences for composer takeover and reasoning effort slider styling. */
export interface UnifiedModelPreferences {
  readonly grouping: 'model' | 'provider'
  /** Replace the built-in DSH composer model picker when `true`. Defaults to `false`. */
  readonly takeoverComposer: boolean
  /** Global reasoning effort slider defaults shared by the composer seat and settings preview. */
  readonly slider: ReasoningSliderConfig
}

export const DEFAULT_PREFERENCES: UnifiedModelPreferences = {
  grouping: 'model',
  takeoverComposer: false,
  slider: { ...DEFAULT_SLIDER_CONFIG, enabled: true, effect: 'flow' },
}

const listeners = new Set<() => void>()
let cached: UnifiedModelPreferences | null = null

function readStorage(): UnifiedModelPreferences {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined')
    return DEFAULT_PREFERENCES
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw)
      return DEFAULT_PREFERENCES
    const parsed = JSON.parse(raw) as Partial<UnifiedModelPreferences>
    return {
      grouping: parsed.grouping === 'provider' ? 'provider' : DEFAULT_PREFERENCES.grouping,
      takeoverComposer: parsed.takeoverComposer === true,
      slider: {
        ...DEFAULT_PREFERENCES.slider,
        ...(typeof parsed.slider === 'object' && parsed.slider !== null ? parsed.slider : {}),
      },
    }
  }
  catch {
    return DEFAULT_PREFERENCES
  }
}

/** Read the current unified-model user preferences from memory/localStorage. */
export function getPreferences(): UnifiedModelPreferences {
  if (cached === null)
    cached = readStorage()
  return cached
}

/** Persist and broadcast updated unified-model preferences. */
export function setPreferences(next: UnifiedModelPreferences): void {
  cached = next
  if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    }
    catch {}
  }
  for (const listener of listeners)
    listener()
}

/** Update unified-model preferences using an immutable updater callback. */
export function updatePreferences(
  updater: (current: UnifiedModelPreferences) => UnifiedModelPreferences,
): void {
  setPreferences(updater(getPreferences()))
}

/** Restore unified-model preferences back to their factory defaults. */
export function resetPreferences(): void {
  setPreferences(DEFAULT_PREFERENCES)
}

export function subscribePreferences(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** React hook subscribing to unified-model preferences via `useSyncExternalStore`. */
export function useUnifiedModelPreferences(): UnifiedModelPreferences {
  return useSyncExternalStore(subscribePreferences, getPreferences, () => DEFAULT_PREFERENCES)
}
