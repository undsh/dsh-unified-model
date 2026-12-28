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
- ✨ **Clean trigger layout**: The component supports optional tags in `[labels] Display Name [ratio] Effort`. See [Custom model tags](#custom-model-tags).
- ⚡ **Out-of-the-box default mode**: Works controlled or bound to the DSH default model via `<ModelSelect default />`.
- 🎚️ **Reasoning slider**: Default model mode enables the slider and flow field. Choose compact, block, or pill styling and flow, gradient, or density particles.
- 🔌 **Optional composer takeover**: Toggle it on the plugin details page (off by default).

## Preview

| Root Menu & Trigger | Model Search & Family Groups |
| --- | --- |
| ![Root Menu & Trigger](./docs/screenshots/root-menu.png) | ![Grouped Model List](./docs/screenshots/model-list.png) |

| Provider Groups & Tags | Compact Reasoning Slider with Flow Effect |
| --- | --- |
| ![Three tagged routes for the same model](./docs/screenshots/provider-list.png) | ![Compact slider showing all reasoning effort levels](./docs/screenshots/reasoning-slider.png) |

## Installation (User)

Requires DSH `>=0.4.0-rc.1 <0.5.0` (DSH 0.4.x); DSH 0.3.x is no longer supported.

Install `dsh-unified-model` in your DSH profile:

```bash
dsh plugin --profile web add dsh-unified-model
```

Enable the plugin on the Plugins page. To use the unified selector, open the plugin details and turn on **Take over composer model selector** under **Model selector**.

### Custom model tags

In DSH **Settings → Models**, find your custom provider. **Edit the model name on the right and leave the model ID on the left unchanged.** For example, with `gpt-6.3-astra` as the ID, enter one of these names:

| Model name | Tags | Group name |
| --- | --- | --- |
| `GPT 6.3 Astra @ [Personal]` | Personal | None |
| `xxxx @ [Budget][Backup]` | Budget, Backup | None |
| `GPT 6.3 Astra @ [Full][Official] Primary` | Full, Official | Primary |

Put a space on each side of `@`. Write each tag in square brackets `[]` with no spaces between tags. The trailing group name is optional. Tags and group names are display labels only; they do not change billing or routing.

Tags appear in the selector's **Group** row and provider list. The chat composer button hides tags by default. Developers can use `<ModelSelect showLabels />` to show them on the button.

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

### Let another plugin own the composer

If your plugin provides its own composer model picker, call `config.composer({ enable: false })` on the client. The unified selector immediately releases the composer and hides its takeover switch. Slider settings remain available. This applies only to the current page and does not change the user's preference. `enable: true` restores the switch and respects the saved preference.

```ts
import type { Context } from '@deepseek-ai/cordis'
import { config } from 'dsh-unified-model'

export function apply(ctx: Context) {
  ctx.effect(() => {
    config.composer({ enable: false })
    return () => config.composer({ enable: true })
  })
}
```

## Usage (`<ModelSelect />`)

### Extend the root menu

`extra` renders items in array order after Group and before Agent Teams and Effort. When Group is hidden, the items follow Model. Give each element a stable `key`. Use `role="menuitem"` on buttons to include them in arrow-key navigation.

```tsx
import { ModelSelect } from 'dsh-unified-model'

export function ExtendedPicker({ openSettings }: { openSettings: () => void }) {
  return (
    <ModelSelect
      default
      extra={[
        <button key="settings" type="button" role="menuitem" onClick={openSettings}>Model settings</button>,
      ]}
    />
  )
}
```

### Render a submenu in `extra`

Import `ExtraMenu` directly and mix it with ordinary React nodes. Both the left `label` and the right `value` accept `ReactNode`. Nest menus as needed. Pass `checked` to `ExtraMenu.Item` for a radio choice or omit it for an action. Both menus and individual items support `disabled`.

```tsx
import { ExtraMenu, ModelSelect } from 'dsh-unified-model'
import { useState } from 'react'

export function Picker({ sessionId }: { sessionId: string }) {
  const [mode, setMode] = useState('short')
  return (
    <ModelSelect
      session={sessionId}
      extra={[
        <ExtraMenu key="format" label={<strong>Response format</strong>}>
          <ExtraMenu label="Length" value={<span>{mode === 'short' ? 'Brief' : 'Detailed'}</span>}>
            <ExtraMenu.Item label="Brief" checked={mode === 'short'} onSelect={() => setMode('short')} />
            <ExtraMenu.Item label="Detailed" checked={mode === 'full'} onSelect={() => setMode('full')} />
          </ExtraMenu>
        </ExtraMenu>,
      ]}
    />
  )
}
```

The caller updates state and persists the choice. `onSelect` can return a Promise. Success closes the menu, `false` keeps it open, and throwing displays an error for retry. Esc, Left Arrow or Shift+Tab returns focus to the parent row one level at a time. Submenus never submit a model selection.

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

### Session mode

Pass the `sessionId` supplied by a DSH client slot to share the session's model directory, selection, and reasoning effort with `/model`. Changes affect only that session, never the global default. This works even when another plugin calls `config.composer({ enable: false })`.

```tsx
import { ModelSelect } from 'dsh-unified-model'

export function SessionPicker({ sessionId, locked }: { sessionId: string, locked: boolean }) {
  return <ModelSelect session={sessionId} disabled={locked} />
}
```

Session mode uses the composer layout, user slider preferences and the available Agent Teams switch by default. It supports `extra`. `session` takes precedence over `default`. Import the shared DSH module as described above. Missing or unsupported sessions render nothing instead of falling back to global settings.

For custom groups, pass a `catalog` with `billingGroup` entries and set `value.group` for the matching provider and model. The session owns the model and effort. A group-only change calls `onChange` without resetting effort. A model change calls `onChange` after the session selection succeeds. The caller owns group lookup and persistence.

### Default model mode

Pass `default` to read and update the DSH host default model directly without external state.

```tsx
import { ModelSelect } from 'dsh-unified-model'

export function DefaultModelPicker() {
  return <ModelSelect default />
}
```

### Reasoning effort slider

The inline `reasoningSlider` is adapted from [dsh-yet-another-slider-thingy](https://github.com/Traveritas/dsh-yet-another-slider-thingy) (MIT). It supports stepped or smooth dragging, with effects that scale with effort. The compact track keeps the pixel flow field and looping gradient. Only the density particles switch to a light sweep.

`<ModelSelect session={sessionId} />` and `<ModelSelect default />` show a compact flow slider for models with reasoning levels. Session mode respects saved slider preferences. Pass `reasoningSlider={false}` to disable it for one picker. Controlled selectors opt in explicitly.

```tsx
export function DefaultModelPicker() {
  return <ModelSelect default />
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
        effect: 'dust',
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

### `extra`

- **Type**: `readonly ReactNode[]`
- **Default**: `[]`

React nodes including nested `<ExtraMenu>` components, in order after Group and before Agent Teams and reasoning effort.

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
- **Default**: `{}`

The slider defaults to compact `flow` in session and default model modes. Session mode respects saved preferences. Controlled mode is opt-in.

### `renderTag`

- **Type**: `(tag: ModelVariantTag, providerId: string) => ReactNode`
- **Default**: `{}`

Render a variant tag for a provider. Return `undefined` to use the default tag chip.

### `session`

- **Type**: `string`
- **Default**: `undefined`

Bind the model and effort to a DSH session by ID. Takes precedence over `default` and never updates the global default.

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

Show Agent Teams. Enabled by default in session mode when the projection is available. Other modes require `team`.

### `team`

- **Type**: `ModelSelectTeam`
- **Default**: `{}`

Official Agent Teams state and toggle callback; the switch renders only when supplied.

### `triggerVariant`

- **Type**: `'button' | 'composer'`
- **Default**: `"button"`

Trigger button layout. Session mode defaults to `'composer'`; other modes default to `'button'`.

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
