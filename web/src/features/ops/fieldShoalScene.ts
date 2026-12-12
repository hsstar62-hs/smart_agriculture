import type { OpsThemeId } from './opsAppearance'

type Point = { x: number; y: number }
type Palette = { background: string; water: string; leaf: string; seed: string }
export interface SceneClock {
  now(): number
  request(callback: FrameRequestCallback): number
  cancel(id: number): void
}

const palettes: Record<OpsThemeId, Palette> = {
  field: { background: '#eef3f6', water: '#2f795817', leaf: '#2f79584d', seed: '#bc624742' },
  daylight: { background: '#f8f7f2', water: '#587c4b18', leaf: '#587c4b4a', seed: '#a863483d' },
  'night-shift': { background: '#0c1712', water: '#75d0a814', leaf: '#75d0a842', seed: '#d9b85b3d' },
}
const glyphs = '.,:;~=+*#'
const period = 1000 / 24

/** Independent interpretation of the public Shoal preview; no template source or assets. */
export function createFieldShoalScene(
  canvas: HTMLCanvasElement,
  initialTheme: OpsThemeId,
  clock: SceneClock = {
    now: () => performance.now(),
    request: callback => requestAnimationFrame(callback),
    cancel: id => cancelAnimationFrame(id),
  },
) {
  const context = canvas.getContext('2d', { alpha: false })
  if (!context) return null
  const snapshot = document.createElement('canvas')
  const snapshotContext = snapshot.getContext('2d')
  const atlasCache = new Map<string, HTMLCanvasElement>()
  let width = 1, height = 1, ratio = 1, cell = 17
  let theme = initialTheme
  let motion = true, reduced = false, visible = true, destroyed = false
  let frame: number | null = null
  let phase = 0, lastTick = clock.now(), lastDraw = -Infinity
  let pointer: Point | null = null
  let reveal: { start: number; origin: Point; radius: number } | null = null
  let cells: { x: number; y: number; glyph: number; kind: number }[] = []

  function atlas(palette: Palette) {
    const key = `${theme}:${ratio}:${cell}`
    const cached = atlasCache.get(key)
    if (cached) return cached
    const image = document.createElement('canvas')
    const tile = Math.ceil(cell * ratio)
    image.width = tile * glyphs.length
    image.height = tile * 3
    const ctx = image.getContext('2d')
    if (!ctx) return image
    ctx.scale(ratio, ratio)
    ctx.font = `${Math.max(10, cell * .73)}px ui-monospace, Consolas, monospace`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ;[palette.water, palette.leaf, palette.seed].forEach((color, row) => {
      ctx.fillStyle = color
      for (let i = 0; i < glyphs.length; i++) {
        ctx.fillText(glyphs[i]!, (i + .5) * tile / ratio, (row + .5) * tile / ratio)
      }
    })
    atlasCache.set(key, image)
    return image
  }

  function compose() {
    cells = []
    const count = width < 600 ? 5 : 8
    const leaves = Array.from({ length: count }, (_, i) => {
      const direction = i % 2 ? -1 : 1
      const x = ((i * .173 + phase * .012 * direction + 10) % 1.3 - .15) * width
      const y = (.15 + (i * .217) % .73) * height + Math.sin(phase * .19 + i * 2) * height * .045
      const distance = pointer ? Math.hypot(x - pointer.x, y - pointer.y) : Infinity
      const push = Math.max(0, 1 - distance / 170) * 18
      return {
        x: x + (pointer ? (x - pointer.x) / Math.max(1, distance) * push : 0),
        y: y + (pointer ? (y - pointer.y) / Math.max(1, distance) * push : 0),
        angle: direction * .3 + Math.sin(phase * .14 + i) * .25,
        length: Math.min(150, Math.max(65, width * .095)) * (.8 + (i % 3) * .16),
        kind: i % 4 === 0 ? 2 : 1,
      }
    })
    for (let y = cell * .5; y < height; y += cell * 1.1) {
      for (let x = cell * .5; x < width; x += cell) {
        const water = Math.sin(x * .012 + y * .009 + phase * .14) + Math.sin(y * .021 - x * .004 - phase * .1)
        let kind = 0, intensity = 0
        for (const leaf of leaves) {
          const dx = x - leaf.x, dy = y - leaf.y
          const u = dx * Math.cos(leaf.angle) + dy * Math.sin(leaf.angle)
          const v = -dx * Math.sin(leaf.angle) + dy * Math.cos(leaf.angle)
          const a = Math.abs(u) / leaf.length
          const halfWidth = leaf.length * .29 * Math.max(0, 1 - a * a)
          if (a < 1 && Math.abs(v) < halfWidth) {
            const vein = Math.abs(v - Math.sin(u * .037) * 3) < cell * .5
            kind = leaf.kind
            intensity = vein ? 1 : .35 + .5 * (1 - Math.abs(v) / halfWidth)
            break
          }
        }
        if (kind === 0 && water < 1.02) continue
        const shade = kind ? Math.min(glyphs.length - 1, Math.floor(intensity * (glyphs.length - 1))) : Math.floor((water - 1) * 2)
        cells.push({ x, y, glyph: Math.max(0, shade), kind })
      }
    }
  }

  function drawPalette(palette: Palette) {
    if (!context) return
    context.fillStyle = palette.background
    context.fillRect(0, 0, width, height)
    const image = atlas(palette)
    const tile = image.width / glyphs.length
    for (const item of cells) {
      context.drawImage(image, item.glyph * tile, item.kind * tile, tile, tile,
        item.x - cell / 2, item.y - cell / 2, cell, cell)
    }
  }

  function paint(now: number) {
    if (!context || destroyed || !visible) return
    context.setTransform(ratio, 0, 0, ratio, 0, 0)
    compose()
    if (reveal && snapshotContext) {
      const t = Math.min(1, (now - reveal.start) / 620)
      context.drawImage(snapshot, 0, 0, width, height)
      context.save()
      context.beginPath()
      context.arc(reveal.origin.x, reveal.origin.y, Math.max(0, reveal.radius * (1 - (1 - t) ** 3)), 0, Math.PI * 2)
      context.clip()
      drawPalette(palettes[theme])
      context.restore()
      if (t === 1) reveal = null
    } else drawPalette(palettes[theme])
  }

  function running() { return motion && !reduced && visible && !destroyed }
  function queue() {
    if (frame === null && running()) frame = clock.request(tick)
  }
  function tick(now: number) {
    frame = null
    if (!running()) return
    if (now - lastDraw >= period) {
      phase += Math.min(.1, Math.max(0, (now - lastTick) / 1000))
      lastTick = now
      lastDraw = now
      paint(now)
    }
    queue()
  }
  function stop() {
    if (frame !== null) clock.cancel(frame)
    frame = null
  }
  function refreshMotion() {
    stop()
    lastTick = clock.now()
    if (!running()) reveal = null
    paint(lastTick)
    queue()
  }

  return {
    resize(nextWidth: number, nextHeight: number, pixelRatio = 1) {
      if (destroyed) return
      width = Math.max(1, nextWidth)
      height = Math.max(1, nextHeight)
      ratio = Math.min(pixelRatio, 1.25, Math.sqrt(2_500_000 / (width * height)))
      cell = Math.max(13, Math.sqrt(width * height / 4700))
      canvas.width = Math.round(width * ratio)
      canvas.height = Math.round(height * ratio)
      snapshot.width = canvas.width
      snapshot.height = canvas.height
      atlasCache.clear()
      reveal = null
      paint(clock.now())
      queue()
    },
    setTheme(next: OpsThemeId, origin: Point = { x: width * .9, y: 50 }) {
      if (destroyed || next === theme) return
      if (snapshotContext && running()) {
        // Capture the current composite, including any interrupted reveal.
        snapshotContext.setTransform(1, 0, 0, 1, 0, 0)
        snapshotContext.drawImage(canvas, 0, 0)
        reveal = { start: clock.now(), origin, radius: Math.max(...[0, width].flatMap(x => [0, height].map(y => Math.hypot(x - origin.x, y - origin.y)))) }
      } else reveal = null
      theme = next
      paint(clock.now())
      queue()
    },
    setMotion(enabled: boolean) { motion = enabled; refreshMotion() },
    setReducedMotion(value: boolean) { reduced = value; refreshMotion() },
    setVisible(value: boolean) { visible = value; refreshMotion() },
    setPointer(value: Point | null) { pointer = value },
    destroy() {
      if (destroyed) return
      destroyed = true
      stop()
      atlasCache.clear()
      snapshot.width = snapshot.height = 0
      canvas.width = canvas.height = 0
    },
  }
}
