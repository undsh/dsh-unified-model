/** Normalized friendly display name and family group for a model ID. */
export interface ModelMetadataEntry {
  /** Human-friendly display name (e.g. `'DeepSeek V4.1 Flash'`). */
  readonly name: string
  /** Canonical model family group (e.g. `'DeepSeek'`, `'Anthropic'`, or `'Others'`). */
  readonly group: string
}

/** Lookup dictionary mapping normalized model keys to display metadata. */
export type ModelMetadataTable = Readonly<Record<string, ModelMetadataEntry>>

/** Display resolution result produced by `resolveModelDisplay`. */
export interface ResolvedModelDisplay {
  /** Final human-readable model display name. */
  readonly displayName: string
  /** Family group heading for `01-model-list` (`'Others'` when unknown). */
  readonly group: string
  /** Resolution tier that produced `displayName`. */
  readonly source: 'pi-ai' | 'parsed' | 'raw'
}

export const OTHER_MODEL_GROUP = 'Others'

export interface BuiltinModelSourceItem {
  readonly id: string
  readonly name?: string
  readonly provider?: string
}

const FIRST_PARTY_PROVIDER_GROUPS: Readonly<Record<string, string>> = {
  'deepseek': 'DeepSeek',
  'anthropic': 'Anthropic',
  'openai': 'OpenAI',
  'openai-codex': 'OpenAI',
  'google': 'Google',
  'zai': 'Z.AI',
  'z-ai': 'Z.AI',
  'zai-coding-cn': 'Z.AI',
  'moonshotai': 'Moonshot',
  'moonshotai-cn': 'Moonshot',
  'kimi-coding': 'Moonshot',
  'minimax': 'MiniMax',
  'minimax-cn': 'MiniMax',
  'xai': 'xAI',
  'x-ai': 'xAI',
  'mistral': 'Mistral',
  'mistralai': 'Mistral',
  'meta': 'Meta',
  'meta-llama': 'Meta',
  'qwen': 'Qwen',
  'tencent': 'Tencent',
  'bytedance': 'ByteDance',
  'xiaomi': 'Xiaomi',
  'ant-ling': 'Ant',
}

const ID_PREFIX_GROUPS: readonly { readonly pattern: RegExp, readonly group: string }[] = [
  { pattern: /(?:^|[/.:-])deepseek/iu, group: 'DeepSeek' },
  { pattern: /(?:^|[/.:-])(anthropic|claude)/iu, group: 'Anthropic' },
  { pattern: /(?:^|[/.:-])(openai|gpt(?:[-._\d]|$)|o[134](?:[-._]|$)|chatgpt|codex|sora|dall-?e)/iu, group: 'OpenAI' },
  { pattern: /(?:^|[/.:-])(google|gemini|gemma|imagen|veo)/iu, group: 'Google' },
  { pattern: /(?:^|[/.:-])(zai|zhipu|glm(?:[-._\d]|$)|cogview|cogvideo)/iu, group: 'Z.AI' },
  { pattern: /(?:^|[/.:-])(qwen|qwq|qvq|wan\d)/iu, group: 'Qwen' },
  { pattern: /(?:^|[/.:-])(moonshot|kimi)/iu, group: 'Moonshot' },
  { pattern: /(?:^|[/.:-])(minimax|abab\d)/iu, group: 'MiniMax' },
  { pattern: /(?:^|[/.:-])(x-?ai|grok)/iu, group: 'xAI' },
  { pattern: /(?:^|[/.:-])(mistral|codestral|pixtral|ministral|devstral|mixtral|magistral)/iu, group: 'Mistral' },
  { pattern: /(?:^|[/.:-])(meta|llama|muse-)/iu, group: 'Meta' },
  { pattern: /(?:^|[/.:-])(tencent|hunyuan|hy\d)/iu, group: 'Tencent' },
  { pattern: /(?:^|[/.:-])(bytedance|doubao|seed(?:[-._\d]|$))/iu, group: 'ByteDance' },
  { pattern: /(?:^|[/.:-])(xiaomi|mimo)/iu, group: 'Xiaomi' },
  { pattern: /(?:^|[/.:-])(amazon\.|nova-)/iu, group: 'Amazon' },
  { pattern: /(?:^|[/.:-])(ant-ling|ling-|bailing)/iu, group: 'Ant' },
  { pattern: /(?:^|[/.:-])(stepfun|step-\d)/iu, group: 'StepFun' },
  { pattern: /(?:^|[/.:-])(cohere|command-[ar])/iu, group: 'Cohere' },
  { pattern: /(?:^|[/.:-])(flux(?:[-._\d]|$)|bfl)/iu, group: 'Black Forest Labs' },
  { pattern: /(?:^|[/.:-])(midjourney|mj-)/iu, group: 'Midjourney' },
  { pattern: /(?:^|[/.:-])kling/iu, group: 'Kling' },
  { pattern: /(?:^|[/.:-])devin/iu, group: 'Cognition' },
]

export const MODEL_GROUP_ORDER: readonly string[] = [
  'DeepSeek',
  'Anthropic',
  'OpenAI',
  'Google',
  'Z.AI',
  'Qwen',
  'Moonshot',
  'MiniMax',
  'xAI',
  'Mistral',
  'Meta',
  'Tencent',
  'ByteDance',
  'Xiaomi',
  'Amazon',
  'Ant',
  'StepFun',
  'Cohere',
  'Black Forest Labs',
  'Midjourney',
  'Kling',
  'Cognition',
]

function normalizeIdKey(raw: string): string {
  return raw.trim().toLowerCase()
}

function bareIdKey(normalized: string): string {
  const withoutTilde = normalized.startsWith('~') ? normalized.slice(1) : normalized
  const slash = withoutTilde.lastIndexOf('/')
  const afterSlash = slash >= 0 ? withoutTilde.slice(slash + 1) : withoutTilde
  const colon = afterSlash.indexOf(':')
  return colon >= 0 ? afterSlash.slice(0, colon) : afterSlash
}

function compactKey(value: string): string {
  return value.replace(/(?<=\d)[-._\s]+(?=\d)/gu, ':').replace(/[-._\s]/gu, '')
}

function cleanDisplayName(rawName: string): string {
  let cleaned = rawName.trim()
  const colonIndex = cleaned.indexOf(': ')
  if (colonIndex >= 2 && colonIndex <= 24 && /^[\w .-]+$/iu.test(cleaned.slice(0, colonIndex)))
    cleaned = cleaned.slice(colonIndex + 2).trim()
  cleaned = cleaned.replace(/\s+\((?:Global|US|EU|APAC|India|Japan|TEE)\)$/iu, '').trim()
  return cleaned
}

export function inferModelGroupFromId(id: string): string | undefined {
  const normalized = normalizeIdKey(id)
  if (normalized === '')
    return undefined
  for (const rule of ID_PREFIX_GROUPS) {
    if (rule.pattern.test(normalized))
      return rule.group
  }
  return undefined
}

/** Infer a canonical model family group across candidate model IDs, preferring bare model IDs over gateway provider prefixes. */
export function inferModelGroupFromIds(candidates: readonly (string | undefined)[]): string | undefined {
  for (const raw of candidates) {
    if (raw === undefined)
      continue
    const normalized = normalizeIdKey(raw)
    if (normalized === '')
      continue
    const bare = bareIdKey(normalized)
    if (bare !== '') {
      const fromBare = inferModelGroupFromId(bare)
      if (fromBare !== undefined)
        return fromBare
    }
  }

  for (const raw of candidates) {
    if (raw === undefined)
      continue
    const normalized = normalizeIdKey(raw)
    if (normalized === '')
      continue
    const slash = normalized.indexOf('/')
    if (slash > 0) {
      const providerPrefix = normalized.slice(0, slash)
      const firstParty = FIRST_PARTY_PROVIDER_GROUPS[providerPrefix]
      if (firstParty !== undefined)
        return firstParty
    }
    else {
      const direct = inferModelGroupFromId(normalized)
      if (direct !== undefined)
        return direct
    }
  }

  return undefined
}

/** Build a lookup table of friendly model names and family groups from provider model lists. */
export function buildModelMetadataTable(
  providers: readonly { readonly id: string, readonly models: readonly BuiltinModelSourceItem[] }[],
): Record<string, ModelMetadataEntry> {
  const table: Record<string, ModelMetadataEntry> = {}
  const ordered = [...providers].sort((left, right) => {
    const leftFirst = left.id.toLowerCase() in FIRST_PARTY_PROVIDER_GROUPS ? 0 : 1
    const rightFirst = right.id.toLowerCase() in FIRST_PARTY_PROVIDER_GROUPS ? 0 : 1
    return leftFirst - rightFirst
  })

  for (const provider of ordered) {
    const providerKey = provider.id.toLowerCase()
    const firstPartyGroup = FIRST_PARTY_PROVIDER_GROUPS[providerKey]
    for (const model of provider.models) {
      const normalized = normalizeIdKey(model.id)
      if (normalized === '')
        continue
      const name = cleanDisplayName(model.name ?? '')
      if (name === '')
        continue
      const group = inferModelGroupFromId(model.id) ?? firstPartyGroup ?? OTHER_MODEL_GROUP
      const entry: ModelMetadataEntry = { name, group }
      const fullKey = `${providerKey}/${normalized}`
      if (table[fullKey] === undefined)
        table[fullKey] = entry
      if (table[normalized] === undefined)
        table[normalized] = entry
      const bare = bareIdKey(normalized)
      if (bare !== '' && table[bare] === undefined)
        table[bare] = entry
    }
  }

  return table
}

const compactCache = new WeakMap<ModelMetadataTable, ReadonlyMap<string, ModelMetadataEntry | null>>()

function getCompactIndex(table: ModelMetadataTable): ReadonlyMap<string, ModelMetadataEntry | null> {
  const cached = compactCache.get(table)
  if (cached !== undefined)
    return cached
  const index = new Map<string, ModelMetadataEntry | null>()
  for (const [key, entry] of Object.entries(table)) {
    if (key.includes('/'))
      continue
    for (const alias of [key, normalizeIdKey(entry.name)]) {
      const compacted = compactKey(alias)
      const existing = index.get(compacted)
      if (compacted === '' || existing === null)
        continue
      if (existing === undefined)
        index.set(compacted, entry)
      else if (canonicalModelMergeKey(existing.group, existing.name) !== canonicalModelMergeKey(entry.group, entry.name))
        index.set(compacted, null)
    }
  }
  compactCache.set(table, index)
  return index
}

function stripDateSuffix(bare: string): string {
  return bare.replace(/-(?:20\d{6}|\d{4}-\d{2}-\d{2}|latest)$/u, '')
}

/** Look up model metadata using exact, bare, compact, and undated candidate IDs. */
export function lookupModelMetadata(
  table: ModelMetadataTable | undefined,
  candidates: readonly (string | undefined)[],
): ModelMetadataEntry | undefined {
  if (table === undefined)
    return undefined
  const compact = getCompactIndex(table)
  for (const raw of candidates) {
    if (raw === undefined)
      continue
    const normalized = normalizeIdKey(raw)
    if (normalized === '')
      continue
    const direct = table[normalized]
    if (direct !== undefined)
      return direct
    const bare = bareIdKey(normalized)
    if (bare !== '' && table[bare] !== undefined)
      return table[bare]
    const compacted = compact.get(compactKey(bare))
    if (compacted != null)
      return compacted
    const undated = stripDateSuffix(bare)
    if (undated !== bare && undated !== '') {
      if (table[undated] !== undefined)
        return table[undated]
      const undatedCompact = compact.get(compactKey(undated))
      if (undatedCompact != null)
        return undatedCompact
    }
  }
  return undefined
}

const CANONICAL_TOKEN_CASE: Readonly<Record<string, string>> = {
  ai: 'AI',
  api: 'API',
  chatgpt: 'ChatGPT',
  deepseek: 'DeepSeek',
  glm: 'GLM',
  gpt: 'GPT',
  hd: 'HD',
  minimax: 'MiniMax',
  o1: 'o1',
  o3: 'o3',
  o4: 'o4',
  openai: 'OpenAI',
  oss: 'OSS',
  qvq: 'QvQ',
  qwq: 'QwQ',
  r1: 'R1',
  stt: 'STT',
  swe: 'SWE',
  tts: 'TTS',
  v1: 'V1',
  v2: 'V2',
  v3: 'V3',
  v4: 'V4',
  v5: 'V5',
  vl: 'VL',
  xai: 'xAI',
}

function formatFallbackToken(word: string): string {
  if (word === '')
    return ''
  const lower = word.toLowerCase()
  const canonical = CANONICAL_TOKEN_CASE[lower]
  if (canonical !== undefined)
    return canonical
  if (word !== lower && word !== word.toUpperCase())
    return word
  return `${word.charAt(0).toUpperCase()}${word.slice(1)}`
}

/** Convert a raw hyphenated or vendor-prefixed model ID into a readable fallback label (`grok-4-20-reasoning` -> `Grok 4 20 Reasoning`). */
export function formatFallbackModelId(rawId: string): string {
  const trimmed = rawId.trim()
  if (trimmed === '')
    return ''
  const withoutTilde = trimmed.startsWith('~') ? trimmed.slice(1) : trimmed
  const slash = withoutTilde.lastIndexOf('/')
  const bare = slash >= 0 && slash < withoutTilde.length - 1
    ? withoutTilde.slice(slash + 1)
    : withoutTilde
  return bare
    .replace(/[-_]+/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim()
    .split(' ')
    .map(formatFallbackToken)
    .join(' ')
}

/** Resolve display name and family group following `pi-ai > parsed name > formatted ID` fallback order, inferring known families from model IDs when `pi-ai` has no entry. */
export function resolveModelDisplay({
  metadata,
  candidateIds,
  parsedName,
  fallbackId,
}: {
  readonly metadata?: ModelMetadataTable
  readonly candidateIds: readonly (string | undefined)[]
  readonly parsedName?: string
  readonly fallbackId: string
}): ResolvedModelDisplay {
  const inferredGroup = inferModelGroupFromIds([...candidateIds, fallbackId])
  const hit = lookupModelMetadata(metadata, candidateIds)
  if (hit !== undefined) {
    return {
      displayName: hit.name,
      group: hit.group && hit.group !== OTHER_MODEL_GROUP
        ? hit.group
        : (inferredGroup ?? OTHER_MODEL_GROUP),
      source: 'pi-ai',
    }
  }

  const trimmedParsed = parsedName?.trim() ?? ''
  if (trimmedParsed !== '') {
    return {
      displayName: trimmedParsed,
      group: inferredGroup ?? OTHER_MODEL_GROUP,
      source: 'parsed',
    }
  }

  return {
    displayName: formatFallbackModelId(fallbackId),
    group: inferredGroup ?? OTHER_MODEL_GROUP,
    source: 'raw',
  }
}

export function normalizeModelSpelling(displayName: string): string {
  return displayName
    .replace(/[-._\s]+/gu, ' ')
    .trim()
    .toLowerCase()
}

/** Build a canonical merge key from family group and display name so aliases (`deepseek-flash`, `DeepSeek-V4.1-Flash`, `DeepSeek V4.1 Flash`) merge into one row. */
export function canonicalModelMergeKey(group: string, displayName: string): string {
  const normalizedName = normalizeModelSpelling(displayName)
  if (normalizedName === '')
    return ''
  const normalizedGroup = group.trim().toLowerCase()
  return `${normalizedGroup}\0${normalizedName}`
}

/** Compare two family group names with known families first and `'Others'` always last. */
export function compareModelGroups(left: string, right: string): number {
  if (left === right)
    return 0
  if (left === OTHER_MODEL_GROUP)
    return 1
  if (right === OTHER_MODEL_GROUP)
    return -1
  const leftRank = MODEL_GROUP_ORDER.indexOf(left)
  const rightRank = MODEL_GROUP_ORDER.indexOf(right)
  if (leftRank !== -1 && rightRank !== -1)
    return leftRank - rightRank
  if (leftRank !== -1)
    return -1
  if (rightRank !== -1)
    return 1
  return left.localeCompare(right)
}
