import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const sceneMocks = vi.hoisted(() => ({
  create: vi.fn(),
  dispose: vi.fn(),
  setSelectedDevice: vi.fn(),
  setVisibleLayers: vi.fn(),
  updateOperationalStates: vi.fn(),
}))

vi.mock('@/features/greenhouse/sceneFactory', () => ({
  createGreenhouseScene: sceneMocks.create,
}))

import GreenhousePreviewScene from './GreenhousePreviewScene.vue'

beforeEach(() => {
  vi.clearAllMocks()
  sceneMocks.create.mockReturnValue({
    dispose: sceneMocks.dispose,
    setSelectedDevice: sceneMocks.setSelectedDevice,
    setVisibleLayers: sceneMocks.setVisibleLayers,
    updateOperationalStates: sceneMocks.updateOperationalStates,
  })
})

describe('GreenhousePreviewScene', () => {
  it('creates the existing scene and disposes it on unmount', () => {
    const wrapper = mount(GreenhousePreviewScene)

    expect(sceneMocks.create).toHaveBeenCalledOnce()
    expect(wrapper.find('canvas[aria-label="可旋转缩放的番茄温室三维模型"]').exists()).toBe(true)

    wrapper.unmount()
    expect(sceneMocks.dispose).toHaveBeenCalledOnce()
  })
})
