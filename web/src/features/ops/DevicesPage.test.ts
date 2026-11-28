import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createAlarm,
  createDashboardSnapshot,
  createDevice,
  createSensorReading,
} from '@/test/factories'
import { opsWorkspaceKey } from './opsVueKeys'

const apiMocks = vi.hoisted(() => ({ loadDashboard: vi.fn() }))
vi.mock('@/features/dashboard/api', () => apiMocks)

import DevicesPage from './DevicesPage.vue'

async function renderPage() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/ops/devices', component: DevicesPage }],
  })
  await router.push('/ops/devices')
  const workspace = {
    greenhouses: ref([]),
    greenhouseId: ref('greenhouse-1'),
    isLoading: ref(false),
    error: ref(null),
    retry: vi.fn(),
    setGreenhouseId: vi.fn(),
  }
  const wrapper = mount(DevicesPage, {
    global: { plugins: [router], provide: { [opsWorkspaceKey as symbol]: workspace } },
  })
  await router.isReady()
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  vi.clearAllMocks()
  apiMocks.loadDashboard.mockResolvedValue(
    createDashboardSnapshot({
      devices: [
        createDevice({
          id: 'online',
          name: '空气温湿度节点',
          code: 'STM32-A01',
          status_source: 'simulated',
        }),
        createDevice({
          id: 'offline',
          name: '土壤湿度节点',
          code: 'STM32-S01',
          status: 'offline',
          status_source: 'simulated',
        }),
        createDevice({
          id: 'maintenance',
          name: '灌溉阀',
          code: 'SIM-V01',
          device_type: 'actuator',
          actuator_type: 'irrigation_valve',
          status: 'maintenance',
          status_source: 'simulated',
        }),
        createDevice({
          id: 'inventory',
          name: '预留节点',
          code: 'PLAN-01',
          status_source: 'inventory',
          signal_strength_dbm: null,
        }),
        createDevice({
          id: 'gateway',
          name: 'ZigBee 网关',
          code: 'GW-01',
          device_type: 'gateway',
        }),
      ],
      alarms: [
        createAlarm({ id: 'offline-alarm-1', device_id: 'offline', status: 'open' }),
        createAlarm({ id: 'offline-alarm-2', device_id: 'offline', status: 'acknowledged' }),
        createAlarm({ id: 'resolved-alarm', device_id: 'online', status: 'resolved' }),
      ],
      readings: [
        createSensorReading({
          id: 'air-temperature-reading',
          device_id: 'online',
          metric: 'air_temperature',
          value: 24.6,
          unit: '°C',
          recorded_at: '2026-11-26T09:00:00Z',
          received_at: '2026-11-26T09:01:00Z',
        }),
        createSensorReading({
          id: 'air-humidity-reading',
          device_id: 'online',
          metric: 'air_humidity',
          value: 68,
          unit: '%',
          recorded_at: '2026-11-26T08:55:00Z',
          received_at: '2026-11-26T08:56:00Z',
        }),
        createSensorReading({
          id: 'other-device-reading',
          device_id: 'offline',
          metric: 'soil_moisture',
          value: 31,
          unit: '%',
        }),
      ],
    }),
  )
})

describe('DevicesPage', () => {
  it('calculates inventory statistics from devices and deduplicates unresolved alarm devices', async () => {
    const wrapper = await renderPage()

    expect(wrapper.get('[aria-label="设备总数"]').text()).toContain('5')
    expect(wrapper.get('[aria-label="在线设备"]').text()).toContain('2')
    expect(wrapper.get('[aria-label="离线设备"]').text()).toContain('1')
    expect(wrapper.get('[aria-label="告警设备"]').text()).toContain('1')
    expect(wrapper.find('[aria-label="设备数量变化趋势"]').exists()).toBe(false)

    wrapper.unmount()
  })

  it('distinguishes simulation provenance from status and combines name, type, protocol, and status filters', async () => {
    const wrapper = await renderPage()
    expect(wrapper.get('[aria-label="设备台账，可横向滚动查看所有字段"]').text()).toContain('在线')
    expect(wrapper.get('[aria-label="设备台账，可横向滚动查看所有字段"]').text()).toContain('模拟')
    expect(wrapper.text()).toContain('离线')
    expect(wrapper.text()).toContain('维护中')
    expect(wrapper.get('table').text()).toContain('未接入')
    expect(wrapper.findAll('.ops-device-type-card')).toHaveLength(5)
    expect(wrapper.find('.ops-device-type-card.is-sensor-node').text()).toBe('采集节点')
    expect(wrapper.find('.ops-device-type-card.is-actuator').text()).toBe('执行器')
    expect(wrapper.find('.ops-device-type-card.is-gateway').text()).toBe('网关')

    await wrapper.get('input[aria-label="搜索设备"]').setValue('STM32-S01')
    expect(wrapper.findAll('tbody tr')).toHaveLength(1)
    expect(wrapper.get('tbody').text()).toContain('土壤湿度节点')

    await wrapper.get('input[aria-label="搜索设备"]').setValue('')
    await wrapper.get('select[aria-label="设备类型"]').setValue('actuator')
    expect(wrapper.findAll('tbody tr')).toHaveLength(1)
    expect(wrapper.get('tbody').text()).toContain('灌溉阀')

    await wrapper.get('select[aria-label="设备类型"]').setValue('all')
    await wrapper.get('select[aria-label="通信协议"]').setValue('zigbee')
    await wrapper.get('select[aria-label="设备状态"]').setValue('alarm')
    expect(wrapper.findAll('tbody tr')).toHaveLength(1)
    expect(wrapper.get('tbody').text()).toContain('土壤湿度节点')

    await wrapper.get('select[aria-label="通信协议"]').setValue('all')
    await wrapper.get('select[aria-label="设备状态"]').setValue('not_connected')
    expect(wrapper.findAll('tbody tr')).toHaveLength(1)
    expect(wrapper.get('tbody').text()).toContain('预留节点')
    wrapper.unmount()
  })

  it('shows and filters the Wokwi simulator as a separate Wi-Fi device', async () => {
    apiMocks.loadDashboard.mockResolvedValue(createDashboardSnapshot({
      devices: [createDevice({
        id: 'wokwi-esp32',
        name: 'Wokwi ESP32 仿真传感节点',
        code: 'SIM-ESP32-01',
        protocol: 'wifi',
        hardware_model: 'Wokwi ESP32 仿真设备',
        gateway_id: null,
        status: 'offline',
        status_source: 'inventory',
      })],
      alarms: [],
      readings: [],
    }))
    const wrapper = await renderPage()

    expect(wrapper.get('tbody').text()).toContain('Wi-Fi')
    expect(wrapper.get('select[aria-label="通信协议"]').text()).toContain('Wi-Fi')
    await wrapper.get('select[aria-label="通信协议"]').setValue('wifi')
    expect(wrapper.findAll('tbody tr')).toHaveLength(1)
    expect(wrapper.get('tbody').text()).toContain('SIM-ESP32-01')

    wrapper.unmount()
  })

  it('paginates the real inventory and resets to the first page after filtering', async () => {
    const devices = Array.from({ length: 12 }, (_, index) =>
      createDevice({
        id: `device-${index + 1}`,
        code: `NODE-${String(index + 1).padStart(2, '0')}`,
        name: `采集节点 ${index + 1}`,
      }),
    )
    apiMocks.loadDashboard.mockResolvedValue(createDashboardSnapshot({ devices, alarms: [], readings: [] }))
    const wrapper = await renderPage()

    expect(wrapper.findAll('tbody tr')).toHaveLength(10)
    expect(wrapper.text()).toContain('第 1 / 2 页')
    await wrapper.get('button[aria-label="下一页"]').trigger('click')
    expect(wrapper.findAll('tbody tr')).toHaveLength(2)
    expect(wrapper.get('tbody').text()).toContain('采集节点 12')

    await wrapper.get('select[aria-label="每页显示数量"]').setValue('25')
    expect(wrapper.findAll('tbody tr')).toHaveLength(12)
    await wrapper.get('input[aria-label="搜索设备"]').setValue('NODE-01')
    expect(wrapper.findAll('tbody tr')).toHaveLength(1)
    expect(wrapper.text()).toContain('第 1 / 1 页')

    wrapper.unmount()
  })

  it('shows device-specific sensor history and actuator status without borrowing another device readings', async () => {
    const wrapper = await renderPage()
    await wrapper.get('button[aria-label="查看详情：空气温湿度节点"]').trigger('click')

    const drawer = document.body.querySelector(
      '[role="dialog"][aria-label="空气温湿度节点设备详情"]',
    )
    expect(drawer?.textContent).toContain('24.6 °C')
    expect(drawer?.textContent).toContain('68 %')
    expect(drawer?.textContent).not.toContain('31 %')
    expect(drawer?.textContent).toContain('近期上报记录')

    document.body.querySelector<HTMLButtonElement>('button[aria-label="关闭设备详情"]')?.click()
    await flushPromises()
    await wrapper.get('button[aria-label="查看详情：灌溉阀"]').trigger('click')
    const actuatorDrawer = document.body.querySelector(
      '[role="dialog"][aria-label="灌溉阀设备详情"]',
    )
    expect(actuatorDrawer?.textContent).toContain('执行器运行状态')
    expect(actuatorDrawer?.textContent).toContain('维护中')
    expect(actuatorDrawer?.textContent).toContain('执行器不提供传感器读数')
    expect(actuatorDrawer?.textContent).not.toContain('24.6 °C')

    wrapper.unmount()
  })

  it('uses actual last-seen and RSSI values and explains that device creation is unavailable', async () => {
    const wrapper = await renderPage()
    expect(wrapper.get('tbody').text()).toContain('-51 dBm')
    expect(wrapper.get('tbody').text()).toContain('无信号数据')

    await wrapper.get('button[aria-label="添加设备"]').trigger('click')
    expect(wrapper.get('[role="status"]').text()).toContain('暂不支持在网页端录入设备')
    expect(apiMocks.loadDashboard).toHaveBeenCalledTimes(1)

    wrapper.unmount()
  })
})
