import { afterEach, describe, expect, it, vi } from 'vitest'
import { createFieldShoalScene, type SceneClock } from './fieldShoalScene'

function setup() {
  const context = {
    setTransform: vi.fn(), scale: vi.fn(), fillRect: vi.fn(), fillText: vi.fn(),
    drawImage: vi.fn(), save: vi.fn(), restore: vi.fn(), beginPath: vi.fn(),
    arc: vi.fn(), clip: vi.fn(),
  } as unknown as CanvasRenderingContext2D
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context)
  let now = 0, nextId = 0
  const pending = new Map<number, FrameRequestCallback>()
  const clock: SceneClock = {
    now: () => now,
    request: callback => { const id = ++nextId; pending.set(id, callback); return id },
    cancel: id => { pending.delete(id) },
  }
  const advance = (milliseconds: number) => {
    now += milliseconds
    const callbacks = [...pending.values()]
    pending.clear()
    callbacks.forEach(callback => callback(now))
  }
  const canvas = document.createElement('canvas')
  const scene = createFieldShoalScene(canvas, 'field', clock)!
  scene.resize(1440, 900, 3)
  return { scene, canvas, context, pending, advance }
}

afterEach(() => vi.restoreAllMocks())

describe('agricultural character background lifecycle', () => {
  it('caps resolution and stops scheduling while paused, hidden, reduced or destroyed', () => {
    const { scene, canvas, pending } = setup()
    expect(canvas.width * canvas.height).toBeLessThanOrEqual(2_500_000)
    expect(pending.size).toBe(1)
    scene.setMotion(false)
    expect(pending.size).toBe(0)
    scene.setMotion(true)
    expect(pending.size).toBe(1)
    scene.setVisible(false)
    expect(pending.size).toBe(0)
    scene.setVisible(true)
    scene.setReducedMotion(true)
    expect(pending.size).toBe(0)
    scene.setReducedMotion(false)
    expect(pending.size).toBe(1)
    scene.destroy()
    expect(pending.size).toBe(0)
    expect(canvas.width).toBe(0)
    scene.resize(1000, 800)
    scene.setTheme('daylight')
    expect(canvas.width).toBe(0)
    expect(pending.size).toBe(0)
  })

  it('switches a static scene without running the spatial reveal', () => {
    const { scene, context, pending } = setup()
    scene.setReducedMotion(true)
    vi.mocked(context.arc).mockClear()
    scene.setTheme('night-shift')
    expect(context.arc).not.toHaveBeenCalled()
    expect(context.fillStyle).not.toBeUndefined()
    expect(pending.size).toBe(0)
    scene.destroy()
  })

  it('captures the current composite on interrupted theme changes then settles', () => {
    const { scene, context, advance } = setup()
    scene.setTheme('night-shift', { x: 1300, y: 30 })
    advance(180)
    const draws = vi.mocked(context.drawImage).mock.calls.length
    scene.setTheme('daylight', { x: 800, y: 100 })
    expect(vi.mocked(context.drawImage).mock.calls.length).toBeGreaterThan(draws)
    expect(context.arc).toHaveBeenCalled()
    advance(800)
    vi.mocked(context.arc).mockClear()
    advance(100)
    expect(context.arc).not.toHaveBeenCalled()
    scene.destroy()
  })

  it('leaves normal operations available when Canvas 2D is unavailable', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    expect(createFieldShoalScene(document.createElement('canvas'), 'field')).toBeNull()
  })
})
