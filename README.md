<div align="center">

# dsh-unified-model

[![npm version][npm-version-src]][npm-version-href]
[![npm downloads][npm-downloads-src]][npm-downloads-href]
[![bundle][bundle-src]][bundle-href]
[![JSDocs][jsdocs-src]][jsdocs-href]
[![License][license-src]][license-href]

中文 | [English](./README.en.md)

为 [DeepSeek Harness (DSH)](https://github.com/deepseek-ai/dsh) 打造的通用「模型优先」选择器插件与可用于插件开发者复用 React 组件库。

</div>

## 特性

- 🧭 **三级清晰交互**：一级菜单展示「模型 / 分组 / 推理等级」，按需下钻确认。
- 🗂️ **友好名称与家族分组**：优先读取 `@earendil-works/pi-ai` 名称与分组。
- 🏷️ **通用标签与倍率解析**：自动解析 `@ [标签] 分组名`、描述中的 `标签 · 分组 · 倍率`，支持自定义识别器链。
- ✨ **精炼触发器排版**：组件可选显示标签，支持 `[标签] 模型名 [倍率] 推理等级`。标签写法见[自定义模型标签](#自定义模型标签)。
- ⚡ **开箱即用默认模式**：支持受控模式，也支持 `<ModelSelect default />` 直接读写 DSH 默认模型。
- 🎚️ **思考强度滑块**：模式默认开启滑块和流光场，支持紧凑 / 块面 / 胶囊样式，以及渐变和密度粒子。
- 🔌 **可选输入栏接管**：在插件详情页中开启，默认关闭。

## 预览

| 一级菜单与触发器 | 模型搜索与家族分组 |
| --- | --- |
| ![一级菜单与触发器](./docs/screenshots/root-menu.png) | ![模型列表](./docs/screenshots/model-list.png) |

| 渠道分组与标签 | 紧凑式思考强度滑块（流光场） |
| --- | --- |
| ![同一模型的三种渠道选择及其标签](./docs/screenshots/provider-list.png) | ![显示全部推理档位的紧凑式滑块](./docs/screenshots/reasoning-slider.png) |

## 安装（User）

需要 DSH `>=0.4.0-rc.1 <0.5.0`（DSH 0.4.x）；DSH 0.3.x 不再受支持。

在官方插件中安装 dsh-unified-model 插件。

```bash
dsh plugin --profile web add dsh-unified-model
```

在「插件」页启用插件后，可在插件详情页的「模型选择器」中打开「接管主对话模型选择器」。

### 自定义模型标签

在 DSH「设置 → 模型」中找到自定义供应商，**只改右侧的模型名称，左侧的模型 ID 保持不变**。例如，ID 为 `gpt-6.3-astra` 时，名称可以这样填：

| 模型名称 | 标签 | 分组名 |
| --- | --- | --- |
| `GPT 6.3 Astra @ [自用]` | 自用 | 无 |
| `xxxx @ [低价][备用]` | 低价、备用 | 无 |
| `GPT 6.3 Astra @ [满血][官Key] 主力线路` | 满血、官Key | 主力线路 |

`@` 两侧各留一个空格，标签用英文方括号 `[]`，多个标签紧挨着写。最后的分组名可省略。标签和分组名只用于展示，不会改变实际计费或路由。

在选择器的「分组」和供应商列表中查看标签。主对话输入栏的模型按钮默认不显示标签；开发者可用 `<ModelSelect showLabels />` 在按钮上显示标签。

## 集成（Lib）

面向 DSH 插件开发者：安装依赖并在 `cordis.patch.yml` 中声明 `dsh-unified-model` 与 `dsh-taiwind`，即可复用宿主模型元数据接口与样式，在客户端直接引入 `<ModelSelect />`。

```bash
pnpm add dsh-unified-model dsh-taiwind
```

在插件的 `cordis.patch.yml` 中引入：

```yaml
- insert:
    - id: your-plugin-id
      name: your-plugin-id
    - id: dsh-unified-model
      name: dsh-unified-model
    - id: dsh-taiwind
      name: dsh-taiwind
```

在插件的 `package.json` 中声明 `dsh.client.inject` 并在打包配置中将 `dsh-unified-model` 设为 external（无需内联打包，运行时直接复用 DSH 模块表）：

```json
{
  "dsh": {
    "client": {
      "inject": ["dsh-unified-model"]
    }
  }
}
```

### 由其他插件接管输入栏

如果你的插件自行替换主对话模型选择器，在客户端调用 `config.composer({ enable: false })`。统一模型选择器会立即让出输入栏并隐藏接管开关，滑块设置仍可用。此配置仅在当前页面生效，不修改用户偏好。`enable: true` 恢复开关，是否接管仍取决于用户设置。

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

## 使用 `<ModelSelect />`

### 在一级菜单插入内容

`extra` 按数组顺序渲染在「分组」之后、「智能体团队协作」和「推理等级」之前。隐藏分组时，内容紧跟「模型」。为每个元素指定稳定的 `key`；按钮使用 `role="menuitem"` 即可参与菜单方向键导航。

```tsx
import { ModelSelect } from 'dsh-unified-model'

export function ExtendedPicker({ openSettings }: { openSettings: () => void }) {
  return (
    <ModelSelect
      default
      extra={[
        <button key="settings" type="button" role="menuitem" onClick={openSettings}>模型设置</button>,
      ]}
    />
  )
}
```

### 在 `extra` 中渲染子菜单

从包中直接导入 `ExtraMenu`，与其他 React 节点混用。`label` 和 `value` 都接受 `ReactNode`，分别用于左侧标题和右侧内容。子菜单可以继续嵌套，`ExtraMenu.Item` 用 `checked` 表示选中状态，不传则是普通操作。菜单和选项都可以单独设置 `disabled`。

```tsx
import { ExtraMenu, ModelSelect } from 'dsh-unified-model'
import { useState } from 'react'

export function Picker({ sessionId }: { sessionId: string }) {
  const [mode, setMode] = useState('short')
  return (
    <ModelSelect
      session={sessionId}
      extra={[
        <ExtraMenu key="format" label={<strong>回答格式</strong>}>
          <ExtraMenu label="篇幅" value={<span>{mode === 'short' ? '精简' : '详细'}</span>}>
            <ExtraMenu.Item label="精简" checked={mode === 'short'} onSelect={() => setMode('short')} />
            <ExtraMenu.Item label="详细" checked={mode === 'full'} onSelect={() => setMode('full')} />
          </ExtraMenu>
        </ExtraMenu>,
      ]}
    />
  )
}
```

调用方负责更新状态和保存数据。`onSelect` 可返回 Promise；成功后关闭菜单，返回 `false` 时保持打开，抛错时显示错误并允许重试。按 Esc、左方向键或 Shift+Tab 逐级返回原来的菜单行。子菜单操作不会提交模型选择。

### 受控模式

由调用方自行管理选中状态，适用于多角色配置、任务参数表单等场景；`catalog` 可显式传入，省略时自动读取 DSH 宿主模型目录。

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

### 会话模式

在 DSH 客户端传入插槽提供的 `sessionId`，组件会跟随该会话的模型目录和推理等级，复用 `/model` 的选择状态。切换模型只写入该会话，不会改全局默认值。即使通过 `config.composer({ enable: false })` 让出了输入栏，其他插件仍可使用此模式。

```tsx
import { ModelSelect } from 'dsh-unified-model'

export function SessionPicker({ sessionId, locked }: { sessionId: string, locked: boolean }) {
  return <ModelSelect session={sessionId} disabled={locked} />
}
```

会话模式默认使用输入栏布局、用户的滑块偏好和可用的智能体团队开关，支持 `extra`。`session` 优先于 `default`。请按上方集成说明从 DSH 共享模块导入；没有对应会话或会话不支持选择时不渲染，不会回退到全局设置。

需要自定义分组时，调用方可用 `catalog` 提供带 `billingGroup` 的目录，并用 `value.group` 标记当前供应商和模型的分组。模型和推理等级以会话为准。仅切换分组时只调用 `onChange`，不重置推理等级；切换模型时先保存会话模型，成功后再调用 `onChange`。分组的读取和保存由调用方负责。

### 默认模型模式

传入 `default` 即可直接读写 DSH 宿主全局默认模型，无需维护外部状态。

```tsx
import { ModelSelect } from 'dsh-unified-model'

export function DefaultModelPicker() {
  return <ModelSelect default />
}
```

### 思考强度滑块

内联滑块 `reasoningSlider` 改编自 [dsh-yet-another-slider-thingy](https://github.com/Traveritas/dsh-yet-another-slider-thingy)（MIT），支持逐档或平滑拖动，动效强度随档位变化。紧凑模式保留像素流光场和循环渐变，仅将密度粒子替换为扫光。

`<ModelSelect session={sessionId} />` 和 `<ModelSelect default />` 在模型支持推理档位时默认显示紧凑流光滑块。会话模式尊重已保存的滑块设置，传入 `reasoningSlider={false}` 可单独关闭。受控模式需显式开启。

```tsx
export function DefaultModelPicker() {
  return <ModelSelect default />
}

// 自定义思考强度滑块样式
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
<summary>查看完整 Props 文档</summary>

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
