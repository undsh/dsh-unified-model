import type { CatalogProviderLike } from '@/utils/model-label'
import type { ModelMetadataTable } from '@/utils/model-metadata'
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'

/** Selected provider, model identifier, and optional reasoning effort level. */
export interface ModelSelectionValue {
  /** Provider identifier (e.g. `'deepseek-official'`). */
  readonly provider: string
  /** Model identifier within the provider. */
  readonly model: string
  readonly group?: string
  /** Optional reasoning effort level identifier. */
  readonly reasoningEffort?: string
}

/** Provider load failure entry returned by a model catalog. */
export interface ModelCatalogFailureLike {
  /** Provider identifier that failed to load. */
  readonly id: string
  /** Display name of the provider. */
  readonly name: string
  /** Human-readable error message. */
  readonly message: string
}

/** Structural model catalog accepted by `<ModelSelect />`. */
export interface ModelCatalogLike {
  /** Optional host default selection. */
  readonly default?: ModelSelectionValue
  /** Optional list of routable provider IDs. */
  readonly routableProviders?: readonly string[]
  /** Available provider groups and their models. */
  readonly groups: readonly CatalogProviderLike[]
  /** Partial provider fetch failures, if any. */
  readonly failures: readonly ModelCatalogFailureLike[]
}

export const EMPTY_CATALOG: ModelCatalogLike = {
  groups: [],
  failures: [],
}

interface HostModelSnapshot {
  readonly catalog: ModelCatalogLike | null
  readonly defaultSelection: ModelSelectionValue | null
  readonly metadata: ModelMetadataTable | null
  readonly loading: boolean
  readonly error: string | null
  readonly saving: ModelSelectionValue | null
}

let snapshot: HostModelSnapshot = {
  catalog: null,
  defaultSelection: null,
  metadata: null,
  loading: false,
  error: null,
  saving: null,
}

const listeners = new Set<() => void>()
let inflightLoad: Promise<void> | null = null
let inflightMetadata: Promise<void> | null = null

function publish(next: HostModelSnapshot): void {
  snapshot = next
  for (const listener of listeners)
    listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: 'same-origin',
    ...init,
    headers: {
      accept: 'application/json',
      ...(init?.body ? { 'content-type': 'application/json' } : {}),
      ...init?.headers,
    },
  })
  if (!response.ok) {
    let message = `HTTP ${response.status}`
    try {
      const payload = await response.json() as { message?: string }
      if (typeof payload.message === 'string' && payload.message !== '')
        message = payload.message
    }
    catch {}
    throw new Error(message)
  }
  return response.json() as Promise<T>
}

export function useStartupDefault(enabled: boolean): ModelSelectionValue | undefined {
  const [selection, setSelection] = useState<ModelSelectionValue>()
  // keep:effect Cancel the lightweight default lookup once the session directory is ready.
  useEffect(() => {
    if (!enabled)
      return
    const controller = new AbortController()
    const { signal } = controller
    void fetchJson<{ selection: ModelSelectionValue }>('/api/unified-model/default', { signal }).then((result) => {
      if (!signal.aborted)
        setSelection(result.selection)
    }, () => {
      if (!signal.aborted)
        setSelection(undefined)
    })
    return () => {
      controller.abort()
      setSelection(undefined)
    }
  }, [enabled])
  return enabled ? selection : undefined
}

/** Refresh the cached DSH host model catalog and optionally the host default selection. */
export async function refreshHostModelData(includeDefault: boolean): Promise<void> {
  if (inflightLoad !== null)
    return inflightLoad
  publish({ ...snapshot, loading: true, error: null })
  const task = (async () => {
    try {
      const catalog = await fetchJson<ModelCatalogLike>('/api/unified-model/catalog')
      let defaultSelection = snapshot.defaultSelection ?? catalog.default ?? null
      if (includeDefault) {
        try {
          const current = await fetchJson<{ selection: ModelSelectionValue }>('/api/unified-model/default')
          defaultSelection = current.selection
        }
        catch {
          defaultSelection = catalog.default ?? defaultSelection
        }
      }
      publish({
        ...snapshot,
        catalog,
        defaultSelection,
        loading: false,
        error: null,
      })
    }
    catch (error) {
      publish({
        ...snapshot,
        loading: false,
        error: error instanceof Error ? error.message : String(error),
      })
    }
    finally {
      inflightLoad = null
    }
  })()
  inflightLoad = task
  return task
}

/** Persist a new default model selection to the DSH host via `PATCH /api/unified-model/default`. */
export async function saveHostDefaultModel(selection: ModelSelectionValue): Promise<boolean> {
  publish({ ...snapshot, saving: selection, error: null })
  try {
    const result = await fetchJson<{ selection: ModelSelectionValue }>('/api/unified-model/default', {
      method: 'PATCH',
      body: JSON.stringify(selection),
    })
    publish({
      ...snapshot,
      defaultSelection: result.selection,
      catalog: snapshot.catalog ? { ...snapshot.catalog, default: result.selection } : snapshot.catalog,
      saving: null,
      error: null,
    })
    return true
  }
  catch (error) {
    publish({
      ...snapshot,
      saving: null,
      error: error instanceof Error ? error.message : String(error),
    })
    return false
  }
}

/** Fetch `@earendil-works/pi-ai` display-name and family-group metadata once from `/api/unified-model/metadata`. */
export async function refreshHostModelMetadata(): Promise<void> {
  if (snapshot.metadata !== null || inflightMetadata !== null)
    return inflightMetadata ?? Promise.resolve()
  const task = (async () => {
    try {
      const payload = await fetchJson<{ models?: ModelMetadataTable }>('/api/unified-model/metadata')
      publish({
        ...snapshot,
        metadata: payload.models ?? {},
      })
    }
    catch {
      publish({
        ...snapshot,
        metadata: {},
      })
    }
    finally {
      inflightMetadata = null
    }
  })()
  inflightMetadata = task
  return task
}

/** Subscribe to host-served `@earendil-works/pi-ai` display metadata when no custom table is passed. */
export function useHostModelMetadata(enabled: boolean): ModelMetadataTable | undefined {
  const state = useSyncExternalStore(subscribe, () => snapshot, () => snapshot)

  // keep:effect Load host pi-ai model display metadata once when no explicit metadata table is supplied.
  useEffect(() => {
    if (!enabled || state.metadata !== null)
      return
    void refreshHostModelMetadata()
  }, [enabled, state.metadata])

  return state.metadata ?? undefined
}

/** Subscribe to DSH host model catalog and default selection state. */
export function useHostModelState(enabledCatalog: boolean, enabledDefault: boolean): {
  readonly catalog: ModelCatalogLike
  readonly defaultSelection: ModelSelectionValue | null
  readonly loading: boolean
  readonly error: string | null
  readonly saving: ModelSelectionValue | null
  readonly reload: () => void
  readonly saveDefault: (selection: ModelSelectionValue) => Promise<boolean>
} {
  const state = useSyncExternalStore(subscribe, () => snapshot, () => snapshot)
  const [requested, setRequested] = useState(false)

  // keep:effect Trigger initial host catalog/default fetch when component relies on host data.
  useEffect(() => {
    if (!enabledCatalog && !enabledDefault)
      return
    if (requested && state.catalog !== null && (!enabledDefault || state.defaultSelection !== null))
      return
    setRequested(true)
    void refreshHostModelData(enabledDefault)
  }, [enabledCatalog, enabledDefault, requested, state.catalog, state.defaultSelection])

  const reload = useCallback(() => {
    void refreshHostModelData(enabledDefault)
  }, [enabledDefault])

  return {
    catalog: state.catalog ?? EMPTY_CATALOG,
    defaultSelection: state.defaultSelection,
    loading: state.loading,
    error: state.error,
    saving: state.saving,
    reload,
    saveDefault: saveHostDefaultModel,
  }
}
