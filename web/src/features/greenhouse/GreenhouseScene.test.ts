import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createDevice, createGreenhouse } from '@/test/factories'
import type { GreenhouseModel } from '@/features/greenhouse/types'

const sceneMocks = vi.hoisted(() => ({
  create: vi.fn(),
  updateModel: vi.fn(),
  updateOperationalStates: vi.fn(),
  setVisibleLayers: vi.fn(),
  setSelectedDevice: vi.fn(),
  pickDeviceAt: vi.fn(),
  dispose: vi.fn(),
}))

vi.mock('@/features/greenhouse/sceneFactory', () => ({
  createGreenhouseScene: sceneMocks.create,
}))

import GreenhouseScene from './GreenhouseScene.vue'

const greenhouse = createGreenhouse()
const sensor = createDevice({
  id: 'sensor-1',
  greenhouse_id: greenhouse.id,
  name: '西段冠层环境模拟节点',
  hardware_model: 'STM32 + SHT30 + BH1750FVI',
})
const model: GreenhouseModel = {
  greenhouse,
  zones: [
    {
      id: 'bed-1',
      greenhouse_id: greenhouse.id,
      code: 'BED-01',
      name: '栽培垄 1',
      zone_type: 'bed',
      x_start_m: 0,
      y_start_m: 1.2,
      length_m: 80,
      width_m: 0.7,
      height_m: 5.3,
      display_order: 1,
      is_estimate: true,
      created_at: greenhouse.created_at,
    },
  ],
  devices: [sensor],
  sensorChannels: [
    {
      id: 'channel-1',
      device_id: sensor.id,
      channel_code: 'air-temperature',
      metric: 'air_temperature',
      unit: '°C',
      offset_x_m: 0,
      offset_y_m: 0,
      offset_z_m: 0,
      height_reference: 'canopy_air',
      created_at: greenhouse.created_at,
    },
  ],
  placements: [
    {
      device_id: sensor.id,
      greenhouse_id: greenhouse.id,
      zone_id: 'bed-1',
      zone_code: 'BED-01',
      x_m: 13,
      y_m: 1.55,
      z_m: 1.8,
      height_reference: 'canopy',
      position_source: 'auto',
      placement_status: 'proposed',
      location_note: '建议点位',
      updated_at: greenhouse.updated_at,
    },
  ],
}
const layers = { shell: true, cultivation: true, sensors: true, network: true, actuators: true }
const onlineState = [
  {
    device_id: sensor.id,
    status: 'online' as const,
    simulated_at: greenhouse.updated_at,
    minutes_since_seen: 0,
    source: 'simulated' as const,
  },
]

beforeEach(() => {
  vi.clearAllMocks()
  sceneMocks.create.mockReturnValue({
    updateModel: sceneMocks.updateModel,
    updateOperationalStates: sceneMocks.updateOperationalStates,
    setVisibleLayers: sceneMocks.setVisibleLayers,
    setSelectedDevice: sceneMocks.setSelectedDevice,
    pickDeviceAt: sceneMocks.pickDeviceAt,
    dispose: sceneMocks.dispose,
  })
})

describe('GreenhouseScene', () => {
  it('creates the existing scene, synchronizes changed props, and disposes it on unmount', async () => {
    const wrapper = mount(GreenhouseScene, {
      props: {
        model,
        visibleLayers: layers,
        simulatedDeviceStates: onlineState,
        selectedDeviceId: null,
        onDeviceSelect: vi.fn(),
      },
    })

    expect(sceneMocks.create).toHaveBeenCalledWith(
      expect.any(HTMLCanvasElement),
      model,
      expect.objectContaining({ visibleLayers: layers, simulatedDeviceStates: onlineState }),
    )
    const nextModel = { ...model, devices: [{ ...sensor, name: '更新后的温湿度节点' }] }
    const nextLayers = { ...layers, sensors: false }
    const nextStates = [{ ...onlineState[0], status: 'offline' as const }]
    await wrapper.setProps({
      model: nextModel,
      visibleLayers: nextLayers,
      simulatedDeviceStates: nextStates,
      selectedDeviceId: sensor.id,
    })
    await nextTick()

    expect(sceneMocks.updateModel).toHaveBeenCalledWith(nextModel)
    expect(sceneMocks.setVisibleLayers).toHaveBeenCalledWith(nextLayers)
    expect(sceneMocks.updateOperationalStates).toHaveBeenCalledWith(nextStates)
    expect(sceneMocks.setSelectedDevice).toHaveBeenCalledWith(sensor.id)

    wrapper.unmount()
    expect(sceneMocks.dispose).toHaveBeenCalledOnce()
  })

  it('shows the hovered device purpose, zone, coordinates, hardware reference, and simulated state', async () => {
    sceneMocks.pickDeviceAt.mockReturnValue(sensor.id)
    const wrapper = mount(GreenhouseScene, {
      props: {
        model,
        visibleLayers: layers,
        simulatedDeviceStates: onlineState,
        selectedDeviceId: null,
        onDeviceSelect: vi.fn(),
      },
    })
    const canvas = wrapper.get('canvas')
    await canvas.trigger('pointermove', {
      pointerType: 'mouse',
      buttons: 0,
      clientX: 42,
      clientY: 21,
    })

    const tooltip = wrapper.get('[role="tooltip"]')
    expect(tooltip.text()).toContain('西段冠层环境模拟节点')
    expect(tooltip.text()).toContain('空气温度')
    expect(tooltip.text()).toContain('栽培垄 1 · 13m / 1.55m / 1.80m')
    expect(tooltip.text()).toContain('STM32 + SHT30 + BH1750FVI')
    expect(tooltip.text()).toContain('在线（模拟）')

    await canvas.trigger('pointerleave')
    expect(wrapper.find('[role="tooltip"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('shows a readable fallback if WebGL scene initialization fails', async () => {
    sceneMocks.create.mockImplementationOnce(() => {
      throw new Error('WebGL unavailable')
    })
    const wrapper = mount(GreenhouseScene, {
      props: {
        model,
        visibleLayers: layers,
        simulatedDeviceStates: onlineState,
        selectedDeviceId: null,
        onDeviceSelect: vi.fn(),
      },
    })
    await nextTick()
    expect(wrapper.get('[role="status"]').text()).toContain('此浏览器无法创建 WebGL 场景')
    wrapper.unmount()
  })
})
