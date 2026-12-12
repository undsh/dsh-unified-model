export { ExtraMenu } from '@/client/components/extra-menu'
export type { ExtraMenuItemProps, ExtraMenuProps } from '@/client/components/extra-menu'
export type { ModelSelectTeam, ModelSelectVariant } from '@/client/components/model-menu'
export { ModelSelect } from '@/client/components/model-select'
export type { ModelSelectProps } from '@/client/components/model-select'
export { ReasoningSlider } from '@/client/components/reasoning-slider'
export type { ReasoningSliderOption } from '@/client/components/reasoning-slider'
export {
  MultiplierChip,
  TriggerModelContent,
  VariantRowContent,
  VariantTagChip,
} from '@/client/components/variant-badges'
export { config } from '@/client/config'
export {
  EMPTY_CATALOG,
  refreshHostModelData,
  refreshHostModelMetadata,
  saveHostDefaultModel,
  useHostModelMetadata,
  useHostModelState,
} from '@/client/host-model'
export type {
  ModelCatalogFailureLike,
  ModelCatalogLike,
  ModelSelectionValue,
} from '@/client/host-model'
export {
  getPreferences,
  resetPreferences,
  setPreferences,
  subscribePreferences,
  updatePreferences,
  useUnifiedModelPreferences,
} from '@/client/preferences'
export type { UnifiedModelPreferences } from '@/client/preferences'
export { resolveEffortLabel } from '@/utils/effort-label'
export type { EffortLabelLocale, ReasoningEffortLike } from '@/utils/effort-label'
export {
  atSeparatorLabelRecognizer,
  bareMultiplierRecognizer,
  captionLabelRecognizer,
  DEFAULT_LABEL_RECOGNIZERS,
  DEFAULT_MULTIPLIER_RECOGNIZERS,
  keywordMultiplierRecognizer,
  mergeCatalogModels,
  normalizeModelMergeKey,
  parseDescriptionCaption,
  parseModelLabel,
  parseModelMultiplier,
  parseMultiplierFromText,
  parseVariantTags,
  resolveBadgeText,
  tagHueFor,
} from '@/utils/model-label'
export type {
  CatalogModelLike,
  CatalogProviderLike,
  MergeCatalogModelsOptions,
  MergedModelGroup,
  MergedProviderGroup,
  ModelBadgeLike,
  ModelLabelRecognizer,
  ModelReasoningEffortLike,
  ModelReasoningLike,
  ModelVariantEntry,
  ModelVariantTag,
  MultiplierRecognizer,
  MultiplierSource,
  MultiplierTone,
  ParsedModelLabel,
  ParsedMultiplier,
  ProviderModelOf,
} from '@/utils/model-label'
export type { DescriptionCaption, ModelLabelContext } from '@/utils/model-label'
export {
  buildModelMetadataTable,
  canonicalModelMergeKey,
  compareModelGroups,
  formatFallbackModelId,
  inferModelGroupFromId,
  lookupModelMetadata,
  MODEL_GROUP_ORDER,
  OTHER_MODEL_GROUP,
  resolveModelDisplay,
} from '@/utils/model-metadata'
export type {
  BuiltinModelSourceItem,
  ModelMetadataEntry,
  ModelMetadataTable,
  ResolvedModelDisplay,
} from '@/utils/model-metadata'
export {
  DEFAULT_GRADIENT_COLORS,
  DEFAULT_SLIDER_CONFIG,
  indexForRatio,
  ratioForIndex,
  resolveSliderConfig,
  shouldShowTickLabel,
} from '@/utils/slider-config'
export type {
  ReasoningSliderConfig,
  ReasoningSliderDragMode,
  ReasoningSliderEffect,
  ReasoningSliderEffectOptions,
  ReasoningSliderThumbShape,
  ReasoningSliderThumbSize,
  ReasoningSliderTicksMode,
  ReasoningSliderTrailLength,
  ReasoningSliderVariant,
  ResolvedReasoningSliderConfig,
} from '@/utils/slider-config'
