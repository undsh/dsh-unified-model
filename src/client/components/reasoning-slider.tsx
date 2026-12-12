import type { CSSProperties, KeyboardEvent, PointerEvent, ReactNode, RefObject } from 'react'
import type { ResolvedReasoningSliderConfig } from '@/utils/slider-config'
import { useEffect, useRef, useState } from 'react'
import { createPixelFlow, readCssRgb } from '@/client/components/pixel-flow'
import {
  DEFAULT_GRADIENT_COLORS,
  indexForRatio,
  ratioForIndex,
  resolveTickMode,
  sliderEffectPower,
} from '@/utils/slider-config'

const PARTICLES = [
  { top: 4, duration: 3, delay: 0, depth: 0.9 },
  { top: 9, duration: 4.3, delay: -0.7, depth: 0.2 },
  { top: 14, duration: 3.6, delay: -1.4, depth: 0.55 },
  { top: 19, duration: 4.6, delay: -2.1, depth: 0.1 },
  { top: 6, duration: 3.9, delay: -0.3, depth: 0.35 },
  { top: 11, duration: 3.2, delay: -1.8, depth: 0.75 },
  { top: 16, duration: 2.8, delay: -1.1, depth: 1 },
  { top: 21, duration: 3.4, delay: -2.5, depth: 0.65 },
]
const TRAIL_SCALE = { short: 1, medium: 2.2, long: 4.4 }
const DISCS = {
  compact: { viewBox: '0 0 16 16', center: 8, radius: 7, stroke: 2 },
  pill: { viewBox: '0 0 32 32', center: 16, radius: 15.25, stroke: 1.5 },
}

function sliderGeometry({ variant, thumbShape, thumbSize }: ResolvedReasoningSliderConfig) {
  const disc = variant !== 'block' && thumbShape === 'circle' ? DISCS[variant] : undefined
  const compactSize = disc ? 16 : 12
  const base = {
    compact: { pad: 6, width: compactSize, height: compactSize, track: 20 },
    block: { pad: 14, width: 24, height: 28, track: 28 },
    pill: { pad: 16, width: 32, height: 32, track: 28 },
  }[variant]
  const scale = thumbSize === 'large' ? 1.2 : 1
  return {
    disc,
    pad: Math.round(base.pad * scale),
    width: Math.round(base.width * scale),
    height: Math.round(base.height * scale),
    track: base.track,
  }
}

function sliderPosition(ratio: number): string {
  return `calc(var(--um-pad) + ${ratio} * (100% - 2 * var(--um-pad)))`
}

function gradientImage(stops: readonly string[]): string {
  const colors = stops.length >= 2 ? stops : DEFAULT_GRADIENT_COLORS
  // 两段色带首尾同色，背景平移半张图后可无缝循环。
  const tile = [...colors, ...colors, colors[0]]
  return `linear-gradient(90deg, ${tile.map((color, i) => `${color} ${(100 * i / (tile.length - 1)).toFixed(3)}%`).join(', ')})`
}

function SliderEffect({ config, trackRef, power }: {
  config: ResolvedReasoningSliderConfig
  trackRef: RefObject<HTMLDivElement | null>
  power: number
}): ReactNode {
  const { variant, effect, effectOptions: fx } = config
  const thin = variant === 'compact'
  const layerRef = useRef<HTMLSpanElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const live = useRef({ power, speed: fx.speed })
  live.current = { power, speed: fx.speed }

  // keep:effect 调整已有动画的速率，切档时保留播放相位。
  useEffect(() => {
    const layer = layerRef.current
    if (!layer?.getAnimations)
      return
    for (const animation of layer.getAnimations({ subtree: true }))
      animation.playbackRate = (0.55 + 1.7 * power) * fx.speed
  }, [effect, variant, power, fx.speed])

  // keep:effect 画布按整条轨道取样，切换外观或卸载时释放动画帧和尺寸监听。
  useEffect(() => {
    const canvas = canvasRef.current
    const track = trackRef.current
    if (!canvas || !track)
      return
    const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    const start = () => createPixelFlow(canvas, {
      track,
      cell: variant === 'compact' ? 3 : 5,
      color: () => readCssRgb(canvas, ['--um-particle', '--um-accent']),
      power: () => live.current.power,
      speed: () => live.current.speed,
      reduced: () => motion?.matches ?? false,
    })
    let field = start()
    const restart = () => {
      field?.dispose()
      field = start()
    }
    motion?.addEventListener('change', restart)
    return () => {
      motion?.removeEventListener('change', restart)
      field?.dispose()
    }
  }, [trackRef, effect, variant])

  return (
    <span
      ref={layerRef}
      className="dsh-um-fx"
      data-trail={fx.trail ? '' : undefined}
      style={{ '--um-power': power, '--um-floor': fx.maxOnly ? 0 : 0.18, '--um-scale': TRAIL_SCALE[fx.trailLength] } as CSSProperties}
    >
      {effect === 'gradient' && (
        <span
          className="dsh-um-gradient"
          style={{ backgroundImage: gradientImage(fx.gradientColors), animationDirection: fx.gradientReverse ? 'reverse' : 'normal' }}
        />
      )}
      {effect === 'flow' && <canvas ref={canvasRef} className="dsh-um-pixel-flow" />}
      {effect === 'dust' && <span className="dsh-um-sheen" />}
      {effect === 'dust' && !thin && PARTICLES.map(({ top, duration, delay, depth }, index) => (
        <span
          key={top}
          className="dsh-um-path"
          style={{
            top,
            'animationDuration': `${duration}s`,
            'animationDelay': `${delay}s`,
            '--um-index': index,
            '--um-size': `${(1.1 + 1.2 * depth).toFixed(2)}px`,
            '--um-tail': `${(7 + 16 * depth).toFixed(1)}px`,
          } as CSSProperties}
        >
          <i style={{ opacity: (0.45 + 0.55 * depth).toFixed(2) }} />
        </span>
      ))}
    </span>
  )
}

export interface ReasoningSliderOption {
  readonly key: string
  readonly effort: string | undefined
  readonly label: string
}

export function ReasoningSlider({
  label,
  options,
  value,
  disabled = false,
  config,
  onCommit,
}: {
  label: string
  options: readonly ReasoningSliderOption[]
  value: string | undefined
  disabled?: boolean
  config: ResolvedReasoningSliderConfig
  onCommit: (effort: string | undefined) => void
}): ReactNode {
  const count = options.length
  const committedIndex = Math.max(0, options.findIndex(option => option.effort === value))
  const [dragRatio, setDragRatio] = useState<number | null>(null)
  const [pendingIndex, setPendingIndex] = useState<number | null>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const cancelKeyboard = (): void => {
    if (debounceTimer.current !== null) {
      clearTimeout(debounceTimer.current)
      debounceTimer.current = null
    }
  }

  // keep:effect 外部选值变化、锁定或卸载时，废弃尚未提交的键盘操作。
  useEffect(() => {
    setPendingIndex(null)
    setDragRatio(null)
    return cancelKeyboard
  }, [value, count, disabled])

  if (count === 0)
    return null

  const { pad, width, height, track, disc } = sliderGeometry(config)
  const following = config.dragMode === 'smooth' && dragRatio !== null
  const activeIndex = dragRatio !== null && !following ? indexForRatio(dragRatio, count) : pendingIndex ?? committedIndex
  const ratio = following ? dragRatio : ratioForIndex(activeIndex, count)
  const position = sliderPosition(ratio)
  const displayOption = options[activeIndex] ?? options[committedIndex]!
  const tickMode = resolveTickMode(config.ticks, config.variant)
  const showTicks = tickMode !== 'off' && count > 1

  const commitIndex = (index: number): void => {
    cancelKeyboard()
    setDragRatio(null)
    setPendingIndex(null)
    const option = options[index]
    if (!disabled && option && option.effort !== value)
      onCommit(option.effort)
  }

  const ratioAt = (event: PointerEvent<HTMLDivElement>): number => {
    const rect = event.currentTarget.getBoundingClientRect()
    const span = Math.max(1, rect.width - 2 * pad)
    return Math.min(1, Math.max(0, (event.clientX - rect.left - pad) / span))
  }

  const onPointerDown = (event: PointerEvent<HTMLDivElement>): void => {
    if (disabled || count < 2 || event.button !== 0 || !event.isPrimary)
      return
    event.preventDefault()
    cancelKeyboard()
    setPendingIndex(null)
    event.currentTarget.setPointerCapture(event.pointerId)
    event.currentTarget.focus()
    setDragRatio(ratioAt(event))
  }

  const onPointerMove = (event: PointerEvent<HTMLDivElement>): void => {
    if (dragRatio !== null && !disabled && event.currentTarget.hasPointerCapture(event.pointerId))
      setDragRatio(ratioAt(event))
  }

  const onPointerUp = (event: PointerEvent<HTMLDivElement>): void => {
    if (dragRatio === null || !event.currentTarget.hasPointerCapture(event.pointerId))
      return
    event.currentTarget.releasePointerCapture(event.pointerId)
    commitIndex(indexForRatio(ratioAt(event), count))
  }

  const onSliderKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (disabled || event.nativeEvent.isComposing)
      return
    let next: number
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp' || event.key === 'PageUp')
      next = Math.min(count - 1, activeIndex + 1)
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown' || event.key === 'PageDown')
      next = Math.max(0, activeIndex - 1)
    else if (event.key === 'Home')
      next = 0
    else if (event.key === 'End')
      next = count - 1
    else
      return
    event.preventDefault()
    event.stopPropagation()
    cancelKeyboard()
    setDragRatio(null)
    setPendingIndex(next)
    debounceTimer.current = setTimeout(commitIndex, config.keyboardDebounceMs, next)
  }

  return (
    <div
      className="dsh-um-slider flex flex-col gap-0.5 px-2 pt-1 pb-1.5 select-none"
      data-variant={config.variant}
      data-shape={config.thumbShape}
      style={{ '--um-pad': `${pad}px`, '--um-levels': count } as CSSProperties}
      onMouseDown={event => event.stopPropagation()}
    >
      <div className="flex items-baseline justify-between gap-2 text-[13px] leading-5">
        <span className="flex-none text-(--dsw-alias-label-primary)">{label}</span>
        {!showTicks && (
          <span className="min-w-0 truncate text-(--dsw-alias-label-tertiary)" aria-live="polite">{displayOption.label}</span>
        )}
      </div>
      <div className="relative pt-1">
        <div
          ref={trackRef}
          role="slider"
          tabIndex={disabled ? -1 : 0}
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={count - 1}
          aria-valuenow={activeIndex}
          aria-valuetext={displayOption.label}
          aria-disabled={disabled}
          className="dsh-um-track relative cursor-pointer touch-none rounded-(--dsw-radius-sm) outline-none aria-disabled:cursor-progress"
          data-follow={following ? '' : undefined}
          style={{ height: track }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => setDragRatio(null)}
          onLostPointerCapture={() => setDragRatio(null)}
          onKeyDown={onSliderKeyDown}
        >
          {config.variant !== 'block' && <span className="dsh-um-rail" aria-hidden="true" />}
          <span className="dsh-um-fill" aria-hidden="true" style={{ width: position }}>
            {config.effect !== 'none' && count > 1 && (
              <SliderEffect config={config} trackRef={trackRef} power={sliderEffectPower(ratio, count, config.effectOptions.maxOnly)} />
            )}
          </span>
          {options.map((option, index) => (
            <span
              key={option.key}
              className="dsh-um-dot"
              aria-hidden="true"
              data-passed={index <= activeIndex ? '' : undefined}
              style={{ left: sliderPosition(ratioForIndex(index, count)) }}
            />
          ))}
          <span className="dsh-um-thumb" aria-hidden="true" data-disc={disc ? '' : undefined} style={{ left: position, width, height }}>
            {disc && (
              <svg className="block size-full" viewBox={disc.viewBox}>
                <circle cx={disc.center} cy={disc.center} r={disc.radius} fill="var(--um-thumb)" stroke="var(--um-ring)" strokeWidth={disc.stroke} />
              </svg>
            )}
          </span>
        </div>
        {showTicks && (
          <div className="relative mt-0.5 h-4 text-[11px] leading-4 text-(--dsw-alias-label-caption)">
            {tickMode === 'ends'
              ? ['Faster', 'Smarter'].map((text, index) => (
                  <span key={text} aria-hidden="true" className="dsh-um-tick pointer-events-none truncate" style={{ left: sliderPosition(index) }}>{text}</span>
                ))
              : options.map((option, index) => (
                  <button
                    key={option.key}
                    type="button"
                    tabIndex={-1}
                    disabled={disabled}
                    className="dsh-um-tick cursor-pointer truncate border-0 bg-transparent p-0 disabled:cursor-default"
                    data-active={index === activeIndex ? '' : undefined}
                    style={{ left: sliderPosition(ratioForIndex(index, count)) }}
                    onClick={(event) => {
                      event.stopPropagation()
                      commitIndex(index)
                    }}
                  >
                    {option.label}
                  </button>
                ))}
          </div>
        )}
      </div>
    </div>
  )
}
