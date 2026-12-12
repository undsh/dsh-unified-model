export interface PixelFlowOptions {
  readonly cell?: number
  readonly color?: () => readonly [number, number, number] | null
  readonly track: HTMLElement
  readonly power?: () => number
  readonly speed?: () => number
  readonly reduced?: () => boolean
}

export interface PixelFlowController {
  readonly resize: () => void
  readonly dispose: () => void
}

const FRAME_MS = 1000 / 30
const BAYER_4X4 = [
  0,
  8,
  2,
  10,
  12,
  4,
  14,
  6,
  3,
  11,
  1,
  9,
  15,
  7,
  13,
  5,
].map(value => value / 16 - 0.5)
const ALPHA_STEPS = [0, 0.12, 0.3, 0.62, 0.92] as const
const ALPHA_LEVELS = ALPHA_STEPS.length - 1
const SCALE_X = 26
const SCALE_Y = 9
const WARP_AMOUNT = 0.55
const FBM_OCTAVES = 4
const CONTRAST = 1.15

let colorProbeCanvas: HTMLCanvasElement | null = null

export function parseCssRgb(value: string): readonly [number, number, number] | null {
  if (typeof document === 'undefined')
    return null
  try {
    if (colorProbeCanvas === null) {
      colorProbeCanvas = document.createElement('canvas')
      colorProbeCanvas.width = 1
      colorProbeCanvas.height = 1
    }
    const ctx = colorProbeCanvas.getContext('2d', { willReadFrequently: true })
    if (ctx === null)
      return null
    ctx.clearRect(0, 0, 1, 1)
    ctx.fillStyle = 'rgba(0, 0, 0, 0)'
    ctx.fillStyle = value
    ctx.fillRect(0, 0, 1, 1)
    const data = ctx.getImageData(0, 0, 1, 1).data
    if (data[3] === 0)
      return null
    return [data[0] ?? 255, data[1] ?? 255, data[2] ?? 255]
  }
  catch {
    return null
  }
}

export function readCssRgb(node: Element, varNames: readonly string[]): readonly [number, number, number] | null {
  if (typeof window === 'undefined')
    return null
  try {
    const computed = window.getComputedStyle(node)
    for (const name of varNames) {
      const raw = computed.getPropertyValue(name).trim()
      if (raw === '')
        continue
      const rgb = parseCssRgb(raw)
      if (rgb !== null)
        return rgb
    }
  }
  catch {
    return null
  }
  return null
}

function hash2d(x: number, y: number, seed: number): number {
  let h = x * 374_761_393 + y * 668_265_263 + seed * 1_274_126_177
  h = (h ^ (h >>> 13)) * 1_274_126_177
  return ((h ^ (h >>> 16)) >>> 0) / 4_294_967_295
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t)
}

function valueNoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = smoothstep(x - ix)
  const fy = smoothstep(y - iy)
  const a = hash2d(ix, iy, seed)
  const b = hash2d(ix + 1, iy, seed)
  const c = hash2d(ix, iy + 1, seed)
  const d = hash2d(ix + 1, iy + 1, seed)
  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy
}

function fbm(x: number, y: number, octaves: number, seed: number): number {
  let sum = 0
  let amp = 0.5
  let freq = 1
  for (let i = 0; i < octaves; i += 1) {
    sum += valueNoise(x * freq, y * freq, seed + i * 17) * amp
    amp *= 0.5
    freq *= 2
  }
  return sum
}

/** Mount a Canvas 2D domain-warped fBm Bayer-dithered pixel flow field onto `canvas`. */
export function createPixelFlow(
  canvas: HTMLCanvasElement,
  options: PixelFlowOptions,
): PixelFlowController | null {
  const ctx = typeof canvas.getContext === 'function'
    ? canvas.getContext('2d', { alpha: true })
    : null
  if (ctx === null)
    return null

  const cell = Math.max(2, options.cell ?? 5)
  let width = 0
  let height = 0
  let imageData: ImageData | null = null
  let time = 0
  let rafId = 0
  let lastTimestamp = 0
  let tick = 0
  let rgb: readonly [number, number, number] = [255, 255, 255]
  let disposed = false

  const refreshColor = (): void => {
    const next = options.color?.()
    if (next !== null && next !== undefined)
      rgb = next
  }

  const paint = (): void => {
    if (disposed || imageData === null)
      return
    const data = imageData.data
    const [r, g, b] = rgb
    for (let y = 0; y < height; y += 1) {
      const bayerRow = (y & 3) * 4
      for (let x = 0; x < width; x += 1) {
        const nx = x / SCALE_X
        const ny = y / SCALE_Y
        const wx = nx + (fbm(nx * 1.1 + 3.1, ny * 1.1, 2, 11) - 0.5) * WARP_AMOUNT * 2
        const wy = ny + (fbm(nx * 1.1, ny * 1.1 + 7.7, 2, 23) - 0.5) * WARP_AMOUNT * 2
        let value = fbm(wx + time * 0.12, wy - time * 0.05, FBM_OCTAVES, 5)
        value = (value - 0.32) * CONTRAST * 2.4
        if (value < 0)
          value = 0
        else if (value > 1)
          value = 1
        const dithered = value * ALPHA_LEVELS + (BAYER_4X4[bayerRow + (x & 3)] ?? 0)
        const step = dithered < 0 ? 0 : dithered > ALPHA_LEVELS ? ALPHA_LEVELS : Math.floor(dithered)
        const offset = (y * width + x) * 4
        data[offset] = r
        data[offset + 1] = g
        data[offset + 2] = b
        data[offset + 3] = Math.round((ALPHA_STEPS[step] ?? 0) * 255)
      }
    }
    ctx.putImageData(imageData, 0, 0)
  }

  const resize = (): void => {
    if (disposed)
      return
    const cssWidth = Math.max(cell, options.track.getBoundingClientRect().width)
    const host = canvas.parentElement
    const cssHeight = host ? host.getBoundingClientRect().height : canvas.clientHeight
    const nextWidth = Math.max(1, Math.ceil(cssWidth / cell))
    const nextHeight = Math.max(1, Math.ceil((cssHeight || 1) / cell))
    if (nextWidth === width && nextHeight === height)
      return
    width = nextWidth
    height = nextHeight
    canvas.width = width
    canvas.height = height
    canvas.style.width = `${width * cell}px`
    canvas.style.height = `${height * cell}px`
    imageData = ctx.createImageData(width, height)
    tick = 0
    paint()
  }

  const loop = (now: number): void => {
    if (disposed)
      return
    rafId = requestAnimationFrame(loop)
    if (now - lastTimestamp < FRAME_MS)
      return
    const dt = lastTimestamp === 0 ? 0 : Math.min(0.1, (now - lastTimestamp) / 1000)
    lastTimestamp = now
    const power = options.power?.() ?? 1
    const speed = options.speed?.() ?? 1
    time += dt * (0.35 + 1.65 * power) * speed
    if (tick % 15 === 0)
      refreshColor()
    tick += 1
    paint()
  }

  refreshColor()
  resize()

  const reduced = options.reduced?.() ?? false
  if (reduced) {
    paint()
  }
  else if (typeof requestAnimationFrame === 'function') {
    rafId = requestAnimationFrame(loop)
  }

  const observer = typeof ResizeObserver === 'function'
    ? new ResizeObserver(resize)
    : null
  observer?.observe(options.track)

  return {
    resize,
    dispose() {
      disposed = true
      if (rafId !== 0 && typeof cancelAnimationFrame === 'function')
        cancelAnimationFrame(rafId)
      rafId = 0
      observer?.disconnect()
    },
  }
}
