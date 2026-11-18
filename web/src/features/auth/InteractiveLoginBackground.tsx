import { useEffect, useRef } from 'react'

interface PixelTile {
  alpha: number
  color: string
  driftX: number
  driftY: number
  phase: number
  size: number
  x: number
  y: number
}

const DESKTOP_BREAKPOINT = 720
const COMPACT_FRAME_INTERVAL = 1000 / 30
const AGRICULTURE_COLORS = ['#27613c', '#609943', '#a1b974', '#c97859']

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value))
}

function randomAt(column: number, row: number) {
  const value = Math.sin(column * 127.1 + row * 311.7) * 43758.5453
  return value - Math.floor(value)
}

function createPixelTiles(width: number, height: number, isCompact: boolean): PixelTile[] {
  const cellSize = isCompact ? 27 : 23
  const edgeWidth = Math.min(width, height) * (isCompact ? 0.2 : 0.22)
  const tiles: PixelTile[] = []

  for (let row = 0; row <= Math.ceil(height / cellSize); row += 1) {
    for (let column = 0; column <= Math.ceil(width / cellSize); column += 1) {
      const x = column * cellSize
      const y = row * cellSize
      const horizontalEdge = clamp(1 - Math.min(x, width - x) / edgeWidth, 0, 1)
      const verticalEdge = clamp(1 - Math.min(y, height - y) / edgeWidth, 0, 1)
      const edgeStrength = Math.max(horizontalEdge, verticalEdge)
      const cornerStrength = horizontalEdge * verticalEdge
      const density = clamp(edgeStrength * 0.46 + cornerStrength * 0.54, 0, 0.97)
      const seed = randomAt(column, row)

      if (seed > density) continue

      const colorSeed = randomAt(column + 83, row - 47)
      const colorIndex = colorSeed > 0.95 ? 3 : colorSeed > 0.63 ? 0 : colorSeed > 0.24 ? 1 : 2
      const sizeSeed = randomAt(column - 31, row + 19)

      tiles.push({
        alpha: 0.12 + edgeStrength * 0.26 + cornerStrength * 0.16,
        color: AGRICULTURE_COLORS[colorIndex],
        driftX: (randomAt(column + 17, row + 5) - 0.5) * 2.4,
        driftY: (randomAt(column - 9, row + 13) - 0.5) * 2.4,
        phase: randomAt(column + 53, row + 29) * Math.PI * 2,
        size: sizeSeed > 0.84 ? 13 : sizeSeed > 0.48 ? 9 : 6,
        x,
        y,
      })
    }
  }

  return tiles
}

export function InteractiveLoginBackground() {
  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const root = rootRef.current
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!root || !canvas || !context) return

    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)')
    let width = window.innerWidth
    let height = window.innerHeight
    let isCompact = width < DESKTOP_BREAKPOINT
    let tiles: PixelTile[] = []
    let frameId = 0
    let isRunning = false
    let lastPaint = 0
    let pointerTargetX = width / 2
    let pointerTargetY = height / 2
    let pointerX = pointerTargetX
    let pointerY = pointerTargetY

    const resize = () => {
      width = Math.max(window.innerWidth, 320)
      height = Math.max(window.innerHeight, 480)
      isCompact = width < DESKTOP_BREAKPOINT
      const pixelRatio = Math.min(window.devicePixelRatio || 1, isCompact ? 1.2 : 1.6)
      canvas.width = Math.round(width * pixelRatio)
      canvas.height = Math.round(height * pixelRatio)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
      tiles = createPixelTiles(width, height, isCompact)
      pointerTargetX = width / 2
      pointerTargetY = height / 2
      pointerX = pointerTargetX
      pointerY = pointerTargetY
    }

    const updatePointer = (event: PointerEvent) => {
      if (event.pointerType === 'touch' && isCompact) return
      pointerTargetX = clamp(event.clientX, 0, width)
      pointerTargetY = clamp(event.clientY, 0, height)
    }

    const resetPointer = () => {
      pointerTargetX = width / 2
      pointerTargetY = height / 2
    }

    const draw = (animate: boolean, timestamp = 0) => {
      pointerX += (pointerTargetX - pointerX) * (animate ? 0.075 : 1)
      pointerY += (pointerTargetY - pointerY) * (animate ? 0.075 : 1)

      const cursorX = (pointerX / width) * 100
      const cursorY = (pointerY / height) * 100
      const offsetX = (pointerX / width - 0.5) * -7
      const offsetY = (pointerY / height - 0.5) * -5
      root.style.setProperty('--cursor-x', `${cursorX.toFixed(2)}%`)
      root.style.setProperty('--cursor-y', `${cursorY.toFixed(2)}%`)
      root.style.setProperty('--parallax-x', `${offsetX.toFixed(2)}px`)
      root.style.setProperty('--parallax-y', `${offsetY.toFixed(2)}px`)

      context.clearRect(0, 0, width, height)
      const elapsed = animate ? timestamp / 1000 : 0
      const influenceRadius = isCompact ? 105 : 190

      for (const tile of tiles) {
        const centerX = tile.x + tile.size / 2
        const centerY = tile.y + tile.size / 2
        const deltaX = centerX - pointerX
        const deltaY = centerY - pointerY
        const distance = Math.hypot(deltaX, deltaY) || 1
        const influence = clamp(1 - distance / influenceRadius, 0, 1)
        const pulse = animate ? 0.88 + Math.sin(elapsed * 0.55 + tile.phase) * 0.12 : 1
        const drift = animate ? Math.sin(elapsed * 0.36 + tile.phase) : 0
        const repel = influence * 5
        const drawX = tile.x + offsetX + tile.driftX * drift + (deltaX / distance) * repel
        const drawY = tile.y + offsetY + tile.driftY * drift + (deltaY / distance) * repel

        context.globalAlpha = Math.min(tile.alpha * pulse * (1 + influence * 0.56), 0.58)
        context.fillStyle = tile.color
        context.fillRect(drawX, drawY, tile.size, tile.size)
      }

      context.globalAlpha = 1
    }

    const animate = (timestamp: number) => {
      if (!isCompact || timestamp - lastPaint >= COMPACT_FRAME_INTERVAL) {
        draw(true, timestamp)
        lastPaint = timestamp
      }
      frameId = window.requestAnimationFrame(animate)
    }

    const start = () => {
      if (isRunning || motionPreference.matches) return
      isRunning = true
      frameId = window.requestAnimationFrame(animate)
    }

    const stop = () => {
      if (!isRunning) return
      isRunning = false
      window.cancelAnimationFrame(frameId)
      frameId = 0
    }

    const handleMotionPreference = () => {
      if (motionPreference.matches) {
        stop()
        resetPointer()
        draw(false)
      } else {
        start()
      }
    }

    resize()
    if (motionPreference.matches) draw(false)
    else start()

    window.addEventListener('resize', resize, { passive: true })
    window.addEventListener('pointermove', updatePointer, { passive: true })
    window.addEventListener('blur', resetPointer)
    motionPreference.addEventListener('change', handleMotionPreference)

    return () => {
      stop()
      window.removeEventListener('resize', resize)
      window.removeEventListener('pointermove', updatePointer)
      window.removeEventListener('blur', resetPointer)
      motionPreference.removeEventListener('change', handleMotionPreference)
    }
  }, [])

  return (
    <div
      aria-hidden="true"
      className="interactive-login-background"
      data-testid="interactive-login-background"
      data-visual="pixel-field"
      ref={rootRef}
    >
      <canvas aria-hidden="true" className="login-pixel-canvas" ref={canvasRef} />
      <div className="login-cursor-glow" />
    </div>
  )
}
