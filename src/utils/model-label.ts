/** Parsed bracket tag with deterministic HSL hue for color-coded capsule rendering. */
export interface ModelVariantTag {
  /** Trimmed tag text inside `[...]`. */
  readonly text: string
  /** Deterministic hue angle (`0`–`359`) derived from `text`. */
  readonly hue: number
}

/** Result of parsing a model display name into base model name, bracket tags, and group name. */
export interface ParsedModelLabel {
  /** Base model identifier or name before the variant separator. */
  readonly baseName: string
  /** Raw variant suffix after the separator, if present. */
  readonly variantText?: string
  /** Leading bracket tags parsed from `variantText`. */
  readonly tags: readonly ModelVariantTag[]
  /** Remaining variant/group name after stripping leading tags. */
  readonly groupName: string
}

/** Catalog facts a label recognizer may use beside the model display name. */
export interface ModelLabelContext {
  /** Provider display name, used to recognize a name's provider suffix as noise. */
  readonly providerName?: string
  /** Provider description, which may carry channel tags and the billing group. */
  readonly description?: string
}

/** Recognizer function that parses a model display name into structured variant metadata. */
export type ModelLabelRecognizer = (name: string, context?: ModelLabelContext) => ParsedModelLabel | undefined

/** Semantic visual tone for billing multipliers (`<1` discount, `=1` neutral, `>1` surcharge). */
export type MultiplierTone = 'discount' | 'neutral' | 'surcharge'

/** Parsed billing multiplier with numeric value, formatted label, and semantic tone. */
export interface ParsedMultiplier {
  /** Positive numeric multiplier (e.g. `0.5`, `1`, `1.5`). */
  readonly value: number
  /** Compact formatted label (e.g. `'0.5x'`). */
  readonly label: string
  /** Color tone derived from `value`. */
  readonly tone: MultiplierTone
}

/** Candidate text fields searched when extracting a model's billing multiplier. */
export interface MultiplierSource {
  /** Optional model description text. */
  readonly description?: string
  /** Optional resolved badge text. */
  readonly badgeText?: string
}

/** Recognizer function that extracts a billing multiplier from free text. */
export type MultiplierRecognizer = (text: string) => ParsedMultiplier | undefined

/** Optional badge metadata attached to a catalog model entry. */
export interface ModelBadgeLike {
  /** Plain text or locale-keyed badge text map. */
  readonly text: string | Record<string, string>
  /** Semantic badge tone. */
  readonly tone: 'info' | 'success' | 'warning' | 'neutral'
}

/** Single reasoning effort option exposed by a model. */
export interface ModelReasoningEffortLike {
  /** Effort identifier sent to the host/provider. */
  readonly id: string
  /** Display label shown in menus and slider ticks. */
  readonly name: string
  /** Optional effort description. */
  readonly description?: string
}

/** Reasoning capability metadata for a model. */
export interface ModelReasoningLike {
  /** Supported reasoning effort levels in ascending order. */
  readonly efforts: readonly ModelReasoningEffortLike[]
  /** Default effort identifier when the user has not chosen one. */
  readonly defaultEffort?: string
}

/** Minimal model entry shape required by `<ModelSelect />`. */
export interface CatalogModelLike {
  /** Model identifier within its provider. */
  readonly id: string
  /** Raw model display name (may contain `base @ [tag] group`). */
  readonly name: string
  readonly billingGroup?: { readonly group: string, readonly ratio?: string }
  /** Optional description (may contain billing multiplier text). */
  readonly description?: string
  /** Optional reasoning effort capabilities. */
  readonly reasoning?: ModelReasoningLike
  /** Optional extra badge metadata. */
  readonly badge?: ModelBadgeLike
}

/** Minimal provider group shape required by `<ModelSelect />`. */
export interface CatalogProviderLike<M extends CatalogModelLike = CatalogModelLike> {
  /** Provider identifier. */
  readonly id: string
  /** Provider display name. */
  readonly name: string
  /** Models offered under this provider. */
  readonly models: readonly M[]
}

export type ProviderModelOf<P extends CatalogProviderLike> = P['models'][number]

export interface ModelVariantEntry<P extends CatalogProviderLike> {
  readonly provider: P
  readonly model: ProviderModelOf<P>
  readonly parsed: ParsedModelLabel
  readonly multiplier?: ParsedMultiplier
  readonly multiplierFromBadge: boolean
}

export interface MergedProviderGroup<P extends CatalogProviderLike> {
  readonly provider: P
  readonly variants: readonly ModelVariantEntry<P>[]
}

export function providerRowLabel(variant: ModelVariantEntry<CatalogProviderLike>, displayName: string, variantCount: number): string {
  if (variantCount === 1)
    return displayName
  return variant.parsed.groupName || displayName
}

export interface MergedModelGroup<P extends CatalogProviderLike> {
  readonly key: string
  readonly name: string
  readonly variants: readonly ModelVariantEntry<P>[]
  readonly providers: readonly MergedProviderGroup<P>[]
}

export interface MergeCatalogModelsOptions<P extends CatalogProviderLike = CatalogProviderLike> {
  readonly resolveBadgeText?: (text: string | Record<string, string>) => string
  readonly labelRecognizers?: readonly ModelLabelRecognizer[]
  readonly multiplierRecognizers?: readonly MultiplierRecognizer[]
  /** Optional canonical merge key resolver to unify aliased model IDs and display names into one group. */
  readonly resolveMergeKey?: (context: {
    readonly provider: P
    readonly model: ProviderModelOf<P>
    readonly parsed: ParsedModelLabel
  }) => string | undefined
}

const VARIANT_SEPARATOR = ' @ '

const TAG_HUES = [350, 160, 258, 199, 38, 189, 292, 239, 173, 84, 25, 330] as const

const KEYWORD_MULTIPLIER_RE = /倍率\s*(?:[:：=]\s*)?(\d+(?:\.\d+)?)\s*[x×](?![\da-z])/iu
const BARE_MULTIPLIER_RE = /(?<![\w.-])(\d+(?:\.\d+)?)\s*[x×](?![\da-z]|\s+\d)/iu

export function tagHueFor(tag: string): number {
  const normalized = tag.trim()
  let hash = 0
  for (const char of normalized)
    hash = (hash * 31 + (char.codePointAt(0) ?? 0)) % 100_003
  return TAG_HUES[hash % TAG_HUES.length]!
}

export function parseVariantTags(variantText: string): {
  readonly tags: readonly ModelVariantTag[]
  readonly groupName: string
} {
  const tags: ModelVariantTag[] = []
  let rest = variantText.trim()
  while (rest.startsWith('[')) {
    const end = rest.indexOf(']')
    if (end === -1)
      break
    const text = rest.slice(1, end).trim()
    if (text === '')
      break
    tags.push({ text, hue: tagHueFor(text) })
    rest = rest.slice(end + 1).trimStart()
  }
  return {
    tags,
    groupName: rest.trim(),
  }
}

export function atSeparatorLabelRecognizer(name: string): ParsedModelLabel | undefined {
  const at = name.lastIndexOf(VARIANT_SEPARATOR)
  if (at <= 0)
    return undefined
  const baseName = name.slice(0, at).trim()
  const variantText = name.slice(at + VARIANT_SEPARATOR.length).trim()
  if (baseName === '' || variantText === '')
    return undefined
  const { tags, groupName } = parseVariantTags(variantText)
  return {
    baseName,
    variantText,
    tags,
    groupName,
  }
}

/** Tags, channel group, and whole caption parsed from a provider description. */
export interface DescriptionCaption {
  /** Leading caption segments, rendered as colored variant tags. */
  readonly tags: readonly ModelVariantTag[]
  /** Trailing caption segment, which names the billing group. */
  readonly groupName: string
  /** Caption text with billing and capacity segments removed. */
  readonly text: string
}

const CAPTION_SEPARATOR_RE = /\s*[·•]\s*/u
const RATIO_SEGMENT_RE = /^(?:(?:分组)?倍率\s*(?:[:：=]\s*)?)?\d+(?:\.\d+)?\s*[x×]$/iu
const CONTEXT_SEGMENT_RE = /^(?:上下文|context)\s*(?:[:：]\s*)?\d+(?:\.\d+)?\s*k?$/iu

function normalizeLabelText(value: string): string {
  return value.trim().replace(/\s+/gu, ' ').toLowerCase()
}

/**
 * Read a provider description such as `低价 · 满血 · 国模 · 0.65x` as variant labels.
 *
 * Providers that fold a channel group into a model's `description` join its
 * leading tags and group name with `·`; the trailing caption segment names the
 * group while the leading ones are its tags. Billing multipliers and capacity
 * statements are not labels, so they are dropped.
 */
export function parseDescriptionCaption(description: string | undefined): DescriptionCaption | undefined {
  if (description === undefined)
    return undefined
  const parts = description
    .split(CAPTION_SEPARATOR_RE)
    .map(part => part.trim())
    .filter(part => part !== '' && !RATIO_SEGMENT_RE.test(part) && !CONTEXT_SEGMENT_RE.test(part))
  if (parts.length === 0)
    return undefined
  const { tags, groupName } = parseVariantTags(parts[parts.length - 1]!)
  return {
    tags: [...parts.slice(0, -1).map(text => ({ text, hue: tagHueFor(text) })), ...tags],
    groupName,
    text: parts.join(' · '),
  }
}

/**
 * Recognize labels for providers that spell a model name as `<model> @ <provider>`
 * and carry the channel group in the description instead of the name.
 *
 * A suffix equal to the provider's own display name names no group, so it is
 * stripped; the description then supplies the tags and group label. Names and
 * suffixes of any other shape are left to the ordered recognizers.
 */
export function captionLabelRecognizer(name: string, context?: ModelLabelContext): ParsedModelLabel | undefined {
  const providerName = context?.providerName
  if (providerName === undefined || providerName.trim() === '')
    return undefined
  const at = name.lastIndexOf(VARIANT_SEPARATOR)
  if (at <= 0)
    return undefined
  const baseName = name.slice(0, at).trim()
  const variantText = name.slice(at + VARIANT_SEPARATOR.length).trim()
  if (baseName === '' || variantText === '')
    return undefined
  const { tags: nameTags, groupName: nameGroup } = parseVariantTags(variantText)
  if (normalizeLabelText(nameGroup) !== normalizeLabelText(providerName))
    return undefined
  const caption = parseDescriptionCaption(context?.description)
  if (caption === undefined) {
    return {
      baseName,
      variantText,
      tags: nameTags,
      groupName: '',
    }
  }
  return {
    baseName,
    variantText: caption.text,
    tags: caption.tags.length > 0 ? caption.tags : nameTags,
    groupName: caption.groupName,
  }
}

export const DEFAULT_LABEL_RECOGNIZERS: readonly ModelLabelRecognizer[] = [
  captionLabelRecognizer,
  atSeparatorLabelRecognizer,
]

export function parseModelLabel(
  name: string,
  recognizers: readonly ModelLabelRecognizer[] = DEFAULT_LABEL_RECOGNIZERS,
  context?: ModelLabelContext,
): ParsedModelLabel {
  for (const recognize of recognizers) {
    const parsed = recognize(name, context)
    if (parsed !== undefined)
      return parsed
  }
  return {
    baseName: name,
    tags: [],
    groupName: '',
  }
}

function buildMultiplier(rawNumber: string): ParsedMultiplier | undefined {
  const value = Number(rawNumber)
  if (!Number.isFinite(value) || value < 0)
    return undefined
  const tone: MultiplierTone = value < 1
    ? 'discount'
    : value > 1
      ? 'surcharge'
      : 'neutral'
  return {
    value,
    label: `${value}x`,
    tone,
  }
}

export function keywordMultiplierRecognizer(text: string): ParsedMultiplier | undefined {
  const match = KEYWORD_MULTIPLIER_RE.exec(text)
  return match?.[1] === undefined ? undefined : buildMultiplier(match[1])
}

export function bareMultiplierRecognizer(text: string): ParsedMultiplier | undefined {
  const match = BARE_MULTIPLIER_RE.exec(text)
  return match?.[1] === undefined ? undefined : buildMultiplier(match[1])
}

export const DEFAULT_MULTIPLIER_RECOGNIZERS: readonly MultiplierRecognizer[] = [
  keywordMultiplierRecognizer,
  bareMultiplierRecognizer,
]

export function parseMultiplierFromText(
  text: string | undefined,
  recognizers: readonly MultiplierRecognizer[] = DEFAULT_MULTIPLIER_RECOGNIZERS,
): ParsedMultiplier | undefined {
  if (text === undefined || text.trim() === '')
    return undefined
  for (const recognize of recognizers) {
    const parsed = recognize(text)
    if (parsed !== undefined)
      return parsed
  }
  return undefined
}

export function parseModelMultiplier(
  source: MultiplierSource,
  recognizers: readonly MultiplierRecognizer[] = DEFAULT_MULTIPLIER_RECOGNIZERS,
): ParsedMultiplier | undefined {
  return parseMultiplierFromText(source.description, recognizers)
    ?? parseMultiplierFromText(source.badgeText, recognizers)
}

export function normalizeModelMergeKey(baseName: string): string {
  return baseName.trim().replace(/\s+/gu, ' ').toLowerCase()
}

export function resolveBadgeText(text: string | Record<string, string>, isZh: boolean): string {
  if (typeof text === 'string')
    return text
  return (isZh ? text.zh : text.en) ?? text.en ?? text.zh ?? Object.values(text)[0] ?? ''
}

export function mergeCatalogModels<P extends CatalogProviderLike>(
  providers: readonly P[],
  options: MergeCatalogModelsOptions<P> = {},
): readonly MergedModelGroup<P>[] {
  const resolveBadge = options.resolveBadgeText ?? (text => resolveBadgeText(text, true))
  const labelRecognizers = options.labelRecognizers ?? DEFAULT_LABEL_RECOGNIZERS
  const multiplierRecognizers = options.multiplierRecognizers ?? DEFAULT_MULTIPLIER_RECOGNIZERS
  const resolveMergeKey = options.resolveMergeKey

  const buckets = new Map<string, {
    name: string
    variants: ModelVariantEntry<P>[]
    providerBuckets: Map<string, { provider: P, variants: ModelVariantEntry<P>[] }>
  }>()

  for (const provider of providers) {
    for (const model of provider.models) {
      const label = parseModelLabel(model.name, labelRecognizers, {
        providerName: provider.name,
        ...(model.description === undefined ? {} : { description: model.description }),
      })
      const billing = model.billingGroup
      const parsed = billing === undefined
        ? label
        : {
            baseName: label.baseName,
            variantText: billing.group,
            ...parseVariantTags(billing.group),
          }
      const badgeText = model.badge === undefined ? undefined : resolveBadge(model.badge.text)
      const fromDescription = parseMultiplierFromText(billing === undefined ? model.description : billing.ratio, multiplierRecognizers)
      const fromBadge = billing === undefined && fromDescription === undefined
        ? parseMultiplierFromText(badgeText, multiplierRecognizers)
        : undefined
      const multiplier = fromDescription ?? fromBadge
      const entry: ModelVariantEntry<P> = {
        provider,
        model,
        parsed,
        ...(multiplier === undefined ? {} : { multiplier }),
        multiplierFromBadge: fromDescription === undefined && fromBadge !== undefined,
      }
      const resolvedKey = resolveMergeKey?.({ provider, model, parsed })?.trim()
      const normalized = resolvedKey !== undefined && resolvedKey !== ''
        ? resolvedKey
        : normalizeModelMergeKey(parsed.baseName)
      const key = normalized === '' ? `${provider.id}\0${model.id}` : normalized
      let bucket = buckets.get(key)
      if (bucket === undefined) {
        bucket = {
          name: parsed.baseName,
          variants: [],
          providerBuckets: new Map(),
        }
        buckets.set(key, bucket)
      }
      bucket.variants.push(entry)
      let providerBucket = bucket.providerBuckets.get(provider.id)
      if (providerBucket === undefined) {
        providerBucket = { provider, variants: [] }
        bucket.providerBuckets.set(provider.id, providerBucket)
      }
      providerBucket.variants.push(entry)
    }
  }

  return [...buckets.entries()].map(([key, bucket]) => ({
    key,
    name: bucket.name,
    variants: bucket.variants,
    providers: [...bucket.providerBuckets.values()],
  }))
}
