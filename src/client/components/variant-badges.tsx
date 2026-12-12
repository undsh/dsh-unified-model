import type { CSSProperties, ReactNode } from 'react'
import type { ModelVariantTag, MultiplierTone, ParsedModelLabel, ParsedMultiplier } from '@/utils/model-label'
import { Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { Fragment } from 'react'

const MULTIPLIER_TONE_CLASS: Record<MultiplierTone, string> = {
  discount: 'border-[color-mix(in_srgb,var(--dsw-alias-state-success-primary,#1a7f37)_40%,transparent)] text-[var(--dsw-alias-state-success-primary,#1a7f37)]',
  neutral: 'border-[color-mix(in_srgb,var(--dsw-alias-label-tertiary)_40%,transparent)] text-(--dsw-alias-label-tertiary)',
  surcharge: 'border-[color-mix(in_srgb,var(--dsw-alias-state-warn-label,#9a6700)_40%,transparent)] text-[var(--dsw-alias-state-warn-label,#9a6700)]',
}

/** Colored capsule displaying a parsed bracket variant tag. */
export function VariantTagChip({ tag }: { tag: ModelVariantTag }): ReactNode {
  return (
    <span
      className="inline-flex h-4 flex-none items-center justify-center rounded-[4px] bg-[hsl(var(--tag-hue)_70%_45%/12%)] px-[5px] text-[10px] leading-none font-medium whitespace-nowrap text-[hsl(var(--tag-hue)_62%_36%)] [body[data-ds-dark-theme]_&]:bg-[hsl(var(--tag-hue)_70%_60%/18%)] [body[data-ds-dark-theme]_&]:text-[hsl(var(--tag-hue)_75%_76%)]"
      style={{ '--tag-hue': tag.hue } as CSSProperties}
    >
      {tag.text}
    </span>
  )
}

/** Toned pill displaying a parsed billing multiplier (`<1` discount, `=1` neutral, `>1` surcharge). */
export function MultiplierChip({ multiplier }: { multiplier: ParsedMultiplier }): ReactNode {
  return (
    <span
      className={`box-border inline-flex h-4 flex-none items-center justify-center rounded-full border border-solid px-1.5 text-[10px] leading-none whitespace-nowrap tabular-nums ${MULTIPLIER_TONE_CLASS[multiplier.tone]}`}
    >
      {multiplier.label}
    </span>
  )
}

/** Variant row layout displaying tags, group or model display name, multiplier, and optional badge. */
export function VariantRowContent({
  renderTag,
  modelName,
  displayName,
  label,
  parsed,
  multiplier,
  badge,
  showLabels = true,
  showRatio = true,
  fallbackText,
}: {
  renderTag?: (tag: ModelVariantTag) => ReactNode
  modelName: string
  displayName?: string
  label?: string
  parsed: ParsedModelLabel
  multiplier?: ParsedMultiplier
  badge?: {
    text: string
    tone: 'info' | 'success' | 'warning' | 'neutral'
  }
  showLabels?: boolean
  showRatio?: boolean
  fallbackText?: string
}): ReactNode {
  const hasVariant = parsed.variantText !== undefined
  const labelText = label ?? (hasVariant && parsed.groupName !== ''
    ? parsed.groupName
    : fallbackText ?? displayName ?? modelName)

  return (
    <span className="inline-flex max-w-full min-w-0 items-center gap-1 whitespace-nowrap">
      {hasVariant && showLabels && parsed.tags.map((tag, index) => (
        <Fragment key={`${tag.text}-${index}`}>{renderTag?.(tag) ?? <VariantTagChip tag={tag} />}</Fragment>
      ))}
      {labelText !== '' && (
        <span className="min-w-0 truncate text-[13px] leading-[18px] font-normal text-inherit">
          {labelText}
        </span>
      )}
      {showRatio && multiplier !== undefined && <MultiplierChip multiplier={multiplier} />}
      {badge !== undefined && <Tag className="flex-none" tone={badge.tone}>{badge.text}</Tag>}
    </span>
  )
}

/** Compact trigger button content placing optional tags to the left of the display name and multiplier to the right. */
export function TriggerModelContent({
  renderTag,
  displayName,
  parsed,
  multiplier,
  badge,
  showLabels = false,
  showRatio = true,
}: {
  renderTag?: (tag: ModelVariantTag) => ReactNode
  displayName?: string
  parsed: ParsedModelLabel
  multiplier?: ParsedMultiplier
  badge?: {
    text: string
    tone: 'info' | 'success' | 'warning' | 'neutral'
  }
  showLabels?: boolean
  showRatio?: boolean
}): ReactNode {
  const label = displayName ?? parsed.baseName
  return (
    <span className="inline-flex max-w-full min-w-0 items-center gap-1 whitespace-nowrap">
      {showLabels && parsed.tags.map((tag, index) => (
        <Fragment key={`${tag.text}-${index}`}>{renderTag?.(tag) ?? <VariantTagChip tag={tag} />}</Fragment>
      ))}
      {badge !== undefined && <Tag className="flex-none" tone={badge.tone}>{badge.text}</Tag>}
      <span className="min-w-0 truncate">{label}</span>
      {showRatio && multiplier !== undefined && <MultiplierChip multiplier={multiplier} />}
    </span>
  )
}
