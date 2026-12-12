import type { OpsThemeId } from '../ops/opsAppearance'
import type { SceneClock } from '../ops/fieldShoalScene'

type Point = { x: number; y: number }
type Fish = Point & { heading: number; length: number; speed: number; seed: number; tone: number }
const palettes = {
  field: { paper: '#eef3f6', grid: '#758d7a16', colors: ['#6c8175', '#a9634c', '#9e863a', '#52735b'] },
  daylight: { paper: '#f8f7f2', grid: '#8a8c7417', colors: ['#7d8979', '#ad604a', '#aa8c39', '#5d7854'] },
  'night-shift': { paper: '#0c1712', grid: '#8ab39a13', colors: ['#a6b7a6', '#d18b70', '#d4bd70', '#78aa8d'] },
}
const glyphs = '.,:;=+x%#@'
const seedAt = (i: number) => { const n = Math.sin(i * 127.1 + 41.7) * 43758.5453; return n - Math.floor(n) }
const angleDelta = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/** Independent character-raster study of the supplied public-preview recording. */
export function createLoginShoalScene(
  canvas: HTMLCanvasElement,
  initialTheme: OpsThemeId,
  clock: SceneClock = { now: () => performance.now(), request: fn => requestAnimationFrame(fn), cancel: id => cancelAnimationFrame(id) },
) {
  const ctx = canvas.getContext('2d', { alpha: false })
  if (!ctx) return null
  const previous = document.createElement('canvas'), previousCtx = previous.getContext('2d')
  const atlases = new Map<string, HTMLCanvasElement>()
  let theme = initialTheme, width = 1, height = 1, ratio = 1, cell = 10
  let motion = true, reduced = false, visible = true, destroyed = false
  let frame: number | null = null, last = clock.now(), lastPaint = -Infinity, time = 0
  let fish: Fish[] = [], pointer: Point | null = null
  let ripple: (Point & { start: number }) | null = null
  let reveal: { start: number; origin: Point; radius: number } | null = null

  function atlas() {
    const key = `${theme}:${ratio}:${cell}`, existing = atlases.get(key)
    if (existing) return existing
    const image = document.createElement('canvas'), tile = Math.ceil(cell * ratio)
    image.width = tile * glyphs.length; image.height = tile * 4
    const c = image.getContext('2d')
    if (c) {
      c.scale(ratio, ratio)
      c.font = `${Math.max(8, cell * .82)}px ui-monospace, Consolas, monospace`
      c.textAlign = 'center'; c.textBaseline = 'middle'
      palettes[theme].colors.forEach((color, row) => {
        for (let i = 0; i < glyphs.length; i++) {
          const x = i * tile / ratio, y = row * tile / ratio, side = tile / ratio
          c.fillStyle = color + '18'; c.fillRect(x + .6, y + .6, side - 1.2, side - 1.2)
          c.fillStyle = color; c.fillText(glyphs[i]!, x + side / 2, y + side / 2)
        }
      })
    }
    atlases.set(key, image)
    return image
  }
  function populate() {
    fish = Array.from({ length: width < 600 ? 6 : 10 }, (_, i) => ({
      x: (.07 + seedAt(i + 3) * .86) * width, y: (.12 + seedAt(i + 33) * .76) * height,
      heading: seedAt(i + 57) * Math.PI * 2,
      length: Math.max(82, Math.min(218, width * .145)) * (.78 + seedAt(i + 91) * .46),
      speed: 20 + seedAt(i + 17) * 17, seed: i * 1.71, tone: i % 4,
    }))
  }
  function advance(dt: number) {
    time += dt
    for (let i = 0; i < fish.length; i++) {
      const f = fish[i]!
      let sx = Math.cos(f.heading) * .8 + Math.sin(time * .12 + f.seed) * .24
      let sy = Math.sin(f.heading) * .8 + Math.cos(time * .16 + f.seed * 2) * .23
      const margin = Math.min(140, width * .22)
      if (f.x < margin) sx += (margin - f.x) / margin * 2
      if (f.x > width - margin) sx -= (f.x - width + margin) / margin * 2
      if (f.y < margin) sy += (margin - f.y) / margin * 2
      if (f.y > height - margin) sy -= (f.y - height + margin) / margin * 2
      for (let j = 0; j < fish.length; j++) {
        if (j === i) continue
        const other = fish[j]!, dx = f.x - other.x, dy = f.y - other.y, d = Math.hypot(dx, dy)
        if (d > 0 && d < f.length * .7) {
          const force = (1 - d / (f.length * .7)) * .9
          sx += dx / d * force; sy += dy / d * force
        }
      }
      if (pointer) {
        const dx = f.x - pointer.x, dy = f.y - pointer.y, d = Math.hypot(dx, dy)
        if (d < 170 && d > 0) { const force = (1 - d / 170) * 1.8; sx += dx / d * force; sy += dy / d * force }
      }
      if (ripple) {
        const age = time - ripple.start, dx = ripple.x - f.x, dy = ripple.y - f.y, d = Math.hypot(dx, dy)
        if (age < 2.2 && d > 60) { sx += dx / d * .65; sy += dy / d * .65 }
      }
      f.heading += angleDelta(Math.atan2(sy, sx) - f.heading) * Math.min(1, dt * 1.8)
      f.x += Math.cos(f.heading) * f.speed * dt; f.y += Math.sin(f.heading) * f.speed * dt
    }
    if (ripple && time - ripple.start > 2.8) ripple = null
  }
  function draw() {
    if (!ctx) return
    const colors = palettes[theme]
    ctx.globalAlpha = 1; ctx.fillStyle = colors.paper; ctx.fillRect(0, 0, width, height)
    ctx.fillStyle = colors.grid
    for (let y = cell * .5; y < height; y += cell) for (let x = cell * .5; x < width; x += cell) {
      if (Math.sin(x * .019 + y * .012 + time * .24) > -.3) ctx.fillRect(x, y, 1, 1)
    }
    const image = atlas(), tile = image.width / glyphs.length
    for (const f of fish) {
      const co = Math.cos(f.heading), si = Math.sin(f.heading), length = f.length, reach = length * .94
      const x0 = Math.max(0, Math.floor((f.x - reach) / cell)), x1 = Math.min(Math.ceil(width / cell), Math.ceil((f.x + reach) / cell))
      const y0 = Math.max(0, Math.floor((f.y - reach) / cell)), y1 = Math.min(Math.ceil(height / cell), Math.ceil((f.y + reach) / cell))
      for (let row = y0; row < y1; row++) for (let col = x0; col < x1; col++) {
        const dx = (col + .5) * cell - f.x, dy = (row + .5) * cell - f.y
        const u = (dx * co + dy * si) / length
        const bend = Math.sin(time * 2.9 + f.seed - u * 5) * length * .12 * Math.max(0, .44 - u)
        const v = -dx * si + dy * co - bend
        let half = 0, fin = false
        if (u >= -.56 && u <= .49) {
          half = length * .175 * Math.sqrt(Math.max(0, 1 - ((u + .015) / .52) ** 2))
          if (u < -.21) half *= Math.max(.12, 1 + (u + .21) * 2.3)
        }
        if (u < -.50 && u > -.84) { half = length * (.04 + (-u - .5) * .46) * (1 - Math.max(0, -u - .76) * 6); fin = true }
        if (u > -.02 && u < .21 && Math.abs(v) > half && Math.abs(v) < half + length * .12 * (1 - Math.abs(u - .06) / .16)) { half += length * .1; fin = true }
        if (half <= 0 || Math.abs(v) > half) continue
        const depth = Math.max(0, 1 - Math.abs(v) / half)
        const mark = Math.sin(u * 17 + f.seed) + Math.sin(v / length * 31 - f.seed)
        const color = mark > .1 ? f.tone : 0
        const eye = u > .29 && u < .40 && Math.abs(v) > half * .42 && Math.abs(v) < half * .9
        const glyph = eye ? glyphs.length - 1 : Math.max(0, Math.min(glyphs.length - 1, Math.floor((fin ? .18 + depth * .43 : .36 + depth * .63) * (glyphs.length - 1))))
        ctx.globalAlpha = eye ? .95 : fin ? .27 + depth * .3 : .44 + depth * .5
        ctx.drawImage(image, glyph * tile, color * tile, tile, tile, col * cell, row * cell, cell - .3, cell - .3)
      }
    }
    ctx.globalAlpha = 1
    if (ripple) {
      const age = time - ripple.start
      ctx.strokeStyle = colors.colors[3] + '66'; ctx.globalAlpha = Math.max(0, 1 - age / 2.8) * .5; ctx.lineWidth = 1
      ctx.beginPath(); ctx.arc(ripple.x, ripple.y, 14 + age * 45, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1
    }
  }
  function paint(now: number) {
    if (!ctx || destroyed || !visible) return
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    if (reveal) {
      const p = Math.min(1, (now - reveal.start) / 680)
      ctx.drawImage(previous, 0, 0, width, height); ctx.save(); ctx.beginPath()
      ctx.arc(reveal.origin.x, reveal.origin.y, Math.max(0, reveal.radius * (1 - (1 - p) ** 3)), 0, Math.PI * 2)
      ctx.clip(); draw(); ctx.restore()
      if (p === 1) reveal = null
    } else draw()
  }
  const running = () => motion && !reduced && visible && !destroyed
  function schedule() { if (frame === null && running()) frame = clock.request(tick) }
  function stop() { if (frame !== null) clock.cancel(frame); frame = null }
  function tick(now: number) {
    frame = null
    if (!running()) return
    if (now - lastPaint >= 1000 / 30) { advance(Math.max(0, Math.min(.075, (now - last) / 1000))); last = now; lastPaint = now; paint(now) }
    schedule()
  }
  function update() { stop(); last = clock.now(); if (!running()) reveal = null; paint(last); schedule() }
  return {
    resize(w: number, h: number, dpr = 1) {
      if (destroyed) return
      const changed = width !== w || height !== h
      width = Math.max(1, w); height = Math.max(1, h)
      ratio = Math.min(1.5, dpr, Math.sqrt(2_500_000 / (width * height)))
      cell = Math.max(8, Math.sqrt(width * height / 13000))
      canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio)
      previous.width = canvas.width; previous.height = canvas.height; atlases.clear(); reveal = null
      if (changed || fish.length === 0) populate()
      paint(clock.now()); schedule()
    },
    setTheme(next: OpsThemeId, origin: Point = { x: width - 70, y: 50 }) {
      if (destroyed || next === theme) return
      if (running() && previousCtx) {
        previousCtx.setTransform(1, 0, 0, 1, 0, 0); previousCtx.drawImage(canvas, 0, 0)
        reveal = { start: clock.now(), origin, radius: Math.max(...[0, width].flatMap(x => [0, height].map(y => Math.hypot(x - origin.x, y - origin.y)))) }
      } else reveal = null
      theme = next; paint(clock.now()); schedule()
    },
    setPointer(value: Point | null) { pointer = value },
    disturb(point: Point) { if (running()) ripple = { ...point, start: time } },
    setMotion(value: boolean) { motion = value; update() },
    setReducedMotion(value: boolean) { reduced = value; update() },
    setVisible(value: boolean) { visible = value; update() },
    destroy() { destroyed = true; stop(); atlases.clear(); fish = []; previous.width = previous.height = 0; canvas.width = canvas.height = 0 },
  }
}
