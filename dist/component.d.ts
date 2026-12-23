import { ReactNode } from "react";
//#region src/client/components/extra-menu.d.ts
interface ExtraMenuProps {
  readonly label: ReactNode;
  readonly value?: ReactNode;
  readonly disabled?: boolean;
  readonly children: ReactNode;
}
interface ExtraMenuItemProps {
  readonly label: ReactNode;
  readonly value?: ReactNode;
  readonly checked?: boolean;
  readonly disabled?: boolean;
  readonly onSelect: () => void | boolean | Promise<void | boolean>;
}
declare function Menu({ label, value, disabled, children }: ExtraMenuProps): ReactNode;
declare function Item({ label, value, checked, disabled, onSelect }: ExtraMenuItemProps): ReactNode;
declare const ExtraMenu: typeof Menu & {
  Item: typeof Item;
};
//#endregion
//#region src/utils/model-label.d.ts
/** Parsed bracket tag with deterministic HSL hue for color-coded capsule rendering. */
interface ModelVariantTag {
  /** Trimmed tag text inside `[...]`. */
  readonly text: string;
  /** Deterministic hue angle (`0`–`359`) derived from `text`. */
  readonly hue: number;
}
/** Result of parsing a model display name into base model name, bracket tags, and group name. */
interface ParsedModelLabel {
  /** Base model identifier or name before the variant separator. */
  readonly baseName: string;
  /** Raw variant suffix after the separator, if present. */
  readonly variantText?: string;
  /** Leading bracket tags parsed from `variantText`. */
  readonly tags: readonly ModelVariantTag[];
  /** Remaining variant/group name after stripping leading tags. */
  readonly groupName: string;
}
/** Catalog facts a label recognizer may use beside the model display name. */
interface ModelLabelContext {
  /** Provider display name, used to recognize a name's provider suffix as noise. */
  readonly providerName?: string;
  /** Provider description, which may carry channel tags and the billing group. */
  readonly description?: string;
}
/** Recognizer function that parses a model display name into structured variant metadata. */
type ModelLabelRecognizer = (name: string, context?: ModelLabelContext) => ParsedModelLabel | undefined;
/** Semantic visual tone for billing multipliers (`<1` discount, `=1` neutral, `>1` surcharge). */
type MultiplierTone = 'discount' | 'neutral' | 'surcharge';
/** Parsed billing multiplier with numeric value, formatted label, and semantic tone. */
interface ParsedMultiplier {
  /** Positive numeric multiplier (e.g. `0.5`, `1`, `1.5`). */
  readonly value: number;
  /** Compact formatted label (e.g. `'0.5x'`). */
  readonly label: string;
  /** Color tone derived from `value`. */
  readonly tone: MultiplierTone;
}
/** Candidate text fields searched when extracting a model's billing multiplier. */
interface MultiplierSource {
  /** Optional model description text. */
  readonly description?: string;
  /** Optional resolved badge text. */
  readonly badgeText?: string;
}
/** Recognizer function that extracts a billing multiplier from free text. */
type MultiplierRecognizer = (text: string) => ParsedMultiplier | undefined;
/** Optional badge metadata attached to a catalog model entry. */
interface ModelBadgeLike {
  /** Plain text or locale-keyed badge text map. */
  readonly text: string | Record<string, string>;
  /** Semantic badge tone. */
  readonly tone: 'info' | 'success' | 'warning' | 'neutral';
}
/** Single reasoning effort option exposed by a model. */
interface ModelReasoningEffortLike {
  /** Effort identifier sent to the host/provider. */
  readonly id: string;
  /** Display label shown in menus and slider ticks. */
  readonly name: string;
  /** Optional effort description. */
  readonly description?: string;
}
/** Reasoning capability metadata for a model. */
interface ModelReasoningLike {
  /** Supported reasoning effort levels in ascending order. */
  readonly efforts: readonly ModelReasoningEffortLike[];
  /** Default effort identifier when the user has not chosen one. */
  readonly defaultEffort?: string;
}
/** Minimal model entry shape required by `<ModelSelect />`. */
interface CatalogModelLike {
  /** Model identifier within its provider. */
  readonly id: string;
  /** Raw model display name (may contain `base @ [tag] group`). */
  readonly name: string;
  readonly billingGroup?: {
    readonly group: string;
    readonly ratio?: string;
  };
  /** Optional description (may contain billing multiplier text). */
  readonly description?: string;
  /** Optional reasoning effort capabilities. */
  readonly reasoning?: ModelReasoningLike;
  /** Optional extra badge metadata. */
  readonly badge?: ModelBadgeLike;
}
/** Minimal provider group shape required by `<ModelSelect />`. */
interface CatalogProviderLike<M extends CatalogModelLike = CatalogModelLike> {
  /** Provider identifier. */
  readonly id: string;
  /** Provider display name. */
  readonly name: string;
  /** Models offered under this provider. */
  readonly models: readonly M[];
}
type ProviderModelOf<P extends CatalogProviderLike> = P['models'][number];
interface ModelVariantEntry<P extends CatalogProviderLike> {
  readonly provider: P;
  readonly model: ProviderModelOf<P>;
  readonly parsed: ParsedModelLabel;
  readonly multiplier?: ParsedMultiplier;
  readonly multiplierFromBadge: boolean;
}
interface MergedProviderGroup<P extends CatalogProviderLike> {
  readonly provider: P;
  readonly variants: readonly ModelVariantEntry<P>[];
}
interface MergedModelGroup<P extends CatalogProviderLike> {
  readonly key: string;
  readonly name: string;
  readonly variants: readonly ModelVariantEntry<P>[];
  readonly providers: readonly MergedProviderGroup<P>[];
}
interface MergeCatalogModelsOptions<P extends CatalogProviderLike = CatalogProviderLike> {
  readonly resolveBadgeText?: (text: string | Record<string, string>) => string;
  readonly labelRecognizers?: readonly ModelLabelRecognizer[];
  readonly multiplierRecognizers?: readonly MultiplierRecognizer[];
  /** Optional canonical merge key resolver to unify aliased model IDs and display names into one group. */
  readonly resolveMergeKey?: (context: {
    readonly provider: P;
    readonly model: ProviderModelOf<P>;
    readonly parsed: ParsedModelLabel;
  }) => string | undefined;
}
declare function tagHueFor(tag: string): number;
declare function parseVariantTags(variantText: string): {
  readonly tags: readonly ModelVariantTag[];
  readonly groupName: string;
};
declare function atSeparatorLabelRecognizer(name: string): ParsedModelLabel | undefined;
/** Tags, channel group, and whole caption parsed from a provider description. */
interface DescriptionCaption {
  /** Leading caption segments, rendered as colored variant tags. */
  readonly tags: readonly ModelVariantTag[];
  /** Trailing caption segment, which names the billing group. */
  readonly groupName: string;
  /** Caption text with billing and capacity segments removed. */
  readonly text: string;
}
/**
 * Read a provider description such as `低价 · 满血 · 国模 · 0.65x` as variant labels.
 *
 * Providers that fold a channel group into a model's `description` join its
 * leading tags and group name with `·`; the trailing caption segment names the
 * group while the leading ones are its tags. Billing multipliers and capacity
 * statements are not labels, so they are dropped.
 */
declare function parseDescriptionCaption(description: string | undefined): DescriptionCaption | undefined;
/**
 * Recognize labels for providers that spell a model name as `<model> @ <provider>`
 * and carry the channel group in the description instead of the name.
 *
 * A suffix equal to the provider's own display name names no group, so it is
 * stripped; the description then supplies the tags and group label. Names and
 * suffixes of any other shape are left to the ordered recognizers.
 */
declare function captionLabelRecognizer(name: string, context?: ModelLabelContext): ParsedModelLabel | undefined;
declare const DEFAULT_LABEL_RECOGNIZERS: readonly ModelLabelRecognizer[];
declare function parseModelLabel(name: string, recognizers?: readonly ModelLabelRecognizer[], context?: ModelLabelContext): ParsedModelLabel;
declare function keywordMultiplierRecognizer(text: string): ParsedMultiplier | undefined;
declare function bareMultiplierRecognizer(text: string): ParsedMultiplier | undefined;
declare const DEFAULT_MULTIPLIER_RECOGNIZERS: readonly MultiplierRecognizer[];
declare function parseMultiplierFromText(text: string | undefined, recognizers?: readonly MultiplierRecognizer[]): ParsedMultiplier | undefined;
declare function parseModelMultiplier(source: MultiplierSource, recognizers?: readonly MultiplierRecognizer[]): ParsedMultiplier | undefined;
declare function normalizeModelMergeKey(baseName: string): string;
declare function resolveBadgeText(text: string | Record<string, string>, isZh: boolean): string;
declare function mergeCatalogModels<P extends CatalogProviderLike>(providers: readonly P[], options?: MergeCatalogModelsOptions<P>): readonly MergedModelGroup<P>[];
//#endregion
//#region src/utils/model-metadata.d.ts
/** Normalized friendly display name and family group for a model ID. */
interface ModelMetadataEntry {
  /** Human-friendly display name (e.g. `'DeepSeek V4.1 Flash'`). */
  readonly name: string;
  /** Canonical model family group (e.g. `'DeepSeek'`, `'Anthropic'`, or `'Others'`). */
  readonly group: string;
}
/** Lookup dictionary mapping normalized model keys to display metadata. */
type ModelMetadataTable = Readonly<Record<string, ModelMetadataEntry>>;
/** Display resolution result produced by `resolveModelDisplay`. */
interface ResolvedModelDisplay {
  /** Final human-readable model display name. */
  readonly displayName: string;
  /** Family group heading for `01-model-list` (`'Others'` when unknown). */
  readonly group: string;
  /** Resolution tier that produced `displayName`. */
  readonly source: 'pi-ai' | 'parsed' | 'raw';
}
declare const OTHER_MODEL_GROUP = "Others";
interface BuiltinModelSourceItem {
  readonly id: string;
  readonly name?: string;
  readonly provider?: string;
}
declare const MODEL_GROUP_ORDER: readonly string[];
declare function inferModelGroupFromId(id: string): string | undefined;
/** Build a lookup table of friendly model names and family groups from provider model lists. */
declare function buildModelMetadataTable(providers: readonly {
  readonly id: string;
  readonly models: readonly BuiltinModelSourceItem[];
}[]): Record<string, ModelMetadataEntry>;
/** Look up model metadata using exact, bare, compact, and undated candidate IDs. */
declare function lookupModelMetadata(table: ModelMetadataTable | undefined, candidates: readonly (string | undefined)[]): ModelMetadataEntry | undefined;
/** Convert a raw hyphenated or vendor-prefixed model ID into a readable fallback label (`grok-4-20-reasoning` -> `Grok 4 20 Reasoning`). */
declare function formatFallbackModelId(rawId: string): string;
/** Resolve display name and family group following `pi-ai > parsed name > formatted ID` fallback order, inferring known families from model IDs when `pi-ai` has no entry. */
declare function resolveModelDisplay({ metadata, candidateIds, parsedName, fallbackId }: {
  readonly metadata?: ModelMetadataTable;
  readonly candidateIds: readonly (string | undefined)[];
  readonly parsedName?: string;
  readonly fallbackId: string;
}): ResolvedModelDisplay;
/** Build a canonical merge key from family group and display name so aliases (`deepseek-flash`, `DeepSeek-V4.1-Flash`, `DeepSeek V4.1 Flash`) merge into one row. */
declare function canonicalModelMergeKey(group: string, displayName: string): string;
/** Compare two family group names with known families first and `'Others'` always last. */
declare function compareModelGroups(left: string, right: string): number;
//#endregion
//#region src/client/host-model.d.ts
/** Selected provider, model identifier, and optional reasoning effort level. */
interface ModelSelectionValue {
  /** Provider identifier (e.g. `'deepseek-official'`). */
  readonly provider: string;
  /** Model identifier within the provider. */
  readonly model: string;
  readonly group?: string;
  /** Optional reasoning effort level identifier. */
  readonly reasoningEffort?: string;
}
/** Provider load failure entry returned by a model catalog. */
interface ModelCatalogFailureLike {
  /** Provider identifier that failed to load. */
  readonly id: string;
  /** Display name of the provider. */
  readonly name: string;
  /** Human-readable error message. */
  readonly message: string;
}
/** Structural model catalog accepted by `<ModelSelect />`. */
interface ModelCatalogLike {
  /** Optional host default selection. */
  readonly default?: ModelSelectionValue;
  /** Optional list of routable provider IDs. */
  readonly routableProviders?: readonly string[];
  /** Available provider groups and their models. */
  readonly groups: readonly CatalogProviderLike[];
  /** Partial provider fetch failures, if any. */
  readonly failures: readonly ModelCatalogFailureLike[];
}
declare const EMPTY_CATALOG: ModelCatalogLike;
/** Refresh the cached DSH host model catalog and optionally the host default selection. */
declare function refreshHostModelData(includeDefault: boolean): Promise<void>;
/** Persist a new default model selection to the DSH host via `PATCH /api/unified-model/default`. */
declare function saveHostDefaultModel(selection: ModelSelectionValue): Promise<boolean>;
/** Fetch `@earendil-works/pi-ai` display-name and family-group metadata once from `/api/unified-model/metadata`. */
declare function refreshHostModelMetadata(): Promise<void>;
/** Subscribe to host-served `@earendil-works/pi-ai` display metadata when no custom table is passed. */
declare function useHostModelMetadata(enabled: boolean): ModelMetadataTable | undefined;
/** Subscribe to DSH host model catalog and default selection state. */
declare function useHostModelState(enabledCatalog: boolean, enabledDefault: boolean): {
  readonly catalog: ModelCatalogLike;
  readonly defaultSelection: ModelSelectionValue | null;
  readonly loading: boolean;
  readonly error: string | null;
  readonly saving: ModelSelectionValue | null;
  readonly reload: () => void;
  readonly saveDefault: (selection: ModelSelectionValue) => Promise<boolean>;
};
//#endregion
//#region src/client/locale.d.ts
type UnifiedLocale = 'zh' | 'en';
//#endregion
//#region src/utils/slider-config.d.ts
type ReasoningSliderVariant = 'compact' | 'block' | 'pill';
type ReasoningSliderDragMode = 'step' | 'smooth';
type ReasoningSliderThumbShape = 'rounded' | 'circle';
type ReasoningSliderThumbSize = 'standard' | 'large';
type ReasoningSliderTicksMode = 'auto' | 'always' | 'ends' | 'off';
type ReasoningSliderEffect = 'auto' | 'none' | 'flow' | 'dust' | 'gradient';
type ReasoningSliderTrailLength = 'short' | 'medium' | 'long';
/** Fine-grained visual and motion options for the reasoning effort slider effect. */
interface ReasoningSliderEffectOptions {
  /** 仅在最高档显示动效，默认关闭。 */
  readonly maxOnly?: boolean;
  /** Animation playback speed multiplier (`0.25` to `3`). Defaults to `1`. */
  readonly speed?: number;
  /** 密度粒子拖尾，默认开启。 */
  readonly trail?: boolean;
  /** 粒子尾迹长度，默认短。 */
  readonly trailLength?: ReasoningSliderTrailLength;
  /** Custom CSS color stops used when `effect` is `'gradient'`. */
  readonly gradientColors?: readonly string[];
  /** Reverse gradient animation direction. Defaults to `false`. */
  readonly gradientReverse?: boolean;
}
/** Configuration object for the optional inline reasoning effort slider. */
interface ReasoningSliderConfig {
  /** Toggle inline reasoning effort slider on or off. Defaults to `false`. */
  readonly enabled?: boolean;
  /** Track silhouette style (`'compact' | 'block' | 'pill'`). Defaults to `'compact'`. */
  readonly variant?: ReasoningSliderVariant;
  /** Pointer dragging feel (`'step'` snaps to stops, `'smooth'` follows pointer). Defaults to `'step'`. */
  readonly dragMode?: ReasoningSliderDragMode;
  /** 胶囊默认圆形，紧凑默认圆角方，块面固定圆角方。 */
  readonly thumbShape?: ReasoningSliderThumbShape;
  /** Slider thumb size preset (`'standard' | 'large'`). Defaults to `'standard'`. */
  readonly thumbSize?: ReasoningSliderThumbSize;
  /** Tick label visibility (`'auto' | 'always' | 'ends' | 'off'` or boolean). Defaults to `'auto'`. */
  readonly ticks?: boolean | ReasoningSliderTicksMode;
  /** 轨道动效，默认跟随外观。 */
  readonly effect?: ReasoningSliderEffect;
  /** Additional effect parameters (`maxOnly`, `speed`, `trail`, `gradientColors`). */
  readonly effectOptions?: ReasoningSliderEffectOptions;
  /** Close the menu immediately after committing an effort level. Defaults to `false`. */
  readonly closeOnCommit?: boolean;
  /** Debounce delay in milliseconds before committing keyboard arrow adjustments. Defaults to `200`. */
  readonly keyboardDebounceMs?: number;
}
/** Fully normalized reasoning slider configuration with all defaults applied. */
interface ResolvedReasoningSliderConfig {
  readonly enabled: boolean;
  readonly variant: ReasoningSliderVariant;
  readonly dragMode: ReasoningSliderDragMode;
  readonly thumbShape: ReasoningSliderThumbShape;
  readonly thumbSize: ReasoningSliderThumbSize;
  readonly ticks: ReasoningSliderTicksMode;
  readonly effect: Exclude<ReasoningSliderEffect, 'auto'>;
  readonly rawEffect: ReasoningSliderEffect;
  readonly effectOptions: {
    readonly maxOnly: boolean;
    readonly speed: number;
    readonly trail: boolean;
    readonly trailLength: ReasoningSliderTrailLength;
    readonly gradientColors: readonly string[];
    readonly gradientReverse: boolean;
  };
  readonly closeOnCommit: boolean;
  readonly keyboardDebounceMs: number;
}
declare const DEFAULT_GRADIENT_COLORS: readonly string[];
declare const DEFAULT_SLIDER_CONFIG: ReasoningSliderConfig;
/** Resolve and clamp a slider boolean/config override against a base configuration. */
declare function resolveSliderConfig(input: boolean | ReasoningSliderConfig | undefined, base?: ReasoningSliderConfig): ResolvedReasoningSliderConfig;
/** Convert a discrete effort index into a normalized `[0, 1]` track ratio. */
declare function ratioForIndex(index: number, count: number): number;
/** Snap a normalized `[0, 1]` track ratio to the nearest discrete effort index. */
declare function indexForRatio(ratio: number, count: number): number;
declare function shouldShowTickLabel(mode: ReasoningSliderTicksMode, index: number, count: number, _activeIndex: number, variant?: ReasoningSliderVariant): boolean;
//#endregion
//#region src/client/components/model-menu.d.ts
/** Official DSH Agent Teams switch state and callbacks rendered under the Group row. */
interface ModelSelectTeam {
  /** Current saved Team selection. */
  readonly enabled: boolean;
  /** Whether the switch refuses input, such as while a write is in flight. */
  readonly disabled?: boolean;
  /** Latest save failure, rendered under the switch. */
  readonly error?: string | null;
  /** Request one selection change; return `true` to close the menu after handling it outside. */
  readonly onToggle: (enabled: boolean) => boolean | void;
}
/** Visual border style for the `<ModelSelect />` trigger (`'ghost'` borderless by default, or `'outline'` bordered). */
type ModelSelectVariant = 'ghost' | 'outline';
/** Props for the unified model-first selector component `<ModelSelect />`. */
interface ModelMenuProps {
  /** Bind directly to the DSH host default model and catalog. Defaults to `false`. */
  readonly default?: boolean;
  /** Custom model catalog. Automatically loads from the DSH host when omitted. */
  readonly catalog?: ModelCatalogLike;
  /** Controlled current selection value (`null` when unset). */
  readonly value?: ModelSelectionValue | null;
  /** Selection currently being saved, shown with an inline ongoing indicator. */
  readonly pending?: ModelSelectionValue | null;
  /** Disable opening the menu and submitting changes. Defaults to `false`. */
  readonly disabled?: boolean;
  /** Show a loading state while fetching models. Defaults to `false`. */
  readonly loading?: boolean;
  /** Error message displayed inside the menu with a retry button. */
  readonly error?: string | null;
  /** Callback triggered when the user clicks retry on an error banner. */
  readonly onReload?: () => void;
  /** Callback invoked when a model, variant, or reasoning effort is committed. */
  readonly onChange?: (selection: ModelSelectionValue) => Promise<boolean> | boolean | void;
  /** Show the "Group" entry row in the root menu for direct variant/provider switching. Defaults to `true`. */
  readonly showGroup?: boolean;
  readonly extra?: readonly ReactNode[];
  /** Render the official DSH Agent Teams switch under the Group row when `team` state is supplied. Defaults to `false`. */
  readonly showTeam?: boolean;
  /** Official Agent Teams state and toggle callback; the switch renders only when supplied. */
  readonly team?: ModelSelectTeam;
  /** Render parsed bracket tags on the left of the trigger button. Defaults to `false`. */
  readonly showLabels?: boolean;
  readonly renderTag?: (tag: ModelVariantTag, providerId: string) => ReactNode;
  /** Render parsed billing multiplier as a toned capsule. Defaults to `true`. */
  readonly showRatio?: boolean;
  /** Optional display-name and family-group metadata table. Defaults to host `@earendil-works/pi-ai` metadata. */
  readonly metadata?: ModelMetadataTable;
  /** 默认模型模式下启用滑条和流光场，可传 false 关闭。 */
  readonly reasoningSlider?: boolean | ReasoningSliderConfig;
  /** Custom ordered recognizer chain for parsing variant labels from model names and provider descriptions. */
  readonly labelRecognizers?: readonly ModelLabelRecognizer[];
  /** Custom ordered recognizer chain for parsing billing multipliers. */
  readonly multiplierRecognizers?: readonly MultiplierRecognizer[];
  /** Visual trigger border style (`'ghost'` borderless by default, or `'outline'` with border). Defaults to `'ghost'`. */
  readonly variant?: ModelSelectVariant;
  /** Trigger button layout variant (`'button'` or `'composer'`). Defaults to `'button'`. */
  readonly triggerVariant?: 'button' | 'composer';
  /** UI locale (`'zh'`, `'en'`, or `'auto'`). Defaults to `'auto'`. */
  readonly locale?: UnifiedLocale | 'auto';
  /** Extra CSS class name for the root wrapper. */
  readonly className?: string;
}
//#endregion
//#region src/client/components/model-select.d.ts
interface ModelSelectProps extends ModelMenuProps {
  /** Bind the picker to this DSH session instead of writing the global default. */
  readonly session?: string;
}
declare function ModelSelect({ session, ...props }: ModelSelectProps): ReactNode;
//#endregion
//#region src/client/components/reasoning-slider.d.ts
interface ReasoningSliderOption {
  readonly key: string;
  readonly effort: string | undefined;
  readonly label: string;
}
declare function ReasoningSlider({ label, options, value, disabled, config, onCommit }: {
  label: string;
  options: readonly ReasoningSliderOption[];
  value: string | undefined;
  disabled?: boolean;
  config: ResolvedReasoningSliderConfig;
  onCommit: (effort: string | undefined) => void;
}): ReactNode;
//#endregion
//#region src/client/components/variant-badges.d.ts
/** Colored capsule displaying a parsed bracket variant tag. */
declare function VariantTagChip({ tag }: {
  tag: ModelVariantTag;
}): ReactNode;
/** Toned pill displaying a parsed billing multiplier (`<1` discount, `=1` neutral, `>1` surcharge). */
declare function MultiplierChip({ multiplier }: {
  multiplier: ParsedMultiplier;
}): ReactNode;
/** Variant row layout displaying tags, group or model display name, multiplier, and optional badge. */
declare function VariantRowContent({ renderTag, modelName, displayName, label, parsed, multiplier, badge, showLabels, showRatio, fallbackText }: {
  renderTag?: (tag: ModelVariantTag) => ReactNode;
  modelName: string;
  displayName?: string;
  label?: string;
  parsed: ParsedModelLabel;
  multiplier?: ParsedMultiplier;
  badge?: {
    text: string;
    tone: 'info' | 'success' | 'warning' | 'neutral';
  };
  showLabels?: boolean;
  showRatio?: boolean;
  fallbackText?: string;
}): ReactNode;
/** Compact trigger button content placing optional tags to the left of the display name and multiplier to the right. */
declare function TriggerModelContent({ renderTag, displayName, parsed, multiplier, badge, showLabels, showRatio }: {
  renderTag?: (tag: ModelVariantTag) => ReactNode;
  displayName?: string;
  parsed: ParsedModelLabel;
  multiplier?: ParsedMultiplier;
  badge?: {
    text: string;
    tone: 'info' | 'success' | 'warning' | 'neutral';
  };
  showLabels?: boolean;
  showRatio?: boolean;
}): ReactNode;
//#endregion
//#region src/client/config.d.ts
declare const config$1: {
  composer({ enable }: {
    enable: boolean;
  }): void;
};
//#endregion
//#region src/client/preferences.d.ts
/** Persisted user preferences for composer takeover and reasoning effort slider styling. */
interface UnifiedModelPreferences {
  readonly grouping: 'model' | 'provider';
  /** Replace the built-in DSH composer model picker when `true`. Defaults to `false`. */
  readonly takeoverComposer: boolean;
  /** Global reasoning effort slider defaults shared by the composer seat and settings preview. */
  readonly slider: ReasoningSliderConfig;
}
/** Read the current unified-model user preferences from memory/localStorage. */
declare function getPreferences(): UnifiedModelPreferences;
/** Persist and broadcast updated unified-model preferences. */
declare function setPreferences(next: UnifiedModelPreferences): void;
/** Update unified-model preferences using an immutable updater callback. */
declare function updatePreferences(updater: (current: UnifiedModelPreferences) => UnifiedModelPreferences): void;
/** Restore unified-model preferences back to their factory defaults. */
declare function resetPreferences(): void;
declare function subscribePreferences(listener: () => void): () => void;
/** React hook subscribing to unified-model preferences via `useSyncExternalStore`. */
declare function useUnifiedModelPreferences(): UnifiedModelPreferences;
//#endregion
//#region src/utils/effort-label.d.ts
/** Display locale for reasoning effort labels. */
type EffortLabelLocale = 'zh' | 'en';
/** Minimal reasoning effort shape needed to resolve its display label. */
interface ReasoningEffortLike {
  /** Effort identifier sent to the provider (`off`, `low`, `max`, ...). */
  readonly id: string;
  /** Provider-supplied display name, which may be an untranslated id. */
  readonly name: string;
}
/** Resolve the display label for one reasoning effort, mapping known provider levels (`off`, `minimal`, `low`, `medium`, `high`, `xhigh`, `max`) to the locale's canonical name and keeping unknown names as supplied. */
declare function resolveEffortLabel(effort: ReasoningEffortLike, locale: EffortLabelLocale): string;
//#endregion
export { type BuiltinModelSourceItem, type CatalogModelLike, type CatalogProviderLike, DEFAULT_GRADIENT_COLORS, DEFAULT_LABEL_RECOGNIZERS, DEFAULT_MULTIPLIER_RECOGNIZERS, DEFAULT_SLIDER_CONFIG, type DescriptionCaption, EMPTY_CATALOG, type EffortLabelLocale, ExtraMenu, type ExtraMenuItemProps, type ExtraMenuProps, MODEL_GROUP_ORDER, type MergeCatalogModelsOptions, type MergedModelGroup, type MergedProviderGroup, type ModelBadgeLike, type ModelCatalogFailureLike, type ModelCatalogLike, type ModelLabelContext, type ModelLabelRecognizer, type ModelMetadataEntry, type ModelMetadataTable, type ModelReasoningEffortLike, type ModelReasoningLike, ModelSelect, type ModelSelectProps, type ModelSelectTeam, type ModelSelectVariant, type ModelSelectionValue, type ModelVariantEntry, type ModelVariantTag, MultiplierChip, type MultiplierRecognizer, type MultiplierSource, type MultiplierTone, OTHER_MODEL_GROUP, type ParsedModelLabel, type ParsedMultiplier, type ProviderModelOf, type ReasoningEffortLike, ReasoningSlider, type ReasoningSliderConfig, type ReasoningSliderDragMode, type ReasoningSliderEffect, type ReasoningSliderEffectOptions, type ReasoningSliderOption, type ReasoningSliderThumbShape, type ReasoningSliderThumbSize, type ReasoningSliderTicksMode, type ReasoningSliderTrailLength, type ReasoningSliderVariant, type ResolvedModelDisplay, type ResolvedReasoningSliderConfig, TriggerModelContent, type UnifiedModelPreferences, VariantRowContent, VariantTagChip, atSeparatorLabelRecognizer, bareMultiplierRecognizer, buildModelMetadataTable, canonicalModelMergeKey, captionLabelRecognizer, compareModelGroups, config$1 as config, formatFallbackModelId, getPreferences, indexForRatio, inferModelGroupFromId, keywordMultiplierRecognizer, lookupModelMetadata, mergeCatalogModels, normalizeModelMergeKey, parseDescriptionCaption, parseModelLabel, parseModelMultiplier, parseMultiplierFromText, parseVariantTags, ratioForIndex, refreshHostModelData, refreshHostModelMetadata, resetPreferences, resolveBadgeText, resolveEffortLabel, resolveModelDisplay, resolveSliderConfig, saveHostDefaultModel, setPreferences, shouldShowTickLabel, subscribePreferences, tagHueFor, updatePreferences, useHostModelMetadata, useHostModelState, useUnifiedModelPreferences };