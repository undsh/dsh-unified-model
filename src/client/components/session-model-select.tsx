import type { SessionBinding, SessionReference } from '@deepseek-ai/dsh-api-session-controller/client'
import type { ModelDirectory } from '@deepseek-ai/dsh-client-ui-model-selection/client'
import type { ReactNode } from 'react'
import type { ModelMenuProps, ModelSelectTeam } from '@/client/components/model-menu'
import type { ModelSelectionValue } from '@/client/host-model'
import type { UnifiedLocaleKey } from '@/client/locale'
import type { SessionRuntime } from '@/client/session-runtime'
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives'
import { SessionId } from '@deepseek-ai/dsh-session/types'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { ModelMenu } from '@/client/components/model-menu'
import { EMPTY_CATALOG, useStartupDefault } from '@/client/host-model'
import { detectLocale, translate } from '@/client/locale'
import { useUnifiedModelPreferences } from '@/client/preferences'
import { sessionLoadingStage, sessionPickerStatus, sessionRuntime, teamAction } from '@/client/session-runtime'

declare module '@deepseek-ai/dsh-api-session-controller/client' {
  interface SessionReferenceSourceMap {
    'dsh-unified-model': unknown
  }
}

interface SessionSource {
  runtime: SessionRuntime
  binding: SessionBinding
  directory: ModelDirectory
  signal: AbortSignal
}

function subscribeIdle() {
  return () => {}
}

export function SessionModelSelect({ session, ...props }: ModelMenuProps & { session: string }): ReactNode {
  const runtime = sessionRuntime.useCurrent()
  const sessionId = SessionId(session)
  const sessions = runtime?.sessions
  const refs = sessions?.retainInfo(sessionId)
  const binding = useSyncExternalStore(refs?.subscribe ?? subscribeIdle, () => sessions?.binding(sessionId))
  const removed = useSyncExternalStore(
    listener => binding ? binding.session.subscribe(listener) : subscribeIdle(),
    () => binding?.session.getSnapshot().removed,
  )
  const status = useSyncExternalStore(sessions?.list.subscribe ?? subscribeIdle, () => {
    if (!sessions)
      return 'loading'
    const { byId, phase } = sessions.list.getSnapshot()
    return sessionPickerStatus({
      phase,
      listed: Object.hasOwn(byId, sessionId),
      binding: binding && (removed ? 'removed' : 'live'),
      mode: sessions.subagentAddress(sessionId)?.mode,
    })
  })
  const [source, setSource] = useState<SessionSource>()
  const [error, setError] = useState<string>()
  const [attempt, setAttempt] = useState(0)

  // keep:effect Retain this exact session generation until the picker unmounts or changes target.
  useEffect(() => {
    if (status !== 'available' || !runtime || !sessions || !refs)
      return
    setError(undefined)
    const controller = new AbortController()
    const { signal } = controller
    let reference: SessionReference | undefined
    const fail = (reason: unknown): void => {
      if (!signal.aborted)
        setError(reason instanceof Error ? reason.message : String(reason))
    }
    try {
      reference = sessions.retain(sessionId, { source: 'dsh-unified-model', signal })
      setSource({ runtime, binding: reference.binding, directory: runtime.models.directoryFor(sessionId), signal })
      void reference.ready.catch(fail)
    }
    catch (reason) {
      reference?.release()
      fail(reason)
      return
    }
    const retained = reference.binding
    const unsubscribe = refs.subscribe(() => {
      if (sessions.binding(sessionId) !== retained)
        setAttempt(n => n + 1)
    })
    return () => {
      unsubscribe()
      controller.abort()
      reference.release()
      setSource(undefined)
    }
  }, [runtime, sessions, sessionId, status, attempt, refs])

  if (status === 'unavailable')
    return null
  if (status === 'available' && error !== undefined) {
    return (
      <Button variant="ghost" disabled={props.disabled} title={error} onClick={() => setAttempt(n => n + 1)}>
        {translate(detectLocale(props.locale ?? 'auto'), 'retry')}
      </Button>
    )
  }
  const active = status === 'available' && source && source.runtime === runtime && source.binding === binding ? source : undefined
  return <SessionModelSeat {...props} source={active} />
}

function SessionModelSeat({ source, ...props }: ModelMenuProps & { source: SessionSource | undefined }): ReactNode {
  const directory = source?.directory
  const session = source?.binding.session
  const setTeamMode = teamAction.useCurrent()
  const state = useSyncExternalStore(directory?.store.subscribe ?? subscribeIdle, () => directory?.store.getSnapshot())
  const preferences = useUnifiedModelPreferences()
  const locale = detectLocale(props.locale ?? 'auto')
  const t = (key: UnifiedLocaleKey, params?: Record<string, string | number>): string =>
    translate(locale, key, params)

  const [failure, setFailure] = useState<string | null>(null)
  const [reload, setReload] = useState(0)

  // keep:effect A session can report loading even when its shared catalog has not started yet.
  useEffect(() => {
    if (!directory)
      return
    const status = directory.store.getSnapshot().status
    if (!reload && status !== 'idle' && status !== 'loading')
      return
    let active = true
    void directory.load().catch((reason: unknown) => {
      if (active && directory.store.getSnapshot().error === null)
        setFailure(String(reason))
    })
    return () => {
      active = false
    }
  }, [directory, reload])

  const teamSource = session?.projections.faceOf('agentTeam')
  const teamMode = useSyncExternalStore(teamSource?.subscribe ?? subscribeIdle, () => teamSource?.getSnapshot())
  const [teamPending, setTeamPending] = useState(false)
  const [teamError, setTeamError] = useState<string | null>(null)
  const [confirmingDisable, setConfirmingDisable] = useState(false)

  const [pending, setPending] = useState<ModelSelectionValue | null>(null)
  // keep:effect Drop pending writes when the retained session generation ends, without remounting the menu.
  useEffect(() => {
    if (!source)
      return
    const reset = (): void => {
      setPending(null)
      setFailure(null)
      setTeamPending(false)
      setTeamError(null)
      setConfirmingDisable(false)
    }
    source.signal.addEventListener('abort', reset)
    return () => {
      source.signal.removeEventListener('abort', reset)
      reset()
    }
  }, [source])
  const selectionSource = session?.projections.faceOf('modelSelection')
  const selection = useSyncExternalStore(selectionSource?.subscribe ?? subscribeIdle, () => selectionSource?.getSnapshot())
  const next = selection && typeof selection === 'object' && 'next' in selection ? selection.next : undefined
  const resolving = !state || state.status === 'loading' || state.status === 'idle'
  const loadingStage = state ? sessionLoadingStage(resolving, state.groups.length > 0, selection !== undefined, !!props.loading) : 'session'
  const rootSession = source && !source.runtime.sessions.subagentAddress(source.binding.sessionId)
  const startupDefault = useStartupDefault(!!rootSession && resolving && !state?.current && !props.value && selection != null && next == null)
  const saved = next && typeof next === 'object' && 'provider' in next && typeof next.provider === 'string' && 'model' in next && typeof next.model === 'string'
    ? { provider: next.provider, model: next.model }
    : undefined
  const current = state?.current ?? (resolving ? saved ?? props.value ?? startupDefault : undefined)
  const value = current && props.value?.provider === current.provider && props.value.model === current.model
    ? { ...current, group: props.value.group }
    : current

  async function select(selection: ModelSelectionValue): Promise<boolean> {
    if (!directory || !source || source.signal.aborted || source.runtime.sessions.binding(source.binding.sessionId) !== source.binding)
      return false
    const { group, ...target } = selection
    setFailure(null)
    setPending(selection)
    try {
      const groupOnly = group !== undefined && current?.provider === target.provider && current.model === target.model
      if (!groupOnly && !(await directory.select(target)).ok)
        return false
      if (source.signal.aborted)
        return false
      return (await props.onChange?.(selection)) !== false && !source.signal.aborted
    }
    catch (error) {
      if (!source.signal.aborted)
        setFailure(error instanceof Error ? error.message : String(error))
      return false
    }
    finally {
      if (!source.signal.aborted)
        setPending(null)
    }
  }

  const submitTeamMode = (enabled: boolean, closeConfirmation = false): void => {
    if (!setTeamMode || !source || source.signal.aborted)
      return
    setTeamError(null)
    setTeamPending(true)
    void setTeamMode(source.binding.sessionId, enabled).then((result) => {
      if (source.signal.aborted)
        return
      if (result.ok) {
        if (closeConfirmation)
          setConfirmingDisable(false)
        return
      }
      setTeamError(result.error.message)
    }, (error: unknown) => {
      if (!source.signal.aborted)
        setTeamError(error instanceof Error ? error.message : String(error))
    }).finally(() => {
      if (!source.signal.aborted)
        setTeamPending(false)
    })
  }

  const team: ModelSelectTeam | undefined = teamMode && typeof teamMode === 'object' && 'enabled' in teamMode && typeof teamMode.enabled === 'boolean' && rootSession
    ? {
        enabled: teamMode.enabled,
        disabled: !setTeamMode || props.disabled || teamPending,
        error: teamError,
        onToggle: (enabled) => {
          setTeamError(null)
          if (!enabled && selection && typeof selection === 'object' && 'lastUsed' in selection && selection.lastUsed != null) {
            setConfirmingDisable(true)
            return true
          }
          submitTeamMode(enabled)
        },
      }
    : undefined

  return (
    <>
      <ModelMenu
        {...props}
        default={false}
        catalog={props.catalog ?? state ?? EMPTY_CATALOG}
        awaitingSession={!source}
        value={value}
        pending={pending ?? state?.pending ?? props.pending}
        loading={loadingStage !== undefined}
        loadingStage={loadingStage ?? 'catalog'}
        error={failure ?? state?.error ?? props.error}
        onReload={() => {
          setFailure(null)
          if (loadingStage !== 'groups' || state?.status === 'error')
            setReload(n => n + 1)
          props.onReload?.()
        }}
        triggerVariant={props.triggerVariant ?? 'composer'}
        showTeam={props.showTeam ?? true}
        team={team}
        reasoningSlider={props.reasoningSlider ?? preferences.slider}
        onChange={select}
      />
      <Modal
        open={confirmingDisable}
        title={t('teamDisableTitle')}
        closeLabel={t('teamDisableClose')}
        onClose={() => { setConfirmingDisable(false) }}
        className="w-[min(440px,100%)] max-h-full"
        contentClassName="min-h-0 overflow-y-auto overscroll-contain"
        footer={(
          <>
            <Button variant="outline" disabled={teamPending} data-modal-autofocus onClick={() => { setConfirmingDisable(false) }}>{t('teamDisableCancel')}</Button>
            <Button variant="primary" disabled={!setTeamMode || teamPending} onClick={() => { submitTeamMode(false, true) }}>{t('teamDisableConfirm')}</Button>
          </>
        )}
      >
        <div className="min-w-0 [overflow-wrap:anywhere] text-[14px] leading-[22px] text-(--dsw-alias-label-secondary)">
          <p className="m-0">{t('teamDisableDescription')}</p>
          <p className="mt-3 mb-0">{t('teamDisableWarning')}</p>
        </div>
        {teamError !== null && (
          <p role="alert" className="[overflow-wrap:anywhere] text-(--dsw-alias-state-error-primary)">
            {t('teamSaveFailed', { message: teamError })}
          </p>
        )}
      </Modal>
    </>
  )
}
