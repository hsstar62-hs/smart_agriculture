import { afterEach, describe, expect, it, vi } from 'vitest'
import { createLoginShoalScene } from './loginShoalScene'
import type { SceneClock } from '../ops/fieldShoalScene'

function setup() {
  const ctx = { setTransform: vi.fn(), scale: vi.fn(), fillRect: vi.fn(), fillText: vi.fn(), drawImage: vi.fn(), save: vi.fn(), restore: vi.fn(), beginPath: vi.fn(), arc: vi.fn(), clip: vi.fn(), stroke: vi.fn() } as unknown as CanvasRenderingContext2D
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx)
  let now = 0, id = 0
  const frames = new Map<number, FrameRequestCallback>()
  const clock: SceneClock = {
    now: () => now,
    request: fn => { frames.set(++id, fn); return id },
    cancel: key => { frames.delete(key) },
  }
  const advance = (ms: number) => { now += ms; const current = [...frames.values()]; frames.clear(); current.forEach(fn => fn(now)) }
  const canvas = document.createElement('canvas')
  const scene = createLoginShoalScene(canvas, 'field', clock)!
  scene.resize(1440, 900, 2)
  return { ctx, frames, canvas, scene, advance }
}
afterEach(() => vi.restoreAllMocks())

describe('login character shoal', () => {
  it('stops every loop when hidden, paused, reduced or unmounted', () => {
    const { scene, canvas, frames } = setup()
    expect(canvas.width * canvas.height).toBeLessThan(2_504_000)
    expect(frames.size).toBe(1)
    scene.setVisible(false)
    expect(frames.size).toBe(0)
    scene.setVisible(true)
    expect(frames.size).toBe(1)
    scene.setReducedMotion(true)
    expect(frames.size).toBe(0)
    scene.setReducedMotion(false)
    scene.setMotion(false)
    expect(frames.size).toBe(0)
    scene.setMotion(true)
    expect(frames.size).toBe(1)
    scene.destroy()
    expect(frames.size).toBe(0)
    expect(canvas.width).toBe(0)
    scene.resize(800, 600)
    scene.setTheme('night-shift')
    expect(canvas.width).toBe(0)
    expect(frames.size).toBe(0)
  })
  it('updates the static palette without a reveal and does not restart after a click', () => {
    const { scene, ctx, frames } = setup()
    scene.setReducedMotion(true)
    vi.mocked(ctx.arc).mockClear()
    scene.setTheme('night-shift')
    scene.disturb({ x: 100, y: 100 })
    expect(ctx.arc).not.toHaveBeenCalled()
    expect(frames.size).toBe(0)
    scene.destroy()
  })
  it('settles after a rapidly interrupted reveal', () => {
    const { scene, ctx, advance } = setup()
    scene.setTheme('night-shift')
    advance(150)
    expect(ctx.arc).toHaveBeenCalled()
    scene.setTheme('daylight')
    advance(800)
    vi.mocked(ctx.arc).mockClear()
    advance(50)
    expect(ctx.arc).not.toHaveBeenCalled()
    scene.destroy()
  })
  it('returns a usable fallback when canvas is unavailable', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    expect(createLoginShoalScene(document.createElement('canvas'), 'field')).toBeNull()
  })
})
