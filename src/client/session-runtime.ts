import type { ISessions } from '@deepseek-ai/dsh-api-session-controller/client'
import type { ModelDirectoryResolver } from '@deepseek-ai/dsh-client-ui-model-selection/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { RemoteResult } from '@deepseek-ai/dsh-typert-protocol'
import { useSyncExternalStore } from 'react'

export interface SessionRuntime {
  sessions: ISessions
  models: ModelDirectoryResolver
  setTeamMode: (sessionId: SessionId, enabled: boolean) => Promise<RemoteResult<void>>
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
