import { useSyncExternalStore } from 'react'
import { getPreferences } from '@/client/preferences'

let composerEnabled = true
const listeners = new Set<() => void>()

export const config = {
  composer({ enable }: { enable: boolean }): void {
    if (composerEnabled === enable)
      return
    composerEnabled = enable
    for (const listener of listeners)
      listener()
  },
}

function isComposerEnabled(): boolean {
  return composerEnabled
}

export function shouldTakeOverComposer(): boolean {
  return composerEnabled && getPreferences().takeoverComposer
}

export function subscribeComposer(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useComposerEnabled(): boolean {
  return useSyncExternalStore(subscribeComposer, isComposerEnabled, isComposerEnabled)
}
