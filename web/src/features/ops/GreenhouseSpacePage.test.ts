import { jobKey } from '../ops/jobs'
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createDevice, createGreenhouse } from '@/test/factories'
import type {
  DevicePlacementRecord,
  GreenhouseLayoutInput,
  GreenhouseModel,
} from '@/features/greenhouse/types'
import { deriveDefaultZones } from '@/features/greenhouse/layout'
import { opsWorkspaceKey } from './opsVueKeys'

const mocks = vi.hoisted(() => ({
  load: vi.fn(),
  saveLayout: vi.fn(),
  saveSnapshot: vi.fn(),
  pickDeviceAt: vi.fn(),
  dispose: vi.fn(),
}))

vi.mock('@/features/ops/greenhouseSpaceApi', () => ({
  loadGreenhouseModel: mocks.load,
  saveGreenhouseLayout: mocks.saveLayout,
}))
vi.mock('@/features/greenhouse/simulationApi', () => ({
  saveSimulatedSnapshot: mocks.saveSnapshot,
}))
vi.mock('@/features/greenhouse/sceneFactory', () => ({
  createGreenhouseScene: vi.fn(() => ({
    updateModel: vi.fn(),
    updateOperationalStates: vi.fn(),
    setVisibleLayers: vi.fn(),
    setSelectedDevice: vi.fn(),
    pickDeviceAt: mocks.pickDeviceAt,
    dispose: mocks.dispose,
  })),
}))

import GreenhouseSpacePage from './GreenhouseSpacePage.vue'

const greenhouse = createGreenhouse()
const climate = createDevice({
  id: 'climate-1',
  greenhouse_id: greenhouse.id,
  code: 'STM32-T01',
  name: '西段冠层环境模拟节点',
  hardware_model: 'STM32F103C8T6 + SHT30 + BH1750FVI（方案参考）',
})
const root = createDevice({
  id: 'root-1',
  greenhouse_id: greenhouse.id,
  code: 'STM32-B01',
  name: '1号垄西段根区模拟节点',
})
const valve = createDevice({
  id: 'valve-1',
  greenhouse_id: greenhouse.id,
  code: 'SIM-VALVE-B01',
  name: '栽培垄 1 灌溉阀模拟设备',
  device_type: 'actuator',
  actuator_type: 'irrigation_valve',
})
const baseModel: GreenhouseModel = {
  greenhouse,
  zones: deriveDefaultZones({
    ...greenhouse,
  }).map((zone, index) => ({
    ...zone,
    id: `zone-${index}`,
    greenhouse_id: greenhouse.id,
    created_at: greenhouse.created_at,
  })),
  devices: [climate, root, valve],
  sensorChannels: [
    {
      id: 'temperature',
      device_id: climate.id,
      channel_code: 'air-temperature',
      metric: 'air_temperature',
      unit: '°C',
      offset_x_m: 0,
      offset_y_m: 0,
      offset_z_m: 0,
      height_reference: 'canopy_air',
      created_at: greenhouse.created_at,
    },
    {
      id: 'humidity',
      device_id: climate.id,
      channel_code: 'air-humidity',
      metric: 'air_humidity',
      unit: '%',
      offset_x_m: 0,
      offset_y_m: 0,
      offset_z_m: 0,
      height_reference: 'canopy_air',
      created_at: greenhouse.created_at,
    },
    {
      id: 'light',
      device_id: climate.id,
      channel_code: 'canopy-light',
      metric: 'light_intensity',
      unit: 'lx',
      offset_x_m: 0,
      offset_y_m: 0,
      offset_z_m: 0,
      height_reference: 'canopy_top',
      created_at: greenhouse.created_at,
    },
    {
      id: 'soil',
      device_id: root.id,
      channel_code: 'root-shallow',
      metric: 'soil_moisture',
      unit: '%',
      offset_x_m: 0,
      offset_y_m: 0,
      offset_z_m: -0.05,
      height_reference: 'root_depth',
      created_at: greenhouse.created_at,
    },
  ],
  placements: [] as DevicePlacementRecord[],
}

function modelFromLayout(layout: GreenhouseLayoutInput): GreenhouseModel {
  const zoneIds = new Map(
    layout.zones.map((zone) => [zone.code, `saved-${zone.code.toLowerCase()}`]),
  )
  return {
    ...baseModel,
    greenhouse: {
      ...greenhouse,
      ...layout.geometry,
      area_m2: layout.geometry.length_m * layout.geometry.usable_width_m,
    },
    zones: layout.zones.map((zone) => ({
      ...zone,
      id: zoneIds.get(zone.code)!,
      greenhouse_id: greenhouse.id,
      created_at: greenhouse.created_at,
    })),
    placements: layout.placements.map((placement) => ({
      ...placement,
      greenhouse_id: greenhouse.id,
      zone_id: placement.zone_code ? (zoneIds.get(placement.zone_code) ?? null) : null,
      updated_at: greenhouse.updated_at,
    })),
  }
}

function mountPage() {
  return mount(GreenhouseSpacePage, {
    global: {
      provide: {
        [jobKey as symbol]: ref('admin'),
        [opsWorkspaceKey as symbol]: { greenhouseId: ref(greenhouse.id) },
      },
    },
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  let persisted: GreenhouseModel | null = null
  mocks.load.mockImplementation(async () => persisted ?? baseModel)
  mocks.saveLayout.mockImplementation(async (_id: string, input: GreenhouseLayoutInput) => {
    persisted = modelFromLayout(input)
  })
  mocks.saveSnapshot.mockResolvedValue(4)
})

describe('GreenhouseSpacePage', () => {
  it('loads saved model values, recalculates geometry, and saves then reads persisted layout back', async () => {
    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.text()).toContain('番茄温室模型')
    expect(wrapper.get('[aria-label="棚内净宽（米）"]').text()).toContain('8.20')
    expect(wrapper.get('.greenhouse-simulation-tag').text()).toContain('模拟数据')

    const bedCount = wrapper.get('input[aria-label="垄数"]')
    await bedCount.setValue('5')
    await flushPromises()
    expect(wrapper.get('[aria-label="棚内净宽（米）"]').text()).toContain('7.00')

    await wrapper.get('input[aria-label="棚长（米）"]').setValue('82')
    await wrapper.get('.greenhouse-heading-actions .greenhouse-button.primary').trigger('click')
    await flushPromises()

    expect(mocks.saveLayout).toHaveBeenCalledOnce()
    expect(mocks.load).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).toContain('布局已保存到本地 Supabase')
    expect((wrapper.get('input[aria-label="棚长（米）"]').element as HTMLInputElement).value).toBe(
      '82',
    )
    wrapper.unmount()
  })

  it('selects a device through scene picking and edits its persisted coordinates', async () => {
    mocks.pickDeviceAt.mockReturnValue(climate.id)
    const wrapper = mountPage()
    await flushPromises()

    await wrapper.get('canvas').trigger('click', { clientX: 20, clientY: 30 })
    await flushPromises()
    expect(wrapper.text()).toContain('西段冠层环境模拟节点')
    const coordinate = wrapper.get('input[aria-label="X 坐标（米）"]')
    await coordinate.setValue('15')
    expect((coordinate.element as HTMLInputElement).value).toBe('15')
    wrapper.unmount()
    expect(mocks.dispose).toHaveBeenCalledOnce()
  })

  it('only uploads the selected simulated scenario after an explicit click and reports guard failures', async () => {
    const wrapper = mountPage()
    await flushPromises()
    await wrapper.get('select[aria-label="模拟情境"]').setValue('high_temperature')
    expect(mocks.saveSnapshot).not.toHaveBeenCalled()

    const uploadButton = wrapper
      .findAll('button.greenhouse-button.primary')
      .find((button) => button.text().includes('上传并替换模拟数据'))
    expect(uploadButton).toBeDefined()
    await uploadButton!.trigger('click')
    await flushPromises()
    expect(mocks.saveSnapshot).toHaveBeenCalledOnce()
    expect(mocks.saveSnapshot.mock.calls[0][0]).toBe(greenhouse.id)
    expect(mocks.saveSnapshot.mock.calls[0][1]).toMatchObject({
      source: 'simulated',
      scenario: 'high_temperature',
    })
    expect(wrapper.text()).toContain('旧的模拟批次已替换')

    mocks.saveSnapshot.mockRejectedValueOnce(new Error('温室模拟数据只能写入本地 Supabase。'))
    await uploadButton!.trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('温室模拟数据只能写入本地 Supabase。')
    wrapper.unmount()
  })
})
