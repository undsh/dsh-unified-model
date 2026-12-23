import type { ReactNode } from 'react'
import type { ReasoningSliderOption } from '@/client/components/reasoning-slider'
import type { UnifiedLocaleKey } from '@/client/locale'
import type { UnifiedModelPreferences } from '@/client/preferences'
import type {
  ReasoningSliderConfig,
  ReasoningSliderDragMode,
  ReasoningSliderEffect,
  ReasoningSliderThumbShape,
  ReasoningSliderThumbSize,
  ReasoningSliderTicksMode,
  ReasoningSliderTrailLength,
  ReasoningSliderVariant,
} from '@/utils/slider-config'
import { Button, Switch } from '@deepseek-ai/dsh-client-ui-primitives'
import { useState } from 'react'
import { ReasoningSlider } from '@/client/components/reasoning-slider'
import { detectLocale, translate } from '@/client/locale'
import { DEFAULT_PREFERENCES, resetPreferences, updatePreferences, useUnifiedModelPreferences } from '@/client/preferences'
import { resolveEffortLabel } from '@/utils/effort-label'
import { resolveSliderConfig } from '@/utils/slider-config'

const PREVIEW_OPTIONS: readonly ReasoningSliderOption[] = [
  { key: 'low', effort: 'low', label: 'Low' },
  { key: 'medium', effort: 'medium', label: 'Medium' },
  { key: 'high', effort: 'high', label: 'High' },
  { key: 'xhigh', effort: 'xhigh', label: 'XHigh' },
]

function ChoicePills<T extends string | number>({
  value,
  options,
  onChange,
}: {
  value: T
  options: readonly { readonly value: T, readonly label: string }[]
  onChange: (next: T) => void
}): ReactNode {
  return (
    <div className="flex flex-wrap items-center justify-end gap-1">
      {options.map((option) => {
        const active = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs leading-4 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-(--dsw-alias-state-business-primary) ${active ? 'border-(--dsw-alias-state-business-primary) bg-(--dsw-alias-interactive-bg-hover) font-medium text-(--dsw-alias-label-primary)' : 'border-(--dsw-alias-border-l3) bg-transparent text-(--dsw-alias-label-secondary) hover:bg-(--dsw-alias-interactive-bg-hover)'}`}
            onClick={() => { onChange(option.value) }}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

export function UnifiedModelSettingsSection({ composerEnabled }: { composerEnabled: boolean }): ReactNode {
  const locale = detectLocale('auto')
  const t = (key: UnifiedLocaleKey): string => translate(locale, key)
  const prefs = useUnifiedModelPreferences()
  const resolved = resolveSliderConfig(prefs.slider)
  const [previewEffort, setPreviewEffort] = useState<string | undefined>('xhigh')

  const reset = (): void => {
    if (composerEnabled)
      resetPreferences()
    else
      updatePreferences(current => ({ ...DEFAULT_PREFERENCES, takeoverComposer: current.takeoverComposer }))
  }

  const patchSlider = (patch: Partial<ReasoningSliderConfig>): void => {
    updatePreferences(current => ({
      ...current,
      slider: {
        ...current.slider,
        ...patch,
      },
    }))
  }

  const patchEffectOptions = (patch: NonNullable<ReasoningSliderConfig['effectOptions']>): void => {
    updatePreferences(current => ({
      ...current,
      slider: {
        ...current.slider,
        effectOptions: {
          ...current.slider.effectOptions,
          ...patch,
        },
      },
    }))
  }

  return (
    <section className="flex min-w-0 flex-col gap-5 pb-6 text-[13px] leading-5 text-(--dsw-alias-label-primary)">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <h3 className="m-0 text-sm font-medium text-(--dsw-alias-label-primary)">
          {t('settingsSectionLabel')}
        </h3>
        <Button type="button" size="sm" variant="ghost" onClick={reset}>
          {t('settingsReset')}
        </Button>
      </header>

      <div className="overflow-hidden rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)">
        {composerEnabled && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-(--dsw-alias-border-l3) px-4 py-3.5">
            <div className="min-w-48 flex-1">
              <div className="text-[13px] leading-5 font-medium">{t('settingsTakeover')}</div>
              <p className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('settingsTakeoverHelp')}</p>
            </div>
            <Switch
              checked={prefs.takeoverComposer}
              label={t('settingsTakeover')}
              onChange={(checked) => {
                updatePreferences(current => ({ ...current, takeoverComposer: checked }))
              }}
            />
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-(--dsw-alias-border-l3) px-4 py-3.5" role="group" aria-label={t('settingsGrouping')}>
          <span className="text-[13px] leading-5 font-medium">{t('settingsGrouping')}</span>
          <ChoicePills<UnifiedModelPreferences['grouping']>
            value={prefs.grouping}
            options={[
              { value: 'model', label: t('menuModel') },
              { value: 'provider', label: t('menuProvider') },
            ]}
            onChange={grouping => updatePreferences(current => ({ ...current, grouping }))}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
          <div className="min-w-48 flex-1">
            <div className="text-[13px] leading-5 font-medium">{t('settingsSliderEnabled')}</div>
            <p className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('settingsSliderEnabledHelp')}</p>
          </div>
          <Switch
            checked={resolved.enabled}
            label={t('settingsSliderEnabled')}
            onChange={(checked) => { patchSlider({ enabled: checked }) }}
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <span className="text-xs font-medium text-(--dsw-alias-label-secondary)">{t('settingsSliderVariant')}</span>
          <ChoicePills<ReasoningSliderVariant>
            value={resolved.variant}
            options={[
              { value: 'compact', label: t('settingsVariantCompact') },
              { value: 'block', label: t('settingsVariantBlock') },
              { value: 'pill', label: t('settingsVariantPill') },
            ]}
            onChange={variant => patchSlider({ variant })}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-(--dsw-alias-border-l3) px-4 py-3">
          <span className="text-xs font-medium text-(--dsw-alias-label-secondary)">{t('settingsDragMode')}</span>
          <ChoicePills<ReasoningSliderDragMode>
            value={resolved.dragMode}
            options={[
              { value: 'step', label: t('settingsDragStep') },
              { value: 'smooth', label: t('settingsDragSmooth') },
            ]}
            onChange={dragMode => patchSlider({ dragMode })}
          />
        </div>

        {resolved.variant !== 'block' && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-(--dsw-alias-border-l3) px-4 py-3">
            <span className="text-xs font-medium text-(--dsw-alias-label-secondary)">{t('settingsThumbShape')}</span>
            <ChoicePills<ReasoningSliderThumbShape>
              value={resolved.thumbShape}
              options={[
                { value: 'circle', label: t('settingsThumbCircle') },
                { value: 'rounded', label: t('settingsThumbRounded') },
              ]}
              onChange={thumbShape => patchSlider({ thumbShape })}
            />
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-(--dsw-alias-border-l3) px-4 py-3">
          <span className="text-xs font-medium text-(--dsw-alias-label-secondary)">{t('settingsThumbSize')}</span>
          <ChoicePills<ReasoningSliderThumbSize>
            value={resolved.thumbSize}
            options={[
              { value: 'standard', label: t('settingsSizeStandard') },
              { value: 'large', label: t('settingsSizeLarge') },
            ]}
            onChange={thumbSize => patchSlider({ thumbSize })}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-(--dsw-alias-border-l3) px-4 py-3">
          <span className="text-xs font-medium text-(--dsw-alias-label-secondary)">{t('settingsTicks')}</span>
          <ChoicePills<ReasoningSliderTicksMode>
            value={resolved.ticks}
            options={[
              { value: 'auto', label: t('settingsTicksAuto') },
              { value: 'always', label: t('settingsTicksAlways') },
              { value: 'ends', label: t('settingsTicksEnds') },
              { value: 'off', label: t('settingsTicksOff') },
            ]}
            onChange={ticks => patchSlider({ ticks })}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-(--dsw-alias-border-l3) px-4 py-3">
          <span className="text-xs font-medium text-(--dsw-alias-label-secondary)">{t('settingsEffect')}</span>
          <ChoicePills<ReasoningSliderEffect>
            value={resolved.rawEffect}
            options={[
              { value: 'auto', label: t('settingsEffectAuto') },
              { value: 'none', label: t('settingsEffectNone') },
              { value: 'flow', label: t('settingsEffectFlow') },
              { value: 'dust', label: t('settingsEffectDust') },
              { value: 'gradient', label: t('settingsEffectGradient') },
            ]}
            onChange={effect => patchSlider({ effect })}
          />
          {resolved.rawEffect === 'dust' && resolved.variant === 'compact' && (
            <p className="m-0 w-full text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('settingsEffectDustCompactHelp')}</p>
          )}
        </div>

        {resolved.effect !== 'none' && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-(--dsw-alias-border-l3) px-4 py-3">
              <span className="text-xs font-medium text-(--dsw-alias-label-secondary)">{t('settingsEffectMaxOnly')}</span>
              <Switch
                checked={resolved.effectOptions.maxOnly}
                label={t('settingsEffectMaxOnly')}
                onChange={maxOnly => patchEffectOptions({ maxOnly })}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-(--dsw-alias-border-l3) px-4 py-3">
              <span className="text-xs font-medium text-(--dsw-alias-label-secondary)">{t('settingsEffectSpeed')}</span>
              <ChoicePills<number>
                value={resolved.effectOptions.speed}
                options={[
                  { value: 0.7, label: t('settingsSpeedSlow') },
                  { value: 1, label: t('settingsSpeedNormal') },
                  { value: 1.4, label: t('settingsSpeedFast') },
                ]}
                onChange={speed => patchEffectOptions({ speed })}
              />
            </div>
          </>
        )}

        {resolved.effect === 'dust' && resolved.variant !== 'compact' && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-(--dsw-alias-border-l3) px-4 py-3">
              <span className="text-xs font-medium text-(--dsw-alias-label-secondary)">{t('settingsEffectTrail')}</span>
              <Switch
                checked={resolved.effectOptions.trail}
                label={t('settingsEffectTrail')}
                onChange={trail => patchEffectOptions({ trail })}
              />
            </div>
            {resolved.effectOptions.trail && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-(--dsw-alias-border-l3) px-4 py-3">
                <span className="text-xs font-medium text-(--dsw-alias-label-secondary)">{t('settingsEffectTrailLength')}</span>
                <ChoicePills<ReasoningSliderTrailLength>
                  value={resolved.effectOptions.trailLength}
                  options={[
                    { value: 'short', label: t('settingsTrailShort') },
                    { value: 'medium', label: t('settingsTrailMedium') },
                    { value: 'long', label: t('settingsTrailLong') },
                  ]}
                  onChange={trailLength => patchEffectOptions({ trailLength })}
                />
              </div>
            )}
          </>
        )}

        {resolved.effect === 'gradient' && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-(--dsw-alias-border-l3) px-4 py-3">
            <span className="text-xs font-medium text-(--dsw-alias-label-secondary)">{t('settingsEffectGradientReverse')}</span>
            <Switch
              checked={resolved.effectOptions.gradientReverse}
              label={t('settingsEffectGradientReverse')}
              onChange={gradientReverse => patchEffectOptions({ gradientReverse })}
            />
          </div>
        )}

        <div className="border-t border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-4 py-3">
          <div className="mb-2 text-[11px] font-medium text-(--dsw-alias-label-tertiary)">{t('settingsPreview')}</div>
          <div className="max-w-[320px] rounded-xl border border-(--dsw-alias-border-l2) bg-(--dsw-alias-bg-layer-1) p-1">
            <ReasoningSlider
              label={t('menuEffort')}
              options={PREVIEW_OPTIONS.map(option => ({
                ...option,
                label: resolveEffortLabel({ id: option.effort ?? option.key, name: option.label }, locale),
              }))}
              value={previewEffort}
              config={{ ...resolved, enabled: true }}
              onCommit={setPreviewEffort}
            />
          </div>
        </div>
      </div>
    </section>
  )
}
