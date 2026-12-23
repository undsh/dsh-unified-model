import type { CatalogModelLike, CatalogProviderLike, MergeCatalogModelsOptions } from '@/utils/model-label'
import type { ModelMetadataTable } from '@/utils/model-metadata'
import { mergeCatalogModels, parseModelLabel, parseVariantTags } from '@/utils/model-label'
import { canonicalModelMergeKey, inferModelGroupFromId, lookupModelMetadata, normalizeModelSpelling, resolveModelDisplay } from '@/utils/model-metadata'

function catalogBase(model: CatalogModelLike, byId: ReadonlyMap<string, CatalogModelLike>, metadata: ModelMetadataTable | undefined) {
  if (lookupModelMetadata(metadata, [model.id]))
    return model
  const { groupName } = parseVariantTags(model.id)
  const untagged = byId.get(groupName)
  if (untagged && groupName !== model.id && model.billingGroup)
    return untagged
  const separator = model.id.lastIndexOf('-')
  if (separator <= 0 || model.reasoning)
    return model
  const parent = byId.get(model.id.slice(0, separator))
  const suffix = model.id.slice(separator + 1)
  if (parent?.reasoning?.efforts.some(effort => effort.id === suffix))
    return parent
  return model
}

function splitChannel(label: string, normalizedId: string, metadata: ModelMetadataTable | undefined) {
  const parts = label.split(/(\s+[·•]\s+)/u)
  if (parts.length === 1)
    return { name: label, suffix: '' }
  const words = parts.filter((_, index) => index % 2 === 0)
  while (words.length) {
    const candidate = words.join(' ')
    const matchesId = ` ${normalizedId}`.endsWith(` ${normalizeModelSpelling(candidate)}`)
    if (matchesId || (words.length > 1 && lookupModelMetadata(metadata, [candidate])))
      return { name: candidate, suffix: parts.slice(words.length * 2 - 1).join('') }
    words.pop()
  }
  return { name: label, suffix: '' }
}

export function resolveCatalogDisplay(providerId: string, id: string, label: string, metadata: ModelMetadataTable | undefined, customLabel: boolean, sharedId = false) {
  const bare = id.slice(id.lastIndexOf('/') + 1)
  const normalizedId = normalizeModelSpelling(bare)
  const { name, suffix } = customLabel ? { name: label, suffix: '' } : splitChannel(label, normalizedId, metadata)
  const normalizedName = normalizeModelSpelling(name)
  const idMoreSpecific = !customLabel && normalizedName !== '' && ` ${normalizedId}`.includes(` ${normalizedName} `)
  const nameMoreSpecific = normalizedName.startsWith(`${normalizedId} `)
  const alias = !customLabel && !nameMoreSpecific && !idMoreSpecific
    && !` ${normalizedId}`.endsWith(` ${normalizedName}`)
    && (sharedId || inferModelGroupFromId(bare) !== undefined || lookupModelMetadata(metadata, [id]) !== undefined)
  const useId = idMoreSpecific || alias
  const candidates = nameMoreSpecific
    ? [name, name.replace(/\s+/gu, '-')]
    : [useId ? undefined : name, id, `${providerId}/${id}`]
  const resolved = resolveModelDisplay({
    metadata,
    candidateIds: candidates,
    fallbackId: useId ? bare : name,
  })
  if (alias && label.trim() !== '')
    return { ...resolved, providerLabel: label }
  const providerLabel = resolved.displayName.endsWith(suffix) ? resolved.displayName : resolved.displayName + suffix
  return { ...resolved, providerLabel }
}

export function mergeSelectorModels<P extends CatalogProviderLike & { displayName?: string }>(
  catalog: readonly P[],
  metadata: ModelMetadataTable | undefined,
  options: Omit<MergeCatalogModelsOptions<P>, 'resolveMergeKey'> & { providerId?: string | undefined } = {},
) {
  const providers = options.providerId === undefined ? catalog : catalog.filter(provider => provider.id === options.providerId)
  const catalogs = new Map<P, Map<string, CatalogModelLike>>()
  const seenIds = new Set<string>()
  const sharedIds = new Set<string>()
  const snapshots = new Map<string, string>()
  const displays = new Map<string, { displayName: string, group: string }>()
  for (const provider of providers) {
    const byId = new Map<string, CatalogModelLike>()
    catalogs.set(provider, byId)
    for (const model of provider.models) {
      if (!byId.has(model.id) && seenIds.has(model.id))
        sharedIds.add(model.id)
      seenIds.add(model.id)
      byId.set(model.id, model)
      const suffix = model.billingGroup?.group.match(/\s(\d{4})$/u)?.[1]
      if (!suffix || options.labelRecognizers)
        continue
      const { group, displayName } = resolveModelDisplay({ metadata, candidateIds: [model.id], fallbackId: model.id })
      snapshots.set(canonicalModelMergeKey(group, `${displayName} ${suffix}`), displayName)
    }
  }
  const merged = mergeCatalogModels(providers, {
    ...options,
    resolveMergeKey: ({ provider, model, parsed }) => {
      const base = options.labelRecognizers ? model : catalogBase(model, catalogs.get(provider)!, metadata)
      const label = base === model
        ? parsed.baseName
        : parseModelLabel(base.name, options.labelRecognizers, {
          providerName: provider.name,
          ...(base.description === undefined ? {} : { description: base.description }),
        }).baseName
      const resolved = resolveCatalogDisplay(provider.id, base.id, label, metadata, options.labelRecognizers !== undefined, sharedIds.has(base.id))
      const displayName = resolved.displayName.replace(/\s+\(latest\)$/iu, '')
      const familyName = snapshots.get(canonicalModelMergeKey(resolved.group, displayName)) ?? displayName
      const key = canonicalModelMergeKey(resolved.group, familyName) || `${provider.id}\0${model.id}`
      if (!displays.has(key) || resolved.source === 'pi-ai')
        displays.set(key, { displayName: familyName, group: resolved.group })
      return key
    },
  })
  return merged.map((model) => {
    const display = displays.get(model.key)!
    const searchKeys = new Set([display.displayName, display.group])
    for (const { parsed, model: variant, provider } of model.variants) {
      searchKeys.add(parsed.baseName)
      searchKeys.add(variant.id)
      searchKeys.add(provider.name)
      if (provider.displayName)
        searchKeys.add(provider.displayName)
      if (parsed.groupName)
        searchKeys.add(parsed.groupName)
      if (variant.billingGroup)
        searchKeys.add(variant.billingGroup.group)
    }
    return { ...model, ...display, searchKeys: [...searchKeys] }
  })
}
