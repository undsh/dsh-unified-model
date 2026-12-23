import type { CSSProperties, FocusEvent, KeyboardEvent, ReactNode } from 'react'
import type { ModelCatalogLike, ModelSelectionValue } from '@/client/host-model'
import type { UnifiedLocale, UnifiedLocaleKey } from '@/client/locale'
import type { CatalogProviderLike, ModelLabelRecognizer, ModelVariantTag, MultiplierRecognizer } from '@/utils/model-label'
import type { ModelMetadataTable } from '@/utils/model-metadata'
import type { ReasoningSliderConfig } from '@/utils/slider-config'
import {
  Button,
  IconCheckOutlineRegular,
  IconChevronDownOutlineRegular,
  IconChevronRightOutlineRegular,
  IconCloseFillRegular,
  IconInfoOutlineRegular,
  Input,
  isMobileDevice,
  MenuGroup,
  MenuSurface,
  observeStickyMenuGroups,
  StateDot,
  Switch,
  Tooltip,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ExtraMenuContext } from '@/client/components/extra-menu'
import { ReasoningSlider } from '@/client/components/reasoning-slider'
import { TriggerModelContent, VariantRowContent } from '@/client/components/variant-badges'
import { EMPTY_CATALOG, useHostModelMetadata, useHostModelState } from '@/client/host-model'
import { detectLocale, translate } from '@/client/locale'
import { useUnifiedModelPreferences } from '@/client/preferences'
import { resolveEffortLabel } from '@/utils/effort-label'
import { providerRowLabel, resolveBadgeText } from '@/utils/model-label'
import { compareModelGroups, resolveModelDisplay } from '@/utils/model-metadata'
import { rankByName } from '@/utils/rank-by-name'
import { mergeSelectorModels, resolveCatalogDisplay } from '@/utils/selector-models'
import { resolveModelSliderConfig } from '@/utils/slider-config'

type Pane = 'root' | 'model' | 'provider' | 'effort' | { extra: readonly string[] }
type ProviderOrigin = 'root' | 'model'
type LoadingStage = 'catalog' | 'groups' | 'session'

function LoadingNotice({ stage, locale, retry }: { stage: LoadingStage, locale: UnifiedLocale, retry: (() => void) | undefined }): ReactNode {
  const [slow, setSlow] = useState(false)
  // keep:effect Stop the wait indicator timer when the request settles or the menu closes.
  useEffect(() => {
    if (slow)
      return
    const timer = setTimeout(setSlow, 8000, true)
    return () => clearTimeout(timer)
  }, [slow])

  const message = stage === 'groups'
    ? (slow ? 'groupsSlow' : 'groupsLoading')
    : stage === 'session'
      ? (slow ? 'sessionSlow' : 'sessionLoading')
      : (slow ? 'catalogSlow' : 'statusLoading')
  return (
    <div role="status" className="flex items-center justify-between gap-2 p-2 text-xs leading-[18px] text-(--dsw-alias-label-tertiary)">
      <span>{translate(locale, message)}</span>
      {slow && stage === 'groups' && retry && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setSlow(false)
            retry()
          }}
        >
          {translate(locale, 'retry')}
        </Button>
      )}
    </div>
  )
}

type FocusIntent
  = | { kind: 'drill' }
    | { kind: 'root-cell', target: 'model' | 'group' | 'effort' }
    | { kind: 'extra', key: string }
    | { kind: 'model-row', index: number }

interface EffortChoice {
  readonly key: string
  readonly effort: string | undefined
  readonly label: string
}

/** Official DSH Agent Teams switch state and callbacks rendered under the Group row. */
export interface ModelSelectTeam {
  /** Current saved Team selection. */
  readonly enabled: boolean
  /** Whether the switch refuses input, such as while a write is in flight. */
  readonly disabled?: boolean
  /** Latest save failure, rendered under the switch. */
  readonly error?: string | null
  /** Request one selection change; return `true` to close the menu after handling it outside. */
  readonly onToggle: (enabled: boolean) => boolean | void
}

/** Visual border style for the `<ModelSelect />` trigger (`'ghost'` borderless by default, or `'outline'` bordered). */
export type ModelSelectVariant = 'ghost' | 'outline'

/** Props for the unified model-first selector component `<ModelSelect />`. */
export interface ModelMenuProps {
  /** Bind directly to the DSH host default model and catalog. Defaults to `false`. */
  readonly default?: boolean
  /** Custom model catalog. Automatically loads from the DSH host when omitted. */
  readonly catalog?: ModelCatalogLike
  /** Controlled current selection value (`null` when unset). */
  readonly value?: ModelSelectionValue | null
  /** Selection currently being saved, shown with an inline ongoing indicator. */
  readonly pending?: ModelSelectionValue | null
  /** Disable opening the menu and submitting changes. Defaults to `false`. */
  readonly disabled?: boolean
  /** Show a loading state while fetching models. Defaults to `false`. */
  readonly loading?: boolean
  /** Error message displayed inside the menu with a retry button. */
  readonly error?: string | null
  /** Callback triggered when the user clicks retry on an error banner. */
  readonly onReload?: () => void
  /** Callback invoked when a model, variant, or reasoning effort is committed. */
  readonly onChange?: (selection: ModelSelectionValue) => Promise<boolean> | boolean | void
  /** Show the "Group" entry row in the root menu for direct variant/provider switching. Defaults to `true`. */
  readonly showGroup?: boolean
  readonly extra?: readonly ReactNode[]
  /** Render the official DSH Agent Teams switch under the Group row when `team` state is supplied. Defaults to `false`. */
  readonly showTeam?: boolean
  /** Official Agent Teams state and toggle callback; the switch renders only when supplied. */
  readonly team?: ModelSelectTeam
  /** Render parsed bracket tags on the left of the trigger button. Defaults to `false`. */
  readonly showLabels?: boolean
  readonly renderTag?: (tag: ModelVariantTag, providerId: string) => ReactNode
  /** Render parsed billing multiplier as a toned capsule. Defaults to `true`. */
  readonly showRatio?: boolean
  /** Optional display-name and family-group metadata table. Defaults to host `@earendil-works/pi-ai` metadata. */
  readonly metadata?: ModelMetadataTable
  /** 默认模型模式下启用滑条和流光场，可传 false 关闭。 */
  readonly reasoningSlider?: boolean | ReasoningSliderConfig
  /** Custom ordered recognizer chain for parsing variant labels from model names and provider descriptions. */
  readonly labelRecognizers?: readonly ModelLabelRecognizer[]
  /** Custom ordered recognizer chain for parsing billing multipliers. */
  readonly multiplierRecognizers?: readonly MultiplierRecognizer[]
  /** Visual trigger border style (`'ghost'` borderless by default, or `'outline'` with border). Defaults to `'ghost'`. */
  readonly variant?: ModelSelectVariant
  /** Trigger button layout variant (`'button'` or `'composer'`). Defaults to `'button'`. */
  readonly triggerVariant?: 'button' | 'composer'
  /** UI locale (`'zh'`, `'en'`, or `'auto'`). Defaults to `'auto'`. */
  readonly locale?: UnifiedLocale | 'auto'
  /** Extra CSS class name for the root wrapper. */
  readonly className?: string
}

function orderModelProviders<P extends CatalogProviderLike>(groups: readonly P[]): P[] {
  return [...groups].sort((left, right) =>
    (left.id === 'deepseek-account' ? 0 : left.id === 'deepseek-official' ? 1 : 2)
    - (right.id === 'deepseek-account' ? 0 : right.id === 'deepseek-official' ? 1 : 2))
}

/** Unified model-first selector with 3-level navigation, variant tags, billing multipliers, and optional reasoning slider. */
export function ModelMenu({
  default: useDefaultModel = false,
  catalog: catalogProp,
  value: valueProp,
  pending: pendingProp = null,
  disabled = false,
  loading: loadingProp = false,
  loadingStage = 'catalog',
  awaitingSession = false,
  error: errorProp = null,
  onReload: onReloadProp,
  onChange: onChangeProp,
  showGroup = true,
  extra = [],
  showTeam = false,
  team,
  showLabels = false,
  renderTag,
  showRatio = true,
  metadata: metadataProp,
  reasoningSlider,
  labelRecognizers,
  multiplierRecognizers,
  variant = 'ghost',
  triggerVariant = 'button',
  locale: localeProp = 'auto',
  className,
}: ModelMenuProps & { loadingStage?: LoadingStage, awaitingSession?: boolean }): ReactNode {
  const resolvedLocale = detectLocale(localeProp)
  const isZh = resolvedLocale === 'zh'
  const t = (key: UnifiedLocaleKey, params?: Record<string, string | number>): string =>
    translate(resolvedLocale, key, params)

  const preferences = useUnifiedModelPreferences()
  const sliderConfig = useMemo(
    () => resolveModelSliderConfig(useDefaultModel, reasoningSlider, preferences.slider),
    [useDefaultModel, reasoningSlider, preferences.slider],
  )

  const needsHostCatalog = catalogProp === undefined
  const host = useHostModelState(needsHostCatalog, useDefaultModel)
  const hostMetadata = useHostModelMetadata(metadataProp === undefined)
  const metadata = metadataProp ?? hostMetadata

  const catalog = catalogProp ?? host.catalog ?? EMPTY_CATALOG
  const current: ModelSelectionValue | null = useDefaultModel
    ? (valueProp !== undefined ? valueProp : host.defaultSelection)
    : (valueProp ?? null)
  const pending = pendingProp ?? (useDefaultModel ? host.saving : null)
  const loading = loadingProp || (needsHostCatalog && host.loading)
  const error = errorProp ?? (needsHostCatalog || useDefaultModel ? host.error : null)
  const onReload = onReloadProp ?? host.reload

  const [open, setOpen] = useState(false)
  const [requestedPane, setPane] = useState<Pane | 'initial'>('root')
  const [extraTarget, setExtraTarget] = useState<HTMLDivElement | null>(null)
  const submenu = typeof requestedPane === 'object' ? requestedPane.extra : undefined
  const removeMenu = useCallback((id: string) => {
    setPane((current) => {
      if (typeof current !== 'object')
        return current
      const index = current.extra.indexOf(id)
      if (index < 0)
        return current
      return index === 0 ? 'root' : { extra: current.extra.slice(0, index) }
    })
  }, [])
  const [providerOrigin, setProviderOrigin] = useState<ProviderOrigin>('model')
  const [providerFilter, setProviderFilter] = useState<string>()
  const [query, setQuery] = useState('')
  const [selectedModelKey, setSelectedModelKey] = useState<string | null>(null)
  const [highlightedIndex, setHighlightedIndex] = useState<number | null>(null)
  const [selectionFocus, setSelectionFocus] = useState(false)

  const rootRef = useRef<HTMLDivElement | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const searchRef = useRef<HTMLInputElement | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const modelGroupsRef = useRef<HTMLDivElement | null>(null)
  const providerGroupsRef = useRef<HTMLDivElement | null>(null)
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([])
  const id = useId()
  const anchorName = `--dsh-um-${id.replaceAll(':', '')}`

  const accountProviderName = t('providerAccount')

  const scopedProvider = open && (requestedPane === 'model' || requestedPane === 'provider') ? providerFilter : undefined
  const groups = useMemo(() => orderModelProviders(catalog.groups).map(group => ({
    ...group,
    displayName: group.id === 'deepseek-account' ? accountProviderName : group.name,
  })), [catalog.groups, accountProviderName])

  const mergedModels = useMemo(() => mergeSelectorModels(groups, metadata, {
    providerId: scopedProvider,
    resolveBadgeText: text => resolveBadgeText(text, isZh),
    ...(labelRecognizers === undefined ? {} : { labelRecognizers }),
    ...(multiplierRecognizers === undefined ? {} : { multiplierRecognizers }),
  }), [groups, isZh, metadata, labelRecognizers, multiplierRecognizers, scopedProvider])

  const currentMatch = useMemo(() => {
    if (current === null)
      return undefined
    for (const modelGroup of mergedModels) {
      const variant = modelGroup.variants.find(
        item => item.provider.id === current.provider && item.model.id === current.model
          && (current.group === undefined || item.model.billingGroup?.group === current.group),
      )
      if (variant !== undefined)
        return { modelGroup, variant }
    }
    return undefined
  }, [current, mergedModels])

  const currentModelKey = currentMatch?.modelGroup.key
  const currentVariant = currentMatch?.variant

  const pane = requestedPane === 'initial' ? (currentVariant ? 'root' : 'model') : requestedPane

  const decoratedModels = useMemo(() => {
    const displayNameCounts = new Map<string, number>()
    for (const item of mergedModels) {
      const key = item.displayName.trim().toLowerCase()
      displayNameCounts.set(key, (displayNameCounts.get(key) ?? 0) + 1)
    }

    return mergedModels.map((modelGroup) => {
      const { displayName, group, searchKeys } = modelGroup
      const normalizedDisplay = displayName.trim().toLowerCase()
      const duplicate = (displayNameCounts.get(normalizedDisplay) ?? 0) > 1
      const disambiguator = duplicate && modelGroup.name.trim().toLowerCase() !== normalizedDisplay
        ? modelGroup.name
        : undefined
      return { modelGroup, displayName, group, disambiguator, searchKeys }
    })
  }, [mergedModels])

  const showSearch = mergedModels.length > 4 || loading || query !== ''
  const filteredDecorated = useMemo(
    () => rankByName(decoratedModels, showSearch ? query : ''),
    [decoratedModels, query, showSearch],
  )

  const groupedModels = useMemo(() => {
    const buckets = new Map<string, (typeof filteredDecorated)[number][]>()
    for (const item of filteredDecorated) {
      const bucket = buckets.get(item.group)
      if (bucket === undefined)
        buckets.set(item.group, [item])
      else
        bucket.push(item)
    }
    return Array.from(buckets.entries())
      .sort(([left], [right]) => compareModelGroups(left, right))
      .map(([family, items]) => ({ family, items }))
  }, [filteredDecorated])

  const flatVisibleModels = useMemo(
    () => groupedModels.flatMap(section => section.items),
    [groupedModels],
  )

  const activeModelGroup = useMemo(() => {
    const key = selectedModelKey ?? currentModelKey ?? null
    if (key === null)
      return undefined
    return mergedModels.find(group => group.key === key)
  }, [mergedModels, selectedModelKey, currentModelKey])

  const currentVisibleIndex = currentModelKey === undefined
    ? -1
    : flatVisibleModels.findIndex(item => item.modelGroup.key === currentModelKey)
  const activeModelIndex = Math.min(highlightedIndex ?? Math.max(0, currentVisibleIndex), flatVisibleModels.length - 1)

  const reasoning = currentVariant?.model.reasoning
  const effectiveEffort = current?.reasoningEffort ?? reasoning?.defaultEffort
  const effortLabel = currentVariant === undefined || reasoning === undefined
    ? undefined
    : effectiveEffort === undefined
      ? t('effortDefault')
      : resolveEffortLabel(
          reasoning.efforts.find(level => level.id === effectiveEffort) ?? { id: effectiveEffort, name: effectiveEffort },
          resolvedLocale,
        )

  const effortChoices = useMemo<readonly EffortChoice[]>(() => reasoning === undefined
    ? []
    : [
        ...(reasoning.defaultEffort === undefined
          ? [{ key: 'provider-default', effort: undefined, label: t('effortDefault') }]
          : []),
        ...reasoning.efforts.map(effort => ({
          key: `effort:${effort.id}`,
          effort: effort.id,
          label: resolveEffortLabel(effort, resolvedLocale),
        })),
      ], [reasoning, resolvedLocale])

  const busy = pending !== null
  const cannotSave = busy || disabled || awaitingSession
  const paneFocus = useRef<FocusIntent | null>(null)
  const previousShowSearch = useRef(showSearch)
  const activeMenu = () => typeof pane === 'object' ? extraTarget?.querySelector<HTMLElement>('[role="group"]:not([hidden])') : menuRef.current

  // keep:effect Dismiss the portaled model menu on outside pointer press.
  useEffect(() => {
    if (!open)
      return
    const closeOutside = (event: MouseEvent): void => {
      if (rootRef.current?.contains(event.target as Node) === true)
        return
      if (menuRef.current?.contains(event.target as Node) === true)
        return
      setOpen(false)
    }
    document.addEventListener('mousedown', closeOutside)
    return () => {
      document.removeEventListener('mousedown', closeOutside)
    }
  }, [open])

  // keep:effect Reset search filter state when catalog drops below the search threshold.
  useLayoutEffect(() => {
    if (!showSearch) {
      setQuery('')
      setHighlightedIndex(null)
    }
  }, [showSearch])

  // keep:effect Move keyboard focus into drilled panes or back to previous rows.
  useEffect(() => {
    const changedSearchMode = previousShowSearch.current !== showSearch
    previousShowSearch.current = showSearch
    const intent = paneFocus.current ?? (changedSearchMode && pane === 'model' ? { kind: 'drill' } : null)
    paneFocus.current = null
    if (!open || intent === null)
      return
    if (intent.kind === 'model-row') {
      const target = intent.index >= 0 ? itemRefs.current[intent.index] : undefined
      if (target !== null && target !== undefined && !target.disabled) {
        target.focus()
        return
      }
      if (showSearch && !isMobileDevice()) {
        searchRef.current?.focus()
        return
      }
      const fallback = itemRefs.current.find(item => item !== null && !item.disabled)
      ;(fallback ?? triggerRef.current)?.focus()
      return
    }
    if (intent.kind === 'drill') {
      if (pane === 'model' && showSearch && !isMobileDevice()) {
        searchRef.current?.focus()
        return
      }
      const checked = activeMenu()?.querySelector<HTMLElement>(
        '[role="menuitemradio"][aria-checked="true"]:not([disabled]), [role="menuitem"][data-current]:not([disabled])',
      )
      const target = checked ?? activeMenu()?.querySelector<HTMLButtonElement>('button[role^="menuitem"]:not([disabled])')
      ;(target ?? triggerRef.current)?.focus()
      return
    }
    if (intent.kind === 'extra') {
      const rows = activeMenu()?.querySelectorAll<HTMLButtonElement>('button[data-extra-menu]:not([disabled])')
      const row = Array.from(rows ?? []).find(item => item.dataset.extraMenu === intent.key)
      ;(row ?? triggerRef.current)?.focus()
      return
    }
    const targetButton = menuRef.current?.querySelector<HTMLButtonElement>(
      `button[data-root-cell="${intent.target}"]:not([disabled])`,
    )
    ;(targetButton ?? itemRefs.current[0] ?? triggerRef.current)?.focus()
  }, [open, pane, showSearch])

  // keep:effect Observe sticky MenuGroup headings inside the scrollable model list.
  useEffect(() => {
    const viewport = modelGroupsRef.current
    if (viewport === null)
      return
    return observeStickyMenuGroups(viewport)
  }, [open, pane, groupedModels])

  // keep:effect Observe sticky MenuGroup headings inside the scrollable provider list.
  useEffect(() => {
    const viewport = providerGroupsRef.current
    if (viewport === null)
      return
    return observeStickyMenuGroups(viewport)
  }, [open, pane, activeModelGroup])

  // keep:effect Scroll highlighted model option into view during keyboard traversal.
  useLayoutEffect(() => {
    if (open && pane === 'model' && activeModelIndex >= 0)
      itemRefs.current[activeModelIndex]?.scrollIntoView({ block: 'nearest' })
  }, [open, pane, activeModelIndex, flatVisibleModels])

  const show = (): void => {
    setSelectionFocus(false)
    triggerRef.current?.focus()
    setProviderFilter(undefined)
    setQuery('')
    setSelectedModelKey(null)
    setHighlightedIndex(null)
    if (currentVariant === undefined)
      paneFocus.current = { kind: 'drill' }
    setPane(loading && mergedModels.length === 0 ? 'initial' : currentVariant === undefined ? 'model' : 'root')
    setOpen(true)
  }

  const changeQuery = (next: string): void => {
    if (requestedPane === 'initial')
      setPane('model')
    setQuery(next)
    setHighlightedIndex(0)
  }

  const close = (restoreFocus = false): void => {
    setOpen(false)
    setPane('root')
    setSelectedModelKey(null)
    if (restoreFocus)
      queueMicrotask(() => { triggerRef.current?.focus() })
  }

  const closeAfterSelection = (): void => {
    setSelectionFocus(true)
    close(true)
  }

  const drill = (next: 'model' | 'effort' | { extra: readonly string[] }, providerId?: string): void => {
    if (typeof next === 'object')
      triggerRef.current?.focus()
    setProviderFilter(providerId)
    setQuery('')
    setSelectedModelKey(null)
    setHighlightedIndex(null)
    paneFocus.current = { kind: 'drill' }
    setPane(next)
  }

  const openProviders = (modelKey: string, origin: ProviderOrigin): void => {
    setProviderOrigin(origin)
    setSelectedModelKey(modelKey)
    paneFocus.current = { kind: 'drill' }
    setPane('provider')
  }

  const backToModel = (): void => {
    const index = selectedModelKey === null
      ? -1
      : flatVisibleModels.findIndex(item => item.modelGroup.key === selectedModelKey)
    if (index >= 0)
      setHighlightedIndex(index)
    paneFocus.current = { kind: 'model-row', index }
    setPane('model')
  }

  const backToRoot = (target: 'model' | 'group' | 'effort'): void => {
    paneFocus.current = { kind: 'root-cell', target }
    setPane('root')
  }

  const dispatchSelect = async (selection: ModelSelectionValue): Promise<boolean> => {
    if (useDefaultModel) {
      const saved = await host.saveDefault(selection)
      if (!saved)
        return false
      if (onChangeProp !== undefined) {
        const result = await onChangeProp(selection)
        return result !== false
      }
      return true
    }
    if (onChangeProp === undefined)
      return true
    const result = await onChangeProp(selection)
    return result !== false
  }

  const submit = (selection: ModelSelectionValue, shouldClose = true): void => {
    if (cannotSave)
      return
    if (shouldClose) {
      setSelectionFocus(true)
      triggerRef.current?.focus()
    }
    void dispatchSelect(selection).then((ok) => {
      if (ok && shouldClose && rootRef.current !== null)
        closeAfterSelection()
    })
  }

  const choose = (selection: ModelSelectionValue): void => {
    if (current !== null && current.provider === selection.provider && current.model === selection.model && current.group === selection.group) {
      closeAfterSelection()
      return
    }
    submit(selection, true)
  }

  const chooseEffort = (effort: string | undefined, shouldClose = true): void => {
    if (current === null)
      return
    if (effectiveEffort === effort) {
      if (shouldClose)
        closeAfterSelection()
      return
    }
    submit({
      provider: current.provider,
      model: current.model,
      ...(effort === undefined ? {} : { reasoningEffort: effort }),
    }, shouldClose)
  }

  const moveFocus = (offset: number): void => {
    const items = Array.from(activeMenu()?.querySelectorAll<HTMLButtonElement>(
      'button[role="menuitem"]:not([disabled]), button[role="menuitemradio"]:not([disabled])',
    ) ?? [])
    if (items.length === 0)
      return
    const active = items.findIndex(item => item === document.activeElement)
    const next = active === -1
      ? (offset > 0 ? 0 : items.length - 1)
      : (active + offset + items.length) % items.length
    items[next]?.focus()
  }

  const handleBackNavigation = (): void => {
    if (typeof pane === 'object') {
      triggerRef.current?.focus()
      paneFocus.current = { kind: 'extra', key: pane.extra.at(-1)! }
      setPane(pane.extra.length === 1 ? 'root' : { extra: pane.extra.slice(0, -1) })
      return
    }
    if (pane === 'provider') {
      if (providerOrigin === 'root' && currentVariant !== undefined) {
        backToRoot('group')
        return
      }
      backToModel()
      return
    }
    if (pane !== 'root' && currentVariant !== undefined) {
      backToRoot(scopedProvider !== undefined ? 'group' : pane)
      return
    }
    close(true)
  }

  const onRootKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.nativeEvent.isComposing)
      return
    if (open && (event.key === 'Escape' || (event.key === 'ArrowLeft' && submenu))) {
      event.preventDefault()
      handleBackNavigation()
      return
    }
    if (!open)
      return
    if (pane === 'model' && showSearch && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault()
      if (!busy && flatVisibleModels.length > 0) {
        const direction = event.key === 'ArrowDown' ? 1 : -1
        setHighlightedIndex((activeModelIndex + direction + flatVisibleModels.length) % flatVisibleModels.length)
        searchRef.current?.focus()
      }
      return
    }
    if (pane === 'model' && showSearch && event.target instanceof HTMLInputElement
      && (event.key === 'Enter' || (event.key === 'Tab' && !event.shiftKey))) {
      if (event.key === 'Tab' && flatVisibleModels.length === 0)
        return
      event.preventDefault()
      const highlighted = flatVisibleModels[activeModelIndex]
      if (!busy && highlighted !== undefined)
        openProviders(highlighted.modelGroup.key, 'model')
      return
    }
    if (event.key === 'Tab') {
      if (event.shiftKey) {
        event.preventDefault()
        handleBackNavigation()
        return
      }
      const focused = document.activeElement
      const rows = Array.from(activeMenu()?.querySelectorAll<HTMLButtonElement>(
        'button[role="menuitem"]:not([disabled]), button[role="menuitemradio"]:not([disabled])',
      ) ?? [])
      if (focused instanceof HTMLButtonElement && rows.includes(focused)) {
        event.preventDefault()
        focused.click()
        return
      }
      if (focused !== triggerRef.current)
        return
      event.preventDefault()
      if (pane === 'model' && showSearch) {
        setHighlightedIndex(null)
        searchRef.current?.focus()
        return
      }
      const checked = activeMenu()?.querySelector<HTMLElement>(
        '[role="menuitemradio"][aria-checked="true"]:not([disabled]), [role="menuitem"][data-current]:not([disabled])',
      )
      ;(checked ?? rows.find(item => !item.disabled))?.focus()
      return
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      moveFocus(event.key === 'ArrowDown' ? 1 : -1)
    }
  }

  const onBlur = (event: FocusEvent<HTMLDivElement>): void => {
    if (event.relatedTarget instanceof Node && (
      rootRef.current?.contains(event.relatedTarget) === true
      || menuRef.current?.contains(event.relatedTarget) === true
    )) {
      return
    }
    close()
  }

  const currentDisplay = useMemo(() => {
    if (currentMatch !== undefined)
      return currentMatch.modelGroup
    if (current !== null) {
      return resolveModelDisplay({
        metadata,
        candidateIds: [current.model, `${current.provider}/${current.model}`],
        fallbackId: current.model,
      })
    }
    return undefined
  }, [currentMatch, current, metadata])

  const modelLabel = current === null
    ? t(loading ? 'triggerLoading' : 'triggerUnset')
    : currentDisplay?.displayName ?? currentVariant?.model.name ?? current.model
  const triggerTitle = effortLabel === undefined ? modelLabel : `${modelLabel} · ${effortLabel}`
  const triggerAria = current === null
    ? modelLabel
    : effortLabel === undefined
      ? t('triggerAria', { model: modelLabel })
      : t('triggerAriaEffort', { model: modelLabel, effort: effortLabel })

  const currentExtraBadge = currentVariant?.model.badge !== undefined && !currentVariant.multiplierFromBadge
    ? {
        text: resolveBadgeText(currentVariant.model.badge.text, isZh),
        tone: currentVariant.model.badge.tone,
      }
    : undefined

  const rootModelDisplay = currentVariant === undefined
    ? modelLabel
    : `${currentDisplay?.displayName ?? currentVariant.parsed.baseName} @ ${currentVariant.provider.displayName}`

  const surfaceClassName = variant === 'outline'
    ? 'border border-solid border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2) text-(--dsw-alias-label-primary)'
    : 'border-0 bg-transparent text-(--dsw-alias-label-secondary)'

  const triggerClassName = triggerVariant === 'composer'
    ? `inline-flex h-7 max-w-[min(360px,45cqw)] min-w-0 cursor-pointer items-center gap-1 rounded-[var(--dsw-radius-sm)] pr-1.5 pl-2 text-[13px] leading-5 font-normal outline-none transition-colors hover:bg-(--dsw-alias-interactive-bg-hover) aria-[expanded=true]:bg-(--dsw-alias-interactive-bg-hover) focus-visible:ring-2 focus-visible:ring-(--dsw-alias-state-business-primary) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed) data-[selection-focus]:focus-visible:ring-0 ${surfaceClassName}`
    : `inline-flex h-8 max-w-[400px] min-w-0 cursor-pointer items-center gap-1.5 rounded-lg pr-2 pl-2.5 text-[13px] leading-5 font-normal outline-none transition-colors hover:bg-(--dsw-alias-interactive-bg-hover) aria-[expanded=true]:bg-(--dsw-alias-interactive-bg-hover) focus-visible:ring-2 focus-visible:ring-(--dsw-alias-state-business-primary) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed) data-[selection-focus]:focus-visible:ring-0 ${surfaceClassName}`

  let itemIndex = 0
  const itemRef = () => {
    const at = itemIndex++
    return (node: HTMLButtonElement | null) => {
      itemRefs.current[at] = node
    }
  }

  return (
    <div
      ref={rootRef}
      className={`relative min-w-0 ${className ?? ''}`}
      onKeyDown={onRootKeyDown}
      onBlur={onBlur}
      onMouseDown={(event) => {
        if (event.target instanceof Element && event.target.closest('button') !== null)
          event.preventDefault()
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        className={triggerClassName}
        style={{ anchorName } as CSSProperties}
        aria-label={triggerAria}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? `${id}-menu` : undefined}
        title={triggerTitle}
        aria-busy={busy}
        data-selection-focus={selectionFocus ? '' : undefined}
        onBlur={() => { setSelectionFocus(false) }}
        disabled={disabled}
        onClick={() => {
          if (open)
            close(true)
          else
            show()
        }}
      >
        <span className="flex min-w-0 items-center overflow-hidden">
          {currentVariant === undefined
            ? <span className="truncate">{modelLabel}</span>
            : (
                <TriggerModelContent
                  renderTag={tag => renderTag?.(tag, currentVariant.provider.id)}
                  displayName={currentDisplay?.displayName ?? currentVariant.parsed.baseName}
                  parsed={currentVariant.parsed}
                  multiplier={currentVariant.multiplier}
                  badge={currentExtraBadge}
                  showLabels={showLabels}
                  showRatio={showRatio}
                />
              )}
        </span>
        {effortLabel !== undefined && (
          <span className="min-w-0 shrink-[1000] truncate text-(--dsw-alias-label-tertiary)">{effortLabel}</span>
        )}
        {busy
          ? <StateDot state="ongoing" />
          : <IconChevronDownOutlineRegular size={15} className={`flex-none translate-y-[0.5px] text-(--dsw-alias-label-tertiary) transition-transform duration-120 ${open ? 'rotate-180' : ''}`} />}
      </button>

      {open && typeof document !== 'undefined' && createPortal(
        <MenuSurface
          ref={menuRef}
          id={`${id}-menu`}
          className={`fixed z-[1100] m-0 box-border flex h-fit max-h-[min(360px,calc(100dvh-96px))] w-max max-w-[min(420px,calc(100vw-32px))] min-w-[min(240px,calc(100vw-32px))] flex-col border-0 p-1 text-(--dsw-alias-label-primary) ${pane === 'root' && extra.length > 0 ? 'overflow-x-hidden overflow-y-auto [&>*]:shrink-0' : 'overflow-hidden'}`}
          style={{
            'position': 'fixed',
            'positionAnchor': anchorName,
            'top': 'calc(anchor(bottom) + 4px)',
            'right': 'anchor(right)',
            'left': 'auto',
            'bottom': 'auto',
            'positionTryFallbacks': 'flip-block',
            '--dsw-elevation-stroke-color': 'var(--dsw-alias-border-l1)',
            'boxShadow': 'var(--dsw-elevation-prominent)',
            '--dsh-scrollbar-thumb': 'var(--dsw-alias-scrollbar-bg-l2)',
            '--dsh-scrollbar-thumb-hover': 'var(--dsw-alias-scrollbar-hover-l2)',
          } as CSSProperties}
          role={pane === 'model' || pane === 'provider' ? 'group' : 'menu'}
          aria-label={t('menuAria')}
          aria-busy={busy}
        >
          {(pane === 'root' || submenu) && (
            <div hidden={!!submenu} className={submenu ? undefined : 'contents [&>*]:shrink-0'}>
              <button
                ref={itemRef()}
                type="button"
                role="menuitem"
                data-root-cell="model"
                className="box-border flex h-[34px] w-auto min-w-full cursor-pointer items-center gap-1.5 rounded-[var(--dsw-radius-md)] border-0 bg-transparent px-2 text-left text-[13px] leading-5 text-(--dsw-alias-label-primary) outline-none hover:bg-(--dsw-alias-interactive-bg-hover) focus-visible:bg-(--dsw-alias-interactive-bg-hover)"
                onClick={() => { drill('model') }}
              >
                <span className="flex-none whitespace-nowrap">{t('menuModel')}</span>
                <span className="min-w-0 flex-1 truncate text-right text-(--dsw-alias-label-tertiary)">
                  {rootModelDisplay}
                </span>
                <IconChevronRightOutlineRegular className="size-3 flex-none text-(--dsw-alias-menu-icon)" />
              </button>

              {showGroup && currentVariant !== undefined && currentModelKey !== undefined && (
                <button
                  ref={itemRef()}
                  type="button"
                  role="menuitem"
                  data-root-cell="group"
                  className="box-border flex h-[34px] w-auto min-w-full cursor-pointer items-center gap-1.5 rounded-[var(--dsw-radius-md)] border-0 bg-transparent px-2 text-left text-[13px] leading-5 text-(--dsw-alias-label-primary) outline-none hover:bg-(--dsw-alias-interactive-bg-hover) focus-visible:bg-(--dsw-alias-interactive-bg-hover)"
                  onClick={() => {
                    if (preferences.grouping === 'provider')
                      drill('model', currentVariant.provider.id)
                    else
                      openProviders(currentModelKey, 'root')
                  }}
                >
                  <span className="flex-none whitespace-nowrap">{t('menuGroup')}</span>
                  <span className="min-w-0 flex-1 truncate text-right text-(--dsw-alias-label-tertiary)">
                    {preferences.grouping === 'provider' ? currentVariant.provider.displayName : modelLabel}
                  </span>
                  <IconChevronRightOutlineRegular className="size-3 flex-none text-(--dsw-alias-menu-icon)" />
                </button>
              )}

              <ExtraMenuContext.Provider value={{
                target: extraTarget,
                path: submenu ?? [],
                disabled: busy || disabled,
                open: key => drill({ extra: [...(submenu ?? []), key] }),
                remove: removeMenu,
                close: closeAfterSelection,
              }}
              >
                {extra}
              </ExtraMenuContext.Provider>

              {showTeam && team !== undefined && (
                <div className="relative box-border flex min-h-[34px] items-center justify-between gap-4 rounded-[var(--dsw-radius-md)] px-2 text-[13px] leading-5 text-(--dsw-alias-label-primary) hover:bg-(--dsw-alias-interactive-bg-hover) focus-within:bg-(--dsw-alias-interactive-bg-hover)">
                  <span className="inline-flex min-w-0 items-center gap-1">
                    <span>{t('menuTeam')}</span>
                    <Tooltip label={t('teamDescription')} side="top" delayMs={300} maxWidth={300} portal openOnClick>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="relative z-[1] size-5 flex-none p-0 text-(--dsw-alias-label-caption)"
                        aria-label={t('teamInfoLabel')}
                      >
                        <IconInfoOutlineRegular size={11} aria-hidden="true" />
                      </Button>
                    </Tooltip>
                  </span>
                  <Switch
                    className="static after:absolute after:inset-0 after:rounded-[var(--dsw-radius-md)] after:content-['']"
                    checked={team.enabled}
                    disabled={team.disabled ?? false}
                    label={t('menuTeam')}
                    onChange={(next) => {
                      if (team.onToggle(next) === true)
                        close(true)
                    }}
                  />
                </div>
              )}

              {showTeam && team?.error != null && (
                <div className="mb-[3px] rounded-[var(--dsw-radius-md)] bg-(--dsw-alias-interactive-bg-hover-danger) px-[7px] py-1.5 text-[11px] leading-4 text-(--dsw-alias-state-error-primary)" role="alert">
                  {team.error}
                </div>
              )}

              {error && <div role="alert" className="px-2 py-1 text-xs text-(--dsw-alias-state-error-primary) break-words">{error}</div>}
              {reasoning !== undefined && sliderConfig.enabled && effortChoices.length > 0 && (
                <ReasoningSlider
                  key={currentModelKey}
                  label={t('menuEffort')}
                  options={effortChoices}
                  value={pending !== null && pending.provider === current?.provider && pending.model === current.model
                    ? pending.reasoningEffort ?? reasoning.defaultEffort
                    : effectiveEffort}
                  disabled={cannotSave}
                  config={sliderConfig}
                  onCommit={(effort) => { chooseEffort(effort, sliderConfig.closeOnCommit) }}
                />
              )}

              {reasoning !== undefined && !sliderConfig.enabled && (
                <button
                  ref={itemRef()}
                  type="button"
                  role="menuitem"
                  data-root-cell="effort"
                  className="box-border flex h-[34px] w-auto min-w-full cursor-pointer items-center gap-1.5 rounded-[var(--dsw-radius-md)] border-0 bg-transparent px-2 text-left text-[13px] leading-5 text-(--dsw-alias-label-primary) outline-none hover:bg-(--dsw-alias-interactive-bg-hover) focus-visible:bg-(--dsw-alias-interactive-bg-hover)"
                  onClick={() => { drill('effort') }}
                >
                  <span className="flex-none whitespace-nowrap">{t('menuEffort')}</span>
                  <span className="min-w-0 flex-1 truncate text-right text-(--dsw-alias-label-tertiary)">{effortLabel}</span>
                  <IconChevronRightOutlineRegular className="size-3 flex-none text-(--dsw-alias-menu-icon)" />
                </button>
              )}
            </div>
          )}

          {pane === 'model' && (
            <>
              {showSearch && (
                <div className="relative mt-0.5 mb-[3px] shrink-0">
                  <Input
                    ref={searchRef}
                    className={`flex h-auto rounded-[var(--dsw-radius-md)] !border-0 !bg-transparent px-[7px] py-[5px] !text-xs ${query !== '' ? 'pr-[34px]' : ''}`}
                    type="text"
                    role="searchbox"
                    aria-label={t('searchPlaceholder')}
                    aria-controls={`${id}-models`}
                    aria-activedescendant={activeModelIndex < 0 ? undefined : `${id}-model-${activeModelIndex}`}
                    placeholder={t('searchPlaceholder')}
                    value={query}
                    readOnly={busy}
                    onChange={(event) => { changeQuery(event.target.value) }}
                  />
                  {query !== '' && (
                    <button
                      type="button"
                      className="absolute top-1/2 right-1 inline-flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-(--dsw-alias-label-secondary) outline-none hover:bg-(--dsw-alias-interactive-bg-hover) focus-visible:bg-(--dsw-alias-interactive-bg-hover)"
                      aria-label={t('searchClear')}
                      disabled={busy}
                      onClick={() => {
                        changeQuery('')
                        searchRef.current?.focus()
                      }}
                    >
                      <IconCloseFillRegular />
                    </button>
                  )}
                </div>
              )}
              {loading && error === null && (
                <LoadingNotice key={loadingStage} stage={loadingStage} locale={resolvedLocale} retry={onReloadProp} />
              )}
              {error !== null && (
                <div className="mb-[3px] flex items-start justify-between gap-1.5 rounded-[var(--dsw-radius-md)] bg-(--dsw-alias-interactive-bg-hover-danger) px-[7px] py-1.5 text-[11px] leading-4 text-(--dsw-alias-state-error-primary)">
                  <span>{error}</span>
                  <button type="button" className="flex-none cursor-pointer border-0 bg-transparent p-0 font-[inherit] font-semibold text-inherit" onClick={onReload}>{t('retry')}</button>
                </div>
              )}
              {catalog.failures.filter(failure => scopedProvider === undefined || failure.id === scopedProvider).map(failure => (
                <div className="mb-[3px] flex items-start justify-between gap-1.5 rounded-[var(--dsw-radius-md)] bg-(--dsw-alias-bg-module-platform) px-[7px] py-1.5 text-[11px] leading-4 text-(--dsw-alias-state-warn-label)" key={failure.id}>
                  <span>{t('groupFailed', { name: failure.id === 'deepseek-account' ? accountProviderName : failure.name, message: failure.message })}</span>
                  <button type="button" className="flex-none cursor-pointer border-0 bg-transparent p-0 font-[inherit] font-semibold text-inherit" onClick={onReload}>{t('retry')}</button>
                </div>
              ))}
              <div
                ref={modelGroupsRef}
                id={`${id}-models`}
                className="scrollable min-h-0 overflow-x-hidden overflow-y-auto"
                role="menu"
                aria-label={t('menuModel')}
                hidden={flatVisibleModels.length === 0}
              >
                {(() => {
                  let modelRowIndex = 0
                  return groupedModels.map(section => (
                    <MenuGroup key={section.family} label={section.family}>
                      {section.items.map(({ modelGroup, displayName, disambiguator }) => {
                        const index = modelRowIndex++
                        const selected = currentModelKey === modelGroup.key
                        const hasPending = pending !== null
                          && modelGroup.variants.some(variant => variant.provider.id === pending.provider && variant.model.id === pending.model)
                        const highlighted = index === activeModelIndex
                        const rowTitle = displayName === modelGroup.name
                          ? displayName
                          : `${displayName} (${modelGroup.name})`
                        return (
                          <button
                            ref={itemRef()}
                            type="button"
                            role="menuitem"
                            aria-haspopup="menu"
                            id={`${id}-model-${index}`}
                            tabIndex={showSearch ? -1 : 0}
                            onFocus={() => { setHighlightedIndex(index) }}
                            data-current={selected ? '' : undefined}
                            data-highlighted={highlighted ? '' : undefined}
                            className={`box-border flex min-h-[34px] w-auto max-w-full min-w-full cursor-pointer items-center gap-1.5 rounded-[var(--dsw-radius-md)] border-0 px-[7px] py-[5px] text-left text-inherit outline-none focus-visible:bg-(--dsw-alias-interactive-bg-hover) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed) ${highlighted && !busy ? 'bg-(--dsw-alias-interactive-bg-hover)' : 'bg-transparent'}`}
                            onMouseMove={busy || highlighted
                              ? undefined
                              : () => {
                                  if (showSearch)
                                    setHighlightedIndex(index)
                                  else
                                    itemRefs.current[index]?.focus()
                                }}
                            key={modelGroup.key}
                            title={rowTitle}
                            disabled={busy}
                            onClick={() => { openProviders(modelGroup.key, 'model') }}
                          >
                            <span className="flex min-w-0 flex-1 flex-col">
                              <span className="truncate text-[13px] leading-[18px] font-normal text-inherit">{displayName}</span>
                              {disambiguator !== undefined && (
                                <span className="truncate text-[11px] leading-[15px] text-(--dsw-alias-label-tertiary)">{disambiguator}</span>
                              )}
                            </span>
                            <span className="flex flex-none items-center gap-1.5">
                              {modelGroup.variants.length > 1 && (
                                <span className="rounded-full bg-(--dsw-alias-interactive-bg-hover) px-[5px] text-[10px] leading-4 text-(--dsw-alias-label-tertiary) tabular-nums">
                                  {modelGroup.variants.length}
                                </span>
                              )}
                              <span className="grid w-3.5 flex-none place-items-center text-(--dsw-alias-label-primary) [&_svg]:size-3.5">
                                {hasPending
                                  ? <StateDot state="ongoing" />
                                  : selected ? <IconCheckOutlineRegular /> : null}
                              </span>
                            </span>
                          </button>
                        )
                      })}
                    </MenuGroup>
                  ))
                })()}
              </div>
              {!loading && error === null && flatVisibleModels.length === 0 && (
                <div className="p-2 text-xs leading-[18px] text-(--dsw-alias-label-tertiary)" role="status">{t(mergedModels.length === 0 ? 'emptyModels' : 'searchEmpty')}</div>
              )}
            </>
          )}

          {pane === 'provider' && (
            <>
              {loading && error === null && (
                <LoadingNotice key={loadingStage} stage={loadingStage} locale={resolvedLocale} retry={onReloadProp} />
              )}
              {error !== null && (
                <div role="alert" className="flex items-center justify-between gap-1.5 p-2 text-xs text-(--dsw-alias-state-error-primary)">
                  <span>{error}</span>
                  <Button variant="outline" onClick={onReload}>{t('retry')}</Button>
                </div>
              )}
              <div
                ref={providerGroupsRef}
                id={`${id}-providers`}
                className="scrollable min-h-0 overflow-x-hidden overflow-y-auto"
                role="menu"
                aria-label={activeModelGroup?.name ?? t('menuGroup')}
                hidden={activeModelGroup === undefined || activeModelGroup.providers.length === 0}
              >
                {activeModelGroup?.providers.map(({ provider, variants }) => {
                  const prepared = variants.map((variant) => {
                    const extraBadge = variant.model.badge !== undefined && !variant.multiplierFromBadge
                      ? {
                          text: resolveBadgeText(variant.model.badge.text, isZh),
                          tone: variant.model.badge.tone,
                        }
                      : undefined
                    const variantDisplay = resolveCatalogDisplay(provider.id, variant.model.id, variant.parsed.baseName, metadata, labelRecognizers !== undefined)
                    const rowLabel = providerRowLabel(variant, variantDisplay.providerLabel, variants.length)
                    const signature = [
                      variant.parsed.tags.map(tag => tag.text).join(','),
                      rowLabel,
                      variant.multiplier?.label ?? '',
                      extraBadge?.text ?? '',
                    ].join('\0').toLowerCase()
                    return { variant, extraBadge, rowLabel, signature }
                  })

                  const signatureCounts = new Map<string, number>()
                  const signatureBaseCounts = new Map<string, number>()
                  for (const entry of prepared) {
                    signatureCounts.set(entry.signature, (signatureCounts.get(entry.signature) ?? 0) + 1)
                    const baseKey = `${entry.signature}\0${entry.variant.parsed.baseName.toLowerCase()}`
                    signatureBaseCounts.set(baseKey, (signatureBaseCounts.get(baseKey) ?? 0) + 1)
                  }

                  return (
                    <MenuGroup key={provider.id} label={provider.displayName}>
                      {prepared.map(({ variant, extraBadge, rowLabel, signature }) => {
                        const group = variant.model.billingGroup?.group
                        const selected = currentVariant === variant
                        const rowPending = pending?.provider === provider.id && pending.model === variant.model.id && pending.group === group
                        const duplicateRow = (signatureCounts.get(signature) ?? 0) > 1
                        const baseKey = `${signature}\0${variant.parsed.baseName.toLowerCase()}`
                        const duplicateBase = (signatureBaseCounts.get(baseKey) ?? 0) > 1
                        const rowDisambiguator = duplicateRow
                          ? (!duplicateBase && variant.parsed.baseName !== '' ? variant.parsed.baseName : variant.model.id)
                          : undefined
                        return (
                          <button
                            ref={itemRef()}
                            type="button"
                            role="menuitemradio"
                            aria-checked={selected}
                            className="box-border flex min-h-[34px] w-auto max-w-full min-w-full cursor-pointer items-center gap-1.5 rounded-[var(--dsw-radius-md)] border-0 bg-transparent px-[7px] py-[5px] text-left text-inherit outline-none hover:enabled:bg-(--dsw-alias-interactive-bg-hover) focus-visible:bg-(--dsw-alias-interactive-bg-hover) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed)"
                            key={JSON.stringify([provider.id, variant.model.id, group])}
                            title={variant.model.name}
                            disabled={cannotSave}
                            onClick={() => {
                              choose({
                                provider: provider.id,
                                model: variant.model.id,
                                ...(group === undefined ? {} : { group }),
                                ...(variant.model.reasoning?.defaultEffort === undefined
                                  ? {}
                                  : { reasoningEffort: variant.model.reasoning.defaultEffort }),
                              })
                            }}
                          >
                            <span className="flex min-w-0 flex-1 items-center gap-1 overflow-hidden">
                              <VariantRowContent
                                renderTag={tag => renderTag?.(tag, provider.id)}
                                modelName={variant.model.name}
                                label={rowLabel}
                                parsed={variant.parsed}
                                multiplier={variant.multiplier}
                                badge={extraBadge}
                                showLabels
                                showRatio={showRatio}
                              />
                              {rowDisambiguator !== undefined && (
                                <span className="truncate text-[11px] leading-[15px] text-(--dsw-alias-label-tertiary)">
                                  {rowDisambiguator}
                                </span>
                              )}
                            </span>
                            <span className="grid w-3.5 flex-none place-items-center text-(--dsw-alias-label-primary) [&_svg]:size-3.5">
                              {rowPending
                                ? <StateDot state="ongoing" />
                                : selected ? <IconCheckOutlineRegular /> : null}
                            </span>
                          </button>
                        )
                      })}
                    </MenuGroup>
                  )
                })}
              </div>
              {!loading && error === null && (activeModelGroup === undefined || activeModelGroup.providers.length === 0) && (
                <div className="p-2 text-xs leading-[18px] text-(--dsw-alias-label-tertiary)" role="status">{t('emptyProviders')}</div>
              )}
            </>
          )}

          <div ref={setExtraTarget} hidden={!submenu} className="scrollable min-h-0 overflow-x-hidden overflow-y-auto" />

          {pane === 'effort' && (
            <div className="scrollable min-h-0 overflow-x-hidden overflow-y-auto">
              {error && <div role="alert" className="px-2 py-1 text-xs text-(--dsw-alias-state-error-primary) break-words">{error}</div>}
              {effortChoices.length === 0
                ? <div className="p-2 text-xs leading-[18px] text-(--dsw-alias-label-tertiary)">{t('emptyEfforts')}</div>
                : effortChoices.map(level => (
                    <button
                      ref={itemRef()}
                      type="button"
                      role="menuitemradio"
                      aria-checked={effectiveEffort === level.effort}
                      className="box-border flex min-h-[34px] w-auto min-w-full cursor-pointer items-center gap-1.5 rounded-[var(--dsw-radius-md)] border-0 bg-transparent px-[7px] py-[5px] text-left text-inherit outline-none hover:enabled:bg-(--dsw-alias-interactive-bg-hover) focus-visible:bg-(--dsw-alias-interactive-bg-hover) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed)"
                      key={level.key}
                      disabled={cannotSave}
                      onClick={() => { chooseEffort(level.effort, true) }}
                    >
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-[13px] leading-[18px] font-normal text-inherit">{level.label}</span>
                      </span>
                      <span className="grid w-3.5 flex-none place-items-center text-(--dsw-alias-label-primary) [&_svg]:size-3.5">
                        {pending !== null && pending.provider === current?.provider
                          && pending.model === current.model && pending.reasoningEffort === level.effort
                          ? <StateDot state="ongoing" />
                          : effectiveEffort === level.effort ? <IconCheckOutlineRegular /> : null}
                      </span>
                    </button>
                  ))}
            </div>
          )}
        </MenuSurface>,
        document.body,
      )}
    </div>
  )
}
