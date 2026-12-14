import type { ISessions, SessionListPhase, SessionSnapshot } from '@deepseek-ai/dsh-api-session-controller/client'
import type { ModelDirectoryResolver } from '@deepseek-ai/dsh-client-ui-model-selection/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { RemoteResult } from '@deepseek-ai/dsh-typert-protocol'
import { useSyncExternalStore } from 'react'

export interface SessionRuntime {
  sessions: ISessions
  models: ModelDirectoryResolver
  setTeamMode: (sessionId: SessionId, enabled: boolean) => Promise<RemoteResult<void>>
}

interface PickerTarget {
  phase: SessionListPhase
  listed: boolean
  binding: 'live' | 'removed' | undefined
  mode?: NonNullable<SessionSnapshot['subagent']>['address']['mode']
}

export function sessionPickerStatus({ phase, listed, binding, mode }: PickerTarget): 'available' | 'loading' | 'unavailable' {
  if (binding === 'removed' || (mode !== undefined && mode !== 'continuable'))
    return 'unavailable'
  if (listed || binding === 'live')
    return 'available'
  return phase === 'pending' ? 'loading' : 'unavailable'
}

let runtime: SessionRuntime | undefined
const listeners = new Set<() => void>()

function publish(next: SessionRuntime | undefined): void {
  runtime = next
  for (const listener of listeners)
    listener()
}

export function bindSessionRuntime(next: SessionRuntime): () => void {
  publish(next)
  return () => {
    if (runtime === next)
      publish(undefined)
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useSessionRuntime(): SessionRuntime | undefined {
  return useSyncExternalStore(subscribe, () => runtime, () => undefined)
}
