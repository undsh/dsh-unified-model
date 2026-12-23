import type { ISessions, SessionListPhase, SessionSnapshot } from '@deepseek-ai/dsh-api-session-controller/client'
import type { ModelDirectoryResolver } from '@deepseek-ai/dsh-client-ui-model-selection/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { RemoteResult } from '@deepseek-ai/dsh-typert-protocol'
import type { ModelSelectionValue } from '@/client/host-model'
import { useSyncExternalStore } from 'react'

export interface SessionRuntime {
  sessions: ISessions
  models: ModelDirectoryResolver
}

type TeamAction = (sessionId: SessionId, enabled: boolean) => Promise<RemoteResult<void>>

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

export function sessionLoadingStage(resolving: boolean, hasGroups: boolean, hasSelectionSnapshot: boolean, externalLoading: boolean) {
  if (resolving)
    return hasGroups && !hasSelectionSnapshot ? 'session' : 'catalog'
  return externalLoading ? 'groups' : undefined
}

export function sessionSelection(next: unknown, current: ModelSelectionValue | null | undefined, resolving: boolean) {
  if (resolving && next && typeof next === 'object' && 'provider' in next && typeof next.provider === 'string' && 'model' in next && typeof next.model === 'string') {
    return {
      provider: next.provider,
      model: next.model,
      ...('reasoningEffort' in next && typeof next.reasoningEffort === 'string' ? { reasoningEffort: next.reasoningEffort } : {}),
    }
  }
  return current
}

function bindings<T>() {
  const active: T[] = []
  const listeners = new Set<() => void>()
  const snapshot = () => active.at(-1)
  function notify() {
    for (const listener of listeners)
      listener()
  }
  function subscribe(listener: () => void) {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }
  return {
    bind(value: T) {
      active.push(value)
      notify()
      return () => {
        const index = active.indexOf(value)
        if (index < 0)
          return
        active.splice(index, 1)
        notify()
      }
    },
    useCurrent() {
      return useSyncExternalStore(subscribe, snapshot, () => undefined)
    },
  }
}

function createRegistry() {
  return { sessionRuntime: bindings<SessionRuntime>(), teamAction: bindings<TeamAction>() }
}

const registryKey = Symbol.for('dsh-unified-model:session-bindings:v1')

declare global {
  interface Window {
    [registryKey]?: ReturnType<typeof createRegistry>
  }
}

const registry = typeof window === 'undefined' ? createRegistry() : window[registryKey] ??= createRegistry()
export const { sessionRuntime, teamAction } = registry
