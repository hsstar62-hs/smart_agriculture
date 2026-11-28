import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createDevice, createGreenhouse } from '@/test/factories'
import type { DeviceSensorChannel, GreenhouseZone } from '@/features/dashboard/types'
import type { GreenhouseModel } from '@/features/greenhouse/types'

const loadGreenhouseModel = vi.hoisted(() => vi.fn())
vi.mock('@/features/greenhouse/api', () => ({ loadGreenhouseModel }))

import GreenhousePlan from './GreenhousePlan.vue'

const greenhouse = createGreenhouse({ id: 'greenhouse-42', length_m: 42, usable_width_m: 3.4 })

function makeModel(): GreenhouseModel {
  const zones: GreenhouseZone[] = [
    {
      id: 'rear-zone',
      greenhouse_id: greenhouse.id,
      code: 'REAR',
      name: '后墙主通道',
      zone_type: 'rear_aisle',
      x_start_m: 0,
      y_start_m: 0,
      length_m: 42,
      width_m: 1.2,
      height_m: 5.3,
      display_order: 0,
      is_estimate: true,
      created_at: '2026-11-19T00:00:00Z',
    },
    {
      id: 'bed-zone',
      greenhouse_id: greenhouse.id,
      code: 'BED-01',
      name: '栽培垄 1',
      zone_type: 'bed',
      x_start_m: 0,
      y_start_m: 1.2,
      length_m: 42,
      width_m: 0.7,
      height_m: 0.15,
      display_order: 1,
      is_estimate: true,
      created_at: '2026-11-19T00:00:00Z',
    },
    {
      id: 'workway-zone',
      greenhouse_id: greenhouse.id,
      code: 'WORKWAY-01',
      name: '作业道',
      zone_type: 'workway',
      x_start_m: 0,
      y_start_m: 1.9,
      length_m: 42,
      width_m: 0.5,
      height_m: 0,
      display_order: 2,
      is_estimate: true,
      created_at: '2026-11-19T00:00:00Z',
    },
  ]
  const sensor = createDevice({ id: 'sensor-1', greenhouse_id: greenhouse.id, name: '冠层节点 E1' })
  const gateway = createDevice({
    id: 'gateway-1',
    greenhouse_id: greenhouse.id,
    code: 'GW-01',
    name: 'ZigBee 网关 GW-01',
    device_type: 'gateway',
    protocol: 'ethernet',
  })
  const actuator = createDevice({
    id: 'actuator-1',
    greenhouse_id: greenhouse.id,
    code: 'SIM-FAN-01',
    name: '循环风机 1',
    device_type: 'actuator',
    actuator_type: 'circulation_fan',
    status_source: 'simulated',
  })
  const placements: GreenhouseModel['placements'] = [
    {
      device_id: sensor.id,
      greenhouse_id: greenhouse.id,
      zone_id: 'bed-zone',
      zone_code: 'BED-01',
      x_m: 10,
      y_m: 1.55,
      z_m: 1.8,
      height_reference: 'canopy',
      position_source: 'auto',
      placement_status: 'proposed',
      location_note: '第1垄冠层',
      updated_at: '2026-11-19T00:00:00Z',
    },
    {
      device_id: gateway.id,
      greenhouse_id: greenhouse.id,
      zone_id: 'rear-zone',
      zone_code: 'REAR',
      x_m: 21,
      y_m: 0.6,
      z_m: 2,
      height_reference: 'structure',
      position_source: 'auto',
      placement_status: 'proposed',
      location_note: '后墙主通道',
      updated_at: '2026-11-19T00:00:00Z',
    },
    {
      device_id: actuator.id,
      greenhouse_id: greenhouse.id,
      zone_id: 'rear-zone',
      zone_code: 'REAR',
      x_m: 5,
      y_m: 0.6,
      z_m: 2.2,
      height_reference: 'structure',
      position_source: 'auto',
      placement_status: 'proposed',
      location_note: '后墙高位',
      updated_at: '2026-11-19T00:00:00Z',
    },
  ]
  const sensorChannels: DeviceSensorChannel[] = [
    {
      id: 'channel-air',
      device_id: sensor.id,
      channel_code: 'air',
      metric: 'air_temperature',
      unit: '°C',
      offset_x_m: 0,
      offset_y_m: 0,
      offset_z_m: 0,
      height_reference: 'canopy_air',
      created_at: '2026-11-19T00:00:00Z',
    },
  ]
  return { greenhouse, zones, devices: [sensor, gateway, actuator], placements, sensorChannels }
}

beforeEach(() => {
  vi.clearAllMocks()
  loadGreenhouseModel.mockResolvedValue(makeModel())
})

describe('GreenhousePlan', () => {
  it('renders model dimensions and lets users filter and inspect estimated devices', async () => {
    const wrapper = mount(GreenhousePlan, { props: { greenhouseId: greenhouse.id } })
    await flushPromises()

    expect(wrapper.text()).toContain('东西向 42m · 棚内净宽 3.4m')
    expect(wrapper.find('[aria-label="温室俯视布局，长度方向42米，净宽方向3.4米"]').exists()).toBe(
      true,
    )
    expect(wrapper.text()).toContain('栽培垄 01 · 700 mm · 2行番茄')
    expect(wrapper.find('button[aria-label="全部 3"]').exists()).toBe(true)

    await wrapper.get('button[aria-label="控制设备 1"]').trigger('click')
    expect(wrapper.findAll('.greenhouse-plan-marker')).toHaveLength(1)
    expect(wrapper.get('.greenhouse-plan-marker').attributes('aria-label')).toContain('循环风机 1')

    await wrapper.get('button[aria-label="全部 3"]').trigger('click')
    await wrapper.get('button[aria-label*="冠层节点 E1"]').trigger('click')
    expect(wrapper.get('[aria-label="估算点位详情"]').text()).toContain('空气温度')
    expect(wrapper.text()).toContain('10m × 1.55m')
    expect(wrapper.text()).toContain('不代表设备已安装或在线')
  })

  it('surfaces a model-loading error without inventing a layout', async () => {
    loadGreenhouseModel.mockRejectedValue(new Error('模型读取失败'))
    const wrapper = mount(GreenhousePlan, { props: { greenhouseId: greenhouse.id } })
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toBe('模型读取失败')
  })
})
