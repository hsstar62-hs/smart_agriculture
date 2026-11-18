import { act, render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { InteractiveLoginBackground } from './InteractiveLoginBackground'

const canvasContext = {
  clearRect: vi.fn(),
  fillRect: vi.fn(),
  setTransform: vi.fn(),
}

let nextFrameId = 1
let frameCallbacks = new Map<number, FrameRequestCallback>()

function installMotionPreference(reduced: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: vi.fn().mockReturnValue({
      matches: reduced,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }),
  })
}

function runAnimationFrame() {
  const callbacks = [...frameCallbacks.values()]
  frameCallbacks.clear()
  callbacks.forEach((callback) => callback(16))
}

beforeEach(() => {
  nextFrameId = 1
  frameCallbacks = new Map()
  Object.values(canvasContext).forEach((value) => {
    if (typeof value === 'function' && 'mockClear' in value) value.mockClear()
  })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    canvasContext as unknown as CanvasRenderingContext2D,
  )
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
    const frameId = nextFrameId++
    frameCallbacks.set(frameId, callback)
    return frameId
  })
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((frameId) => {
    frameCallbacks.delete(frameId)
  })
  installMotionPreference(false)
})

describe('InteractiveLoginBackground', () => {
  it('renders a non-interactive pixel field and releases its animation on unmount', () => {
    const { container, getByTestId, unmount } = render(<InteractiveLoginBackground />)

    const canvas = container.querySelector('canvas')
    const background = getByTestId('interactive-login-background')
    expect(canvas).toHaveAttribute('aria-hidden', 'true')
    expect(canvas).toHaveClass('login-pixel-canvas')
    expect(background).toHaveAttribute('data-visual', 'pixel-field')
    expect(container.querySelector('.login-cursor-glow')).toBeInTheDocument()
    expect(window.requestAnimationFrame).toHaveBeenCalledOnce()

    unmount()

    expect(window.cancelAnimationFrame).toHaveBeenCalledOnce()
    expect(frameCallbacks).toHaveLength(0)
  })

  it('smoothly moves the spotlight toward the latest pointer position', () => {
    const { getByTestId } = render(<InteractiveLoginBackground />)
    const background = getByTestId('interactive-login-background')

    window.dispatchEvent(
      new MouseEvent('pointermove', {
        clientX: window.innerWidth * 0.8,
        clientY: window.innerHeight * 0.25,
      }),
    )
    act(() => runAnimationFrame())

    expect(background.style.getPropertyValue('--cursor-x')).not.toBe('50%')
    expect(background.style.getPropertyValue('--cursor-y')).not.toBe('50%')
  })

  it('does not start an animation loop when reduced motion is requested', () => {
    installMotionPreference(true)

    const { container } = render(<InteractiveLoginBackground />)

    expect(container.querySelector('canvas')).toBeInTheDocument()
    expect(window.requestAnimationFrame).not.toHaveBeenCalled()
  })
})
