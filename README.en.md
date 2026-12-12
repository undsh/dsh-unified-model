<div align="center">

# dsh-unified-model

[![npm version][npm-version-src]][npm-version-href]
[![npm downloads][npm-downloads-src]][npm-downloads-href]
[![bundle][bundle-src]][bundle-href]
[![JSDocs][jsdocs-src]][jsdocs-href]
[![License][license-src]][license-href]

[中文](./README.md) | English

A universal model-first selector plugin and reusable React component library for [DeepSeek Harness (DSH)](https://github.com/deepseek-ai/dsh) plugin developers.

</div>

## Features

- 🧭 **3-level navigation**: Root menu shows Model / Group / Effort and drills down on demand.
- 🗂️ **Friendly names & family grouping**: Resolves display names and families from `@earendil-works/pi-ai`.
- 🏷️ **Generic tag & multiplier parsing**: Parses `@ [tag] group`, `tag · group · ratio` captions, and billing multipliers with extensible recognizer chains.
- ✨ **Clean trigger layout**: Supports `[labels] Display Name [ratio] Effort`.
- ⚡ **Out-of-the-box default mode**: Works controlled or bound to the DSH default model via `<ModelSelect default />`.
- 🎚️ **Optional reasoning slider**: Off by default; supports compact / block / pill styles and flow / gradient effects (max level by default).
- 🔌 **Optional composer takeover**: Toggle it in Settings → Model selector or the plugin page (off by default).

## Preview

| Root Menu & Trigger | Grouped Model List |
| --- | --- |
| ![Root Menu & Trigger](./docs/screenshots/root-menu.png) | ![Grouped Model List](./docs/screenshots/model-list.png) |

| Provider Groups, Tags & Multipliers | Inline Reasoning Effort Slider |
| --- | --- |
| ![Provider Groups, Tags & Multipliers](./docs/screenshots/provider-list.png) | ![Inline Reasoning Effort Slider](./docs/screenshots/reasoning-slider.png) |

## Installation (User)

Install `dsh-unified-model` in your DSH profile:

```bash
dsh plugin --profile web add dsh-unified-model
```

Enable it under Settings → Plugins. Then turn on composer takeover in Settings → Model selector (or the plugin's own settings page) if desired.

## Integration (Lib)

For DSH plugin developers: install the packages and register `dsh-unified-model` alongside `dsh-taiwind` in `cordis.patch.yml` so host metadata routes and styles are loaded, then import `<ModelSelect />` directly in your client UI.

```bash
pnpm add dsh-unified-model dsh-taiwind
```

Add to your plugin's `cordis.patch.yml`:

```yaml
- insert:
    - id: your-plugin-id
      name: your-plugin-id
    - id: dsh-unified-model
      name: dsh-unified-model
    - id: dsh-taiwind
      name: dsh-taiwind
```

Declare `dsh-unified-model` in `dsh.client.inject` in your `package.json` and mark it external in your bundler config (do not inline it — DSH resolves it directly from the shared client module table):

```json
{
  "dsh": {
    "client": {
      "inject": ["dsh-unified-model"]
    }
  }
}
```

## Usage (`<ModelSelect />`)

### Controlled mode

Manage selection state externally via `value` and `onChange` — ideal for multi-agent settings or form fields. Pass `catalog` explicitly or omit it to reuse the DSH host catalog automatically.

```tsx
import { ModelSelect } from 'dsh-unified-model'

export function RoleModelPicker({ catalog, value, onChange }) {
  return (
    <ModelSelect
      catalog={catalog}
      value={value}
      onChange={onChange}
    />
  )
}
```

### Default model mode

Pass `default` to read and update the DSH host default model directly without external state.

```tsx
import { ModelSelect } from 'dsh-unified-model'

export function DefaultModelPicker() {
  return <ModelSelect default />
}
```

### Reasoning effort slider

The optional inline `reasoningSlider` is adapted and simplified from [dsh-yet-another-slider-thingy](https://github.com/Traveritas/dsh-yet-another-slider-thingy) (MIT), keeping compact / block / pill styles, stepped / smooth drag, tick labels, and flow / gradient effects aligned with DSH's native light and dark themes.

```tsx
export function DefaultModelPicker() {
  return <ModelSelect default reasoningSlider />
}

// Custom reasoning effort slider options
export function StyledModelPicker({ value, onChange }) {
  return (
    <ModelSelect
      value={value}
      onChange={onChange}
      reasoningSlider={{
        variant: 'pill',
        dragMode: 'smooth',
        thumbShape: 'circle',
        thumbSize: 'standard',
        ticks: 'auto',
        effect: 'flow',
        closeOnCommit: false,
      }}
    />
  )
}
```

## Props

<details>
<summary>View full Props reference</summary>

<!-- automd:jsdocs src="./src/utils/model-select-props.ts" headingLevel=2 -->

### `catalog`

- **Type**: `ModelCatalogLike`
- **Default**: `{}`

Custom model catalog containing provider groups and optional failures. Automatically loads from the DSH host when omitted.

### `className`

- **Type**: `string`
- **Default**: `undefined`

Extra CSS class name applied to the root container element.

### `default`

- **Type**: `boolean`
- **Default**: `false`

Bind directly to the DSH host default model and catalog instead of managing selection externally.

### `disabled`

- **Type**: `boolean`
- **Default**: `false`

Disable trigger interaction and menu actions.

### `error`

- **Type**: `string | null`
- **Default**: `null`

Error message shown inside the model list pane with a retry action.

### `labelRecognizers`

- **Type**: `readonly ModelLabelRecognizer[]`
- **Default**: `{}`

Custom ordered recognizer chain for parsing model variant labels (`base @ [tag] group`), including provider-description captions such as `tag · group · 0.65x`.

### `loading`

- **Type**: `boolean`
- **Default**: `false`

Display a loading state while fetching the model catalog.

### `locale`

- **Type**: `'zh' | 'en' | 'auto'`
- **Default**: `"auto"`

UI language override (`'zh'`, `'en'`, or `'auto'` to follow the document/browser locale).

### `metadata`

- **Type**: `ModelMetadataTable`
- **Default**: `{}`

Custom display-name and family-group metadata table. Automatically fetched from `@earendil-works/pi-ai` via the host plugin when omitted.

### `multiplierRecognizers`

- **Type**: `readonly MultiplierRecognizer[]`
- **Default**: `{}`

Custom ordered recognizer chain for parsing billing multipliers from descriptions or badges.

### `onChange`

- **Type**: `(selection: ModelSelectionValue) => Promise<boolean> | boolean | void`
- **Default**: `{}`

Callback invoked when the user commits a model, variant, or reasoning effort change. Return `false` to keep the menu open.

### `onReload`

- **Type**: `() => void`
- **Default**: `{}`

Callback invoked when the user clicks reload on an error or provider failure banner.

### `pending`

- **Type**: `ModelSelectionValue | null`
- **Default**: `null`

Pending model selection currently being persisted, used to render an inline loading indicator.

### `reasoningSlider`

- **Type**: `boolean | ReasoningSliderConfig`
- **Default**: `false`

Enable and configure the inline reasoning effort slider (`compact` / `block` / `pill`, drag mode, ticks, and `flow` / `gradient` effects).

### `showGroup`

- **Type**: `boolean`
- **Default**: `true`

Show the "Group" entry row in the root menu for direct variant/provider switching.

### `showLabels`

- **Type**: `boolean`
- **Default**: `false`

Show parsed bracket tags as colored capsules on the left side of the trigger button. Variant tags inside the dropdown are always shown.

### `showRatio`

- **Type**: `boolean`
- **Default**: `true`

Show parsed billing multiplier (`<1` discount green, `=1` neutral, `>1` surcharge amber) on the trigger and variant rows.

### `showTeam`

- **Type**: `boolean`
- **Default**: `false`

Render the official DSH Agent Teams switch under the Group row when `team` state is supplied. Hosts without the Agent Teams projection keep the row hidden.

### `team`

- **Type**: `ModelSelectTeam`
- **Default**: `{}`

Official Agent Teams state and toggle callback; the switch renders only when supplied.

### `triggerVariant`

- **Type**: `'button' | 'composer'`
- **Default**: `"button"`

Trigger button layout variant: `'button'` for forms and settings, or `'composer'` for the conversation input bar.

### `value`

- **Type**: `ModelSelectionValue | null`
- **Default**: `null`

Controlled current model selection value (`null` when unset). Automatically synced with the host default when `default` is `true`.

### `variant`

- **Type**: `'ghost' | 'outline'`
- **Default**: `"ghost"`

Visual trigger border style: `'ghost'` for borderless hover pill, or `'outline'` for bordered form controls.

<!-- /automd -->

</details>

## Contribution

```bash
pnpm install --frozen-lockfile
pnpm run lint --fix
pnpm run typecheck
pnpm run test -- --run
pnpm run build
```

## License

Published under the [MIT](./LICENSE.md) license.

<!-- Badges -->

[npm-version-src]: https://img.shields.io/npm/v/dsh-unified-model?style=flat&colorA=080f12&colorB=1fa669
[npm-version-href]: https://npmjs.com/package/dsh-unified-model
[npm-downloads-src]: https://img.shields.io/npm/dm/dsh-unified-model?style=flat&colorA=080f12&colorB=1fa669
[npm-downloads-href]: https://npmjs.com/package/dsh-unified-model
[bundle-src]: https://img.shields.io/bundlephobia/minzip/dsh-unified-model?style=flat&colorA=080f12&colorB=1fa669&label=minzip
[bundle-href]: https://bundlephobia.com/result?p=dsh-unified-model
[license-src]: https://img.shields.io/github/license/undsh/dsh-unified-model.svg?style=flat&colorA=080f12&colorB=1fa669
[license-href]: https://github.com/undsh/dsh-unified-model/blob/main/LICENSE.md
[jsdocs-src]: https://img.shields.io/badge/jsdocs-reference-080f12?style=flat&colorA=080f12&colorB=1fa669
[jsdocs-href]: https://www.jsdocs.io/package/dsh-unified-model
