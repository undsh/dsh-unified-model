import type { Context } from '@deepseek-ai/cordis'
import type { ISessions } from '@deepseek-ai/dsh-api-session-controller/client'
import type { ModelSelection } from '@deepseek-ai/dsh-api-session-controller/types'
import type { SnapshotStore } from '@deepseek-ai/dsh-client-store'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import type {} from '@deepseek-ai/dsh-client-ui-slots'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { RemoteResult } from '@deepseek-ai/dsh-typert-protocol'
import type { ReactNode } from 'react'
import type { ComposerModelInjected, SessionModelDirectoryState } from '@/client/slots/composer-model'
import { detectLocale, translate } from '@/client/locale'
import { getPreferences, subscribePreferences } from '@/client/preferences'
import { ComposerModelSeat } from '@/client/slots/composer-model'
import { UnifiedModelSettingsSection } from '@/client/slots/settings-section'

export * from '@/component'

const PACKAGE_NAME = 'dsh-unified-model'
const SELF_ROW_CONFIG_KEY = `${PACKAGE_NAME}#${PACKAGE_NAME}`

interface PluginConfigViewProps {
  readonly view: 'summary' | 'page'
}

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface SlotMap {
    'plugins.bundle.config': { kind: 'keyed', scope: 'root', owner: PluginConfigViewProps }
    'plugins.row.config': { kind: 'keyed', scope: 'root', owner: PluginConfigViewProps }
  }
}

interface AgentTeamsRemoteLike {
  readonly agentTeams?: {
    setEnabled: (sessionId: SessionId, enabled: boolean) => Promise<RemoteResult<void>>
  }
}

interface ModelDirectoriesLike {
  directoryFor: (sessionId: SessionId) => {
    readonly store: SnapshotStore<SessionModelDirectoryState>
    load: () => Promise<unknown>
    select: (selection: ModelSelection) => Promise<RemoteResult<void>>
  }
}

function UnifiedModelPluginConfigView({ view }: PluginConfigViewProps): ReactNode {
  if (view === 'summary')
    return translate(detectLocale('auto'), 'settingsDescription')
  return <UnifiedModelSettingsSection embedded />
}

export const inject = ['slots'] as const

export function apply(ctx: Context): void {
  ctx.slots.inject('settings.section', () =>
    ctx.slots.register(
      {
        name: 'settings.section',
        id: 'unified-model',
        order: 55,
        label: () => translate(detectLocale('auto'), 'settingsSectionLabel'),
      },
      UnifiedModelSettingsSection,
    ))

  ctx.slots.inject('plugins.bundle.config', () =>
    ctx.slots.register(
      {
        name: 'plugins.bundle.config',
        key: PACKAGE_NAME,
      },
      UnifiedModelPluginConfigView,
    ))

  ctx.slots.inject('plugins.row.config', () =>
    ctx.slots.register(
      {
        name: 'plugins.row.config',
        key: SELF_ROW_CONFIG_KEY,
      },
      UnifiedModelPluginConfigView,
    ))

  ctx.inject(['slots', 'sessions', 'modelDirectories', 'remote'], (scope: Context) => {
    const models = scope.get('modelDirectories') as ModelDirectoriesLike | undefined
    const sessions = scope.get('sessions') as ISessions | undefined
    if (!models || !sessions)
      return
    let selectTeamModeFor: ((sessionId: SessionId, enabled: boolean) => Promise<string | null>) | null = null
    scope.inject(['remote', 'remote.agentTeams'], (remoteScope: Context) => {
      const agentTeams = remoteScope.get('remote.agentTeams') as AgentTeamsRemoteLike['agentTeams']
      if (agentTeams === undefined)
        return
      selectTeamModeFor = (sessionId, enabled) => agentTeams.setEnabled(sessionId, enabled).then(response => response.ok ? null : response.error.message)
    })

    const COMPOSER_SLOT = 'conversation.input.model'
    const BASE_PRIORITY = -1000
    const MAX_RESEATS = 5

    let release: (() => void) | null = null
    let activePriority: number | null = null
    let reseatCount = 0
    let syncing = false

    const readOtherLowestPriority = (): number => {
      let lowest = 0
      for (const entry of scope.slots.entries(COMPOSER_SLOT)) {
        const priority = entry.options.priority ?? 0
        if (activePriority !== null && priority === activePriority)
          continue
        if (priority < lowest)
          lowest = priority
      }
      return lowest
    }

    const mountSeat = (): void => {
      const otherLowest = readOtherLowestPriority()
      const priority = Math.min(BASE_PRIORITY, otherLowest - 10)
      activePriority = priority
      release = scope.slots.inject(COMPOSER_SLOT, () =>
        scope.slots.register(
          {
            name: COMPOSER_SLOT,
            priority,
            inject: (sessionId): ComposerModelInjected => {
              const directory = models.directoryFor(sessionId)
              const available = sessions.subagentAddress(sessionId) === undefined
              return {
                available,
                directory: directory.store,
                load: () => {
                  if (available)
                    void directory.load().catch(() => {})
                },
                select: (selection: ModelSelection) => available
                  ? directory.select(selection)
                  : Promise.resolve(undefined),
                selectTeamMode: enabled => selectTeamModeFor === null
                  ? Promise.resolve('agent_team_unavailable')
                  : selectTeamModeFor(sessionId, enabled),
              }
            },
          },
          ComposerModelSeat,
        ))
    }

    const unmountSeat = (): void => {
      if (release !== null) {
        release()
        release = null
      }
      activePriority = null
    }

    const sync = (): void => {
      if (syncing)
        return
      syncing = true
      try {
        const enabled = getPreferences().takeoverComposer
        if (!enabled) {
          reseatCount = 0
          unmountSeat()
          return
        }
        if (release === null) {
          mountSeat()
          return
        }
        const otherLowest = readOtherLowestPriority()
        if (activePriority !== null && otherLowest < activePriority && reseatCount < MAX_RESEATS) {
          reseatCount += 1
          unmountSeat()
          mountSeat()
        }
      }
      finally {
        syncing = false
      }
    }

    sync()
    const unsubscribePrefs = subscribePreferences(sync)
    const unsubscribeSlots = scope.slots.subscribe(COMPOSER_SLOT, sync)
    scope.effect(() => () => {
      unsubscribePrefs()
      unsubscribeSlots()
      unmountSeat()
    })
  })
}
