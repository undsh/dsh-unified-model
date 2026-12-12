import type { ModelSelectionValue } from '@/client/host-model'
import type { CatalogModelLike, CatalogProviderLike } from '@/utils/model-label'
import { useEffect, useMemo, useRef, useState } from 'react'
import { fetchJson } from '@/client/host-model'

type BillingGroup = NonNullable<CatalogModelLike['billingGroup']>

interface NearTokenModel {
  readonly model: string
  readonly groups: readonly BillingGroup[]
}

interface GroupState {
  readonly model: string
  readonly group: string
  readonly groups: readonly string[]
}

export function expandNearTokenGroups(provider: CatalogProviderLike, entries: readonly NearTokenModel[], current?: GroupState): CatalogProviderLike {
  const byModel = new Map(entries.map(entry => [entry.model, entry.groups]))
  const models = provider.models.flatMap((model): CatalogModelLike[] => {
    const listed = byModel.get(model.id)
    const groups = current?.model === model.id
      ? current.groups.map(group => listed?.find(item => item.group === group) ?? { group })
      : listed
    if (!groups?.length)
      return [model]
    return groups.map(billingGroup => ({ ...model, billingGroup }))
  })
  return { ...provider, models }
}

function messageOf(error: unknown): string {
  return `NearToken: ${error instanceof Error ? error.message : String(error)}`
}

export function useNearTokenGroups(session: string, providers: readonly CatalogProviderLike[], current: ModelSelectionValue | null) {
  const provider = providers.find(item => item.id === 'neartoken' && item.models.some(model => !model.id.includes('::')))
  const model = provider && current?.provider === provider.id && !current.model.includes('::') ? current.model : undefined
  const [entries, setEntries] = useState<readonly NearTokenModel[]>([])
  const [level, setLevel] = useState<GroupState>()
  const [revision, setRevision] = useState(0)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [pending, setPending] = useState<ModelSelectionValue | null>(null)
  const saving = useRef<AbortController | null>(null)

  // keep:effect 目录只给出每个模型的一个分组，按会话补齐可选分组并取消过期请求。
  useEffect(() => {
    if (!provider)
      return
    const controller = new AbortController()
    const { signal } = controller
    const onError = (error: unknown): void => {
      if (!signal.aborted)
        setLoadError(messageOf(error))
    }
    setLoadError(null)
    void fetchJson<{ models: NearTokenModel[] }>('/neartoken/models', { signal }).then(({ models }) => {
      if (!signal.aborted && Array.isArray(models))
        setEntries(models)
    }, onError)
    if (model !== undefined) {
      const query = new URLSearchParams({ session, model })
      void fetchJson<GroupState>(`/neartoken/group?${query}`, { signal }).then((state) => {
        if (!signal.aborted && state.model === model && state.groups.includes(state.group))
          setLevel(state)
      }).catch(onError)
    }
    return () => controller.abort()
  }, [provider, session, model, revision])

  // keep:effect 会话卸载后不再提交分组选择。
  useEffect(() => () => saving.current?.abort(), [session])

  const active = level?.model === model ? level : undefined
  const groups = useMemo(() => providers.map(item => item === provider ? expandNearTokenGroups(item, entries, active) : item), [providers, provider, entries, active])

  async function save(selection: ModelSelectionValue, select: (value: ModelSelectionValue) => Promise<boolean>): Promise<boolean> {
    const { group, ...value } = selection
    if (group === undefined || value.provider !== 'neartoken')
      return select(value)
    const controller = new AbortController()
    saving.current = controller
    setPending(selection)
    setSaveError(null)
    try {
      const sameModel = current?.provider === value.provider && current.model === value.model
      if (!sameModel && !await select(value))
        return false
      if (controller.signal.aborted)
        return false
      const response = await fetch('/neartoken/group', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ session, model: value.model, group }),
        signal: controller.signal,
      })
      if (!response.ok)
        throw new Error(`HTTP ${response.status}`)
      if (controller.signal.aborted)
        return false
      setLevel(undefined)
      setRevision(n => n + 1)
      return true
    }
    catch (error) {
      if (!controller.signal.aborted)
        setSaveError(messageOf(error))
      return false
    }
    finally {
      if (!controller.signal.aborted)
        setPending(null)
    }
  }

  return {
    groups,
    value: active && current ? { ...current, group: active.group } : current,
    pending,
    error: saveError ?? loadError,
    reload: () => {
      setSaveError(null)
      setRevision(n => n + 1)
    },
    save,
  }
}
