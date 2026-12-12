/** Display locale for reasoning effort labels. */
export type EffortLabelLocale = 'zh' | 'en'

/** Minimal reasoning effort shape needed to resolve its display label. */
export interface ReasoningEffortLike {
  /** Effort identifier sent to the provider (`off`, `low`, `max`, ...). */
  readonly id: string
  /** Provider-supplied display name, which may be an untranslated id. */
  readonly name: string
}

type EffortKey = 'off' | 'minimal' | 'low' | 'medium' | 'high' | 'xhigh' | 'max'

const EFFORT_KEYS: readonly EffortKey[] = ['off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max']

const ZH_LABELS: Readonly<Record<EffortKey, string>> = {
  off: '关闭',
  minimal: '最低',
  low: '低',
  medium: '中',
  high: '高',
  xhigh: '很高',
  max: '最高',
}

const EN_LABELS: Readonly<Record<EffortKey, string>> = {
  off: 'Off',
  minimal: 'Minimal',
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  xhigh: 'XHigh',
  max: 'Max',
}

const EFFORT_ALIASES: Readonly<Record<string, EffortKey>> = {
  none: 'off',
  disabled: 'off',
  close: 'off',
  off: 'off',
  不思考: 'off',
  关闭: 'off',
  最低: 'minimal',
  最小: 'minimal',
  极低: 'minimal',
  minimum: 'minimal',
  低: 'low',
  较低: 'low',
  中: 'medium',
  中等: 'medium',
  middle: 'medium',
  normal: 'medium',
  高: 'high',
  较高: 'high',
  很高: 'xhigh',
  极高: 'xhigh',
  最高档: 'xhigh',
  xhigh: 'xhigh',
  extrahigh: 'xhigh',
  veryhigh: 'xhigh',
  最高: 'max',
  maximum: 'max',
}

function canonicalEffortKey(raw: string | undefined): EffortKey | undefined {
  if (raw === undefined)
    return undefined
  const normalized = raw.trim().toLowerCase().replace(/[\s_-]+/gu, '')
  if (normalized === '')
    return undefined
  if ((EFFORT_KEYS as readonly string[]).includes(normalized))
    return normalized as EffortKey
  return EFFORT_ALIASES[normalized]
}

/** Resolve the display label for one reasoning effort, mapping known provider levels (`off`, `minimal`, `low`, `medium`, `high`, `xhigh`, `max`) to the locale's canonical name and keeping unknown names as supplied. */
export function resolveEffortLabel(effort: ReasoningEffortLike, locale: EffortLabelLocale): string {
  const key = canonicalEffortKey(effort.id) ?? canonicalEffortKey(effort.name)
  if (key === undefined)
    return effort.name.trim() === '' ? effort.id : effort.name
  return (locale === 'zh' ? ZH_LABELS : EN_LABELS)[key]
}
