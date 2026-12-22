import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-api-session-controller/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type {} from '@deepseek-ai/dsh-client-ui-model-selection/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { ReactNode } from 'react'
import { ModelSelect } from '@/client/components/model-select'
import { shouldTakeOverComposer, subscribeComposer, useComposerEnabled } from '@/client/config'
import { detectLocale, translate } from '@/client/locale'
import { subscribePreferences } from '@/client/preferences'
import { sessionRuntime, teamAction } from '@/client/session-runtime'
import { UnifiedModelSettingsSection } from '@/client/slots/settings-section'

export * from '@/component'

const PACKAGE_NAME = 'dsh-unified-model'

interface PluginConfigViewProps {
  readonly view: 'summary' | 'page'
}

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface SlotMap {
    'plugins.bundle.config': { kind: 'keyed', scope: 'root', owner: PluginConfigViewProps }
    'plugins.row.config': { kind: 'keyed', scope: 'root', owner: PluginConfigViewProps }
  }
}

function ComposerModelSeat({ sessionId, locked }: PropsRuntime<'conversation.input.model'>): ReactNode {
  return <ModelSelect session={sessionId} disabled={locked} />
}

function UnifiedModelPluginConfigView({ view }: PluginConfigViewProps): ReactNode {
  const composerEnabled = useComposerEnabled()
  if (view === 'summary')
    return translate(detectLocale('auto'), composerEnabled ? 'settingsDescription' : 'settingsSliderDescription')
  return <UnifiedModelSettingsSection composerEnabled={composerEnabled} />
}

export const inject = ['slots'] as const

export function apply(ctx: Context): void {
  ctx.slots.inject('plugins.bundle.config', () =>
    ctx.slots.register(
      {
        name: 'plugins.bundle.config',
        key: PACKAGE_NAME,
      },
      UnifiedModelPluginConfigView,
    ))

  for (const bundle of [PACKAGE_NAME, 'dsh-supermesh']) {
    ctx.slots.inject('plugins.row.config', () =>
      ctx.slots.register(
        {
          name: 'plugins.row.config',
          key: `${bundle}#${PACKAGE_NAME}`,
        },
        UnifiedModelPluginConfigView,
      ))
  }

  ctx.inject(['remote', 'remote.agentTeams'], (scope: Context) => {
    const agentTeams = scope.remote.agentTeams
    scope.effect(() => teamAction.bind(async (sessionId, enabled) => agentTeams.setEnabled(sessionId, enabled)))
  })

  ctx.inject(['slots', 'sessions', 'modelDirectories'], (scope: Context) => {
    scope.effect(() => sessionRuntime.bind({
      sessions: scope.sessions,
      models: scope.modelDirectories,
    }))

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
          { name: COMPOSER_SLOT, priority },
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
        if (!shouldTakeOverComposer()) {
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
    const unsubscribeComposer = subscribeComposer(sync)
    const unsubscribeSlots = scope.slots.subscribe(COMPOSER_SLOT, sync)
    scope.effect(() => () => {
      unsubscribePrefs()
      unsubscribeComposer()
      unsubscribeSlots()
      unmountSeat()
    })
  })
}
