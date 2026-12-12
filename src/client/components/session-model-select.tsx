import type { SessionBinding, SessionSummary } from '@deepseek-ai/dsh-api-session-controller/client'
import type { ModelDirectory } from '@deepseek-ai/dsh-client-ui-model-selection/client'
import type { ReactNode } from 'react'
import type { ModelMenuProps, ModelSelectTeam } from '@/client/components/model-menu'
import type { ModelSelectionValue } from '@/client/host-model'
import type { UnifiedLocaleKey } from '@/client/locale'
import type { SessionRuntime } from '@/client/session-runtime'
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { ModelMenu } from '@/client/components/model-menu'
import { detectLocale, translate } from '@/client/locale'
import { useUnifiedModelPreferences } from '@/client/preferences'

declare module '@deepseek-ai/dsh-api-session-controller/client' {
  interface SessionReferenceSourceMap {
    'dsh-unified-model': unknown
  }
}

interface SessionSource {
  runtime: SessionRuntime
  binding: SessionBinding
  directory: ModelDirectory
}

export function SessionModelSelect({ runtime, session, ...props }: ModelMenuProps & { runtime: SessionRuntime, session: string }): ReactNode {
  const { sessions, models } = runtime
  const sessionId = useSyncExternalStore(sessions.list.subscribe, () => {
    const rows: Readonly<Record<string, SessionSummary>> = sessions.list.getSnapshot().byId
    return rows[session]?.id
  })
  const [source, setSource] = useState<SessionSource>()
  const [error, setError] = useState<string>()
  const [attempt, setAttempt] = useState(0)
  const address = sessionId && sessions.subagentAddress(sessionId)
  const available = !address || address.mode === 'continuable'

  // keep:effect Retain this exact session generation until the picker unmounts or changes target.
  useEffect(() => {
    if (!sessionId || !available)
      return
    const controller = new AbortController()
    const { signal } = controller
    setError(undefined)
    const reference = sessions.retain(sessionId, { source: 'dsh-unified-model', signal })
    void reference.ready.then((binding) => {
      if (!signal.aborted)
        setSource({ runtime, binding, directory: models.directoryFor(sessionId) })
    }).catch((reason: unknown) => {
      if (!signal.aborted)
        setError(reason instanceof Error ? reason.message : String(reason))
    })
    return () => {
      controller.abort()
      reference.release()
      setSource(undefined)
    }
  }, [runtime, sessions, models, sessionId, available, attempt])

  if (!sessionId || !available)
    return null
  if (error !== undefined) {
    return (
      <Button variant="ghost" title={error} onClick={() => setAttempt(n => n + 1)}>
        {translate(detectLocale(props.locale ?? 'auto'), 'retry')}
      </Button>
    )
  }
  if (!source || source.runtime !== runtime || source.binding.sessionId !== sessionId)
    return null
  return <SessionModelSeat {...source} {...props} />
}

function SessionModelSeat({
  runtime,
  binding,
  directory,
  ...props
}: SessionSource & ModelMenuProps): ReactNode {
  const { sessionId, session } = binding
  const state = useSyncExternalStore(directory.store.subscribe, directory.store.getSnapshot)
  const preferences = useUnifiedModelPreferences()
  const locale = detectLocale(props.locale ?? 'auto')
  const t = (key: UnifiedLocaleKey, params?: Record<string, string | number>): string =>
    translate(locale, key, params)

  const [failure, setFailure] = useState<string | null>(null)
  const load = (): void => {
    setFailure(null)
    void directory.load().catch((reason: unknown) => setFailure(String(reason)))
  }

  // keep:effect Start the shared directory's first catalog request on mount.
  useEffect(() => {
    if (state.status === 'idle')
      load()
  }, [state.status, directory])

  const teamSource = session.projections.faceOf('agentTeam')
  const teamMode = useSyncExternalStore(teamSource.subscribe, teamSource.getSnapshot)
  const [teamPending, setTeamPending] = useState(false)
  const [teamError, setTeamError] = useState<string | null>(null)
  const [confirmingDisable, setConfirmingDisable] = useState(false)

  const [pending, setPending] = useState<ModelSelectionValue | null>(null)
  const current = state.current
  const value = current && props.value?.provider === current.provider && props.value.model === current.model
    ? { ...current, group: props.value.group }
    : current

  async function select(selection: ModelSelectionValue): Promise<boolean> {
    const { group, ...target } = selection
    setFailure(null)
    setPending(selection)
    try {
      const groupOnly = group !== undefined && current?.provider === target.provider && current.model === target.model
      if (!groupOnly && !(await directory.select(target)).ok)
        return false
      return (await props.onChange?.(selection)) !== false
    }
    catch (error) {
      setFailure(error instanceof Error ? error.message : String(error))
      return false
    }
    finally {
      setPending(null)
    }
  }

  const submitTeamMode = (enabled: boolean, closeConfirmation = false): void => {
    setTeamError(null)
    setTeamPending(true)
    void runtime.setTeamMode(sessionId, enabled).then((result) => {
      if (result.ok) {
        if (closeConfirmation)
          setConfirmingDisable(false)
        return
      }
      setTeamError(result.error.message)
    }, (error: unknown) => {
      setTeamError(error instanceof Error ? error.message : String(error))
    }).finally(() => { setTeamPending(false) })
  }

  const team: ModelSelectTeam | undefined = teamMode && typeof teamMode === 'object' && 'enabled' in teamMode && typeof teamMode.enabled === 'boolean' && !runtime.sessions.subagentAddress(sessionId)
    ? {
        enabled: teamMode.enabled,
        disabled: props.disabled || teamPending,
        error: teamError,
        onToggle: (enabled) => {
          setTeamError(null)
          const selection = session.projections.faceOf('modelSelection').getSnapshot()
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
        catalog={props.catalog ?? state}
        value={value}
        pending={pending ?? state.pending ?? props.pending}
        loading={props.loading || state.status === 'loading'}
        error={failure ?? state.error ?? props.error}
        onReload={() => {
          load()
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
            <Button variant="primary" disabled={teamPending} onClick={() => { submitTeamMode(false, true) }}>{t('teamDisableConfirm')}</Button>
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
