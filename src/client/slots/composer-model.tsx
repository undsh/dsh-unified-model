import type { ModelSelection } from '@deepseek-ai/dsh-api-session-controller/types'
import type { SnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { RemoteResult } from '@deepseek-ai/dsh-typert-protocol'
import type { ReactNode } from 'react'
import type { ModelSelectTeam } from '@/client/components/model-select'
import type { ModelCatalogLike } from '@/client/host-model'
import type { UnifiedLocaleKey } from '@/client/locale'
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives'
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { ModelSelect } from '@/client/components/model-select'
import { detectLocale, translate } from '@/client/locale'
import { useUnifiedModelPreferences } from '@/client/preferences'

export interface SessionModelDirectoryState {
  readonly current: ModelSelection | null
  readonly groups: ModelCatalogLike['groups']
  readonly failures: ModelCatalogLike['failures']
  readonly status: 'idle' | 'loading' | 'ready' | 'selecting' | 'error'
  readonly pending: ModelSelection | null
  readonly error: string | null
}

export interface ComposerModelInjected {
  readonly available: boolean
  readonly directory: SnapshotStore<SessionModelDirectoryState>
  readonly load: () => void
  readonly select: (selection: ModelSelection) => Promise<RemoteResult<void> | undefined>
  /** Save the root Session's official Agent Teams selection; `null` means the host saved it. */
  readonly selectTeamMode: ((enabled: boolean) => Promise<string | null>) | null
}

export type ComposerModelProps = ComposerModelInjected & Pick<PropsRuntime<'conversation.input.model'>, 'locked' | 'useProjection'>

/** Projection published by `@deepseek-ai/dsh-agent-team`, which starts at 0.2.2-rc.2. */
interface AgentTeamProjection {
  readonly enabled: boolean
}

type AgentTeamProjectionReader = (key: 'agentTeam') => AgentTeamProjection | undefined

export function ComposerModelSeat({
  locked,
  useProjection,
  available,
  directory,
  load,
  select,
  selectTeamMode,
}: ComposerModelProps): ReactNode {
  const state = useSyncExternalStore(
    fn => directory.subscribe(fn),
    () => directory.getSnapshot(),
  )
  const preferences = useUnifiedModelPreferences()
  const locale = detectLocale('auto')
  const t = (key: UnifiedLocaleKey, params?: Record<string, string | number>): string =>
    translate(locale, key, params)

  // keep:effect Trigger initial session model catalog load when the composer seat mounts.
  useEffect(() => {
    if (available && state.status === 'idle')
      load()
  }, [available, state.status, load])

  // The Agent Teams projection key is absent on hosts that do not compose `@deepseek-ai/dsh-agent-team`.
  const teamMode = (useProjection as unknown as AgentTeamProjectionReader)('agentTeam')
  const modelSelection = useProjection('modelSelection')
  const [teamPending, setTeamPending] = useState(false)
  const [teamError, setTeamError] = useState<string | null>(null)
  const [confirmingDisable, setConfirmingDisable] = useState(false)

  const catalog = useMemo<ModelCatalogLike>(() => ({
    groups: state.groups,
    failures: state.failures,
  }), [state.groups, state.failures])

  if (!available)
    return null

  const submitTeamMode = (enabled: boolean, closeConfirmation = false): void => {
    if (selectTeamMode === null)
      return
    setTeamError(null)
    setTeamPending(true)
    void selectTeamMode(enabled).then((failure) => {
      if (failure === null) {
        if (closeConfirmation)
          setConfirmingDisable(false)
        return
      }
      setTeamError(failure)
    }, (error: unknown) => {
      setTeamError(error instanceof Error ? error.message : String(error))
    }).finally(() => { setTeamPending(false) })
  }

  const team: ModelSelectTeam | undefined = teamMode !== undefined && selectTeamMode !== null
    ? {
        enabled: teamMode.enabled,
        disabled: locked || teamPending,
        error: teamError,
        onToggle: (enabled) => {
          setTeamError(null)
          if (!enabled && modelSelection !== undefined && modelSelection.lastUsed !== null) {
            setConfirmingDisable(true)
            return true
          }
          submitTeamMode(enabled)
        },
      }
    : undefined

  return (
    <>
      <ModelSelect
        catalog={catalog}
        value={state.current}
        pending={state.pending}
        disabled={locked}
        loading={state.status === 'loading'}
        error={state.error}
        onReload={load}
        triggerVariant="composer"
        showRatio
        showTeam
        team={team}
        reasoningSlider={preferences.slider}
        onChange={async (selection) => {
          const result = await select(selection)
          return result?.ok === true
        }}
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
