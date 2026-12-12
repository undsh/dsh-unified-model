/** Default props schema for `<ModelSelect />`, consumed by `automd:jsdocs`. */
const MODEL_SELECT_DEFAULTS = {
  /**
   * Bind directly to the DSH host default model and catalog instead of managing selection externally.
   * @type {boolean}
   */
  default: false,

  /**
   * Bind the model and effort to a DSH session by ID. Takes precedence over `default` and never updates the global default.
   * @type {string}
   */
  session: { $schema: { default: undefined } },

  /**
   * Custom model catalog containing provider groups and optional failures. Automatically loads from the DSH host when omitted.
   * @type {ModelCatalogLike}
   */
  catalog: { $schema: { default: undefined } },

  /**
   * Controlled current model selection value (`null` when unset). Automatically synced with the host default when `default` is `true`.
   * @type {ModelSelectionValue | null}
   */
  value: null,

  /**
   * Pending model selection currently being persisted, used to render an inline loading indicator.
   * @type {ModelSelectionValue | null}
   */
  pending: null,

  /**
   * Disable trigger interaction and menu actions.
   * @type {boolean}
   */
  disabled: false,

  /**
   * Display a loading state while fetching the model catalog.
   * @type {boolean}
   */
  loading: false,

  /**
   * Error message shown inside the model list pane with a retry action.
   * @type {string | null}
   */
  error: null,

  /**
   * Callback invoked when the user clicks reload on an error or provider failure banner.
   * @type {() => void}
   */
  onReload: { $schema: { default: undefined } },

  /**
   * Callback invoked when the user commits a model, variant, or reasoning effort change. Return `false` to keep the menu open.
   * @type {(selection: ModelSelectionValue) => Promise<boolean> | boolean | void}
   */
  onChange: { $schema: { default: undefined } },

  /**
   * Show the "Group" entry row in the root menu for direct variant/provider switching.
   * @type {boolean}
   */
  showGroup: true,

  /**
   * React nodes including nested `<ExtraMenu>` components, in order after Group and before Agent Teams and reasoning effort.
   * @type {readonly ReactNode[]}
   */
  extra: [],

  /**
   * Show Agent Teams. Enabled by default in session mode when the projection is available. Other modes require `team`.
   * @type {boolean}
   */
  showTeam: false,

  /**
   * Official Agent Teams state and toggle callback; the switch renders only when supplied.
   * @type {ModelSelectTeam}
   */
  team: { $schema: { default: undefined } },

  /**
   * Show parsed bracket tags as colored capsules on the left side of the trigger button. Variant tags inside the dropdown are always shown.
   * @type {boolean}
   */
  showLabels: false,

  /**
   * Render a variant tag for a provider. Return `undefined` to use the default tag chip.
   * @type {(tag: ModelVariantTag, providerId: string) => ReactNode}
   */
  renderTag: { $schema: { default: undefined } },

  /**
   * Show parsed billing multiplier (`<1` discount green, `=1` neutral, `>1` surcharge amber) on the trigger and variant rows.
   * @type {boolean}
   */
  showRatio: true,

  /**
   * Custom display-name and family-group metadata table. Automatically fetched from `@earendil-works/pi-ai` via the host plugin when omitted.
   * @type {ModelMetadataTable}
   */
  metadata: { $schema: { default: undefined } },

  /**
   * The slider defaults to compact `flow` in session and default model modes. Session mode respects saved preferences. Controlled mode is opt-in.
   * @type {boolean | ReasoningSliderConfig}
   */
  reasoningSlider: { $schema: { default: undefined } },

  /**
   * Custom ordered recognizer chain for parsing model variant labels (`base @ [tag] group`), including provider-description captions such as `tag · group · 0.65x`.
   * @type {readonly ModelLabelRecognizer[]}
   */
  labelRecognizers: { $schema: { default: undefined } },

  /**
   * Custom ordered recognizer chain for parsing billing multipliers from descriptions or badges.
   * @type {readonly MultiplierRecognizer[]}
   */
  multiplierRecognizers: { $schema: { default: undefined } },

  /**
   * Visual trigger border style: `'ghost'` for borderless hover pill, or `'outline'` for bordered form controls.
   * @type {'ghost' | 'outline'}
   */
  variant: 'ghost' as const,

  /**
   * Trigger button layout. Session mode defaults to `'composer'`; other modes default to `'button'`.
   * @type {'button' | 'composer'}
   */
  triggerVariant: 'button' as const,

  /**
   * UI language override (`'zh'`, `'en'`, or `'auto'` to follow the document/browser locale).
   * @type {'zh' | 'en' | 'auto'}
   */
  locale: 'auto' as const,

  /**
   * Extra CSS class name applied to the root container element.
   * @type {string}
   */
  className: { $schema: { default: undefined } },
}

export default MODEL_SELECT_DEFAULTS
