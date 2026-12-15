import { jobKey } from '../ops/jobs'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createDashboardSnapshot, createDevice, createSensorReading } from '@/test/factories'
import type { MqttHealth } from '@/features/ops/mqttHealth'
import { opsMqttKey, opsWorkspaceKey } from '../ops/opsVueKeys'

const apiMocks = vi.hoisted(() => ({
  loadDashboard: vi.fn(),
  loadTrendReadings: vi.fn(),
  acknowledgeAlarm: vi.fn(),
  resolveAlarm: vi.fn(),
}))
const chartMocks = vi.hoisted(() => ({ setOption: vi.fn(), resize: vi.fn(), dispose: vi.fn() }))
vi.mock('@/features/dashboard/api', () => apiMocks)
vi.mock('echarts/core', () => ({ use: vi.fn(), init: vi.fn(() => chartMocks) }))

import OpsDashboardPage from './OpsDashboardPage.vue'

const health: MqttHealth = {
  status: 'ok',
  brokerConnected: false,
  ingestDegraded: false,
  startedAt: '2026-11-25T08:00:00Z',
  lastMessageAt: null,
  lastMessageDeviceCode: null,
  acceptedCount: 0,
  rejectedCount: 0,
}

async function renderPage() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/ops', component: OpsDashboardPage },
      { path: '/ops/devices', component: { template: '<main />' } },
      { path: '/ops/alarms', component: { template: '<main />' } },
      { path: '/ops/integrations/mqtt', component: { template: '<main />' } },
    ],
  })
  await router.push('/ops')
  const workspace = {
    greenhouses: ref([]),
    greenhouseId: ref('greenhouse-1'),
    isLoading: ref(false),
    error: ref(null),
    retry: vi.fn(),
    setGreenhouseId: vi.fn(),
  }
  const mqtt = { health: ref(health), isLoading: ref(false), error: ref(null) }
  const wrapper = mount(OpsDashboardPage, {
    global: {
      plugins: [router],
      provide: {
        [jobKey as symbol]: ref('admin'),
        [opsWorkspaceKey as symbol]: workspace,
        [opsMqttKey as symbol]: mqtt,
      },
    },
  })
  await router.isReady()
  await flushPromises()
  return { wrapper, router }
}

beforeEach(() => {
  vi.clearAllMocks()
  apiMocks.loadDashboard.mockResolvedValue(
    createDashboardSnapshot({
      devices: [
        createDevice({ id: 'gateway-1', device_type: 'gateway', status_source: 'simulated' }),
        createDevice({ id: 'device-1', status_source: 'simulated' }),
        createDevice({ id: 'device-2', status: 'offline', status_source: 'simulated' }),
        createDevice({ id: 'device-3', status: 'maintenance', status_source: 'simulated' }),
        createDevice({ id: 'device-4', status_source: 'inventory' }),
      ],
      readings: [
        createSensorReading({ metric: 'air_temperature', value: 24.6 }),
        createSensorReading({ id: 'r2', metric: 'air_humidity', value: 67.2, unit: '%' }),
        createSensorReading({ id: 'r3', metric: 'soil_moisture', value: 42.8, unit: '%' }),
        createSensorReading({ id: 'r4', metric: 'light_intensity', value: 18200, unit: 'lx' }),
      ],
    }),
  )
  apiMocks.loadTrendReadings.mockResolvedValue([
    createSensorReading({ metric: 'air_temperature', value: 24.6 }),
  ])
})

describe('OpsDashboardPage', () => {
  it('presents the overview in grouped environment, trend, operations, and device sections', async () => {
    const { wrapper } = await renderPage()

    expect(wrapper.get('h1').text()).toBe('运维总览')
    expect(wrapper.get('[aria-label="总览主要信息"]').find('.metrics-section-ops').exists()).toBe(true)
    expect(wrapper.get('[aria-label="总览主要信息"]').find('.trend-panel').exists()).toBe(true)
    expect(wrapper.get('[aria-label="现场运行概况"]').find('.ops-summary-card').exists()).toBe(true)
    expect(wrapper.get('[aria-label="设备台账摘要"]').find('.device-panel').exists()).toBe(true)
    expect(wrapper.get('[aria-label="运行数据来源"]').text()).toContain('模拟')

    wrapper.unmount()
  })

  it('shows supplied greenhouse readings, operating counts, and non-hardware MQTT status', async () => {
    const { wrapper } = await renderPage()
    expect(wrapper.get('[aria-label="空气温度当前值"]').text()).toContain('24.6')
    expect(wrapper.get('[aria-label="空气湿度当前值"]').text()).toContain('67.2')
    expect(wrapper.get('[aria-label="土壤湿度当前值"]').text()).toContain('42.8')
    expect(wrapper.get('[aria-label="光照强度当前值"]').text()).toContain('18,200')
    expect(wrapper.get('[aria-label="运行数据来源"]').text()).toContain('模拟')
    expect(wrapper.get('[aria-label="现场运行概况"]').text()).toContain('离线')
    expect(wrapper.get('[aria-label="网关与 MQTT 状态"]').text()).toContain('未连接')
    expect(apiMocks.loadDashboard).toHaveBeenCalledWith(
      'greenhouse-1',
      expect.any(String),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    )
    expect(apiMocks.loadTrendReadings).toHaveBeenCalledWith(
      ['gateway-1', 'device-1', 'device-2', 'device-3', 'device-4'],
      'air_temperature',
      expect.any(String),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    )
    wrapper.unmount()
  })

  it('reloads actual trend readings for the selected metric and time range', async () => {
    const { wrapper } = await renderPage()

    await wrapper.get('#trend-metric').setValue('air_humidity')
    await wrapper.get('button[aria-pressed="false"]').trigger('click')
    await flushPromises()

    expect(apiMocks.loadTrendReadings).toHaveBeenLastCalledWith(
      ['gateway-1', 'device-1', 'device-2', 'device-3', 'device-4'],
      'air_humidity',
      expect.any(String),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    )
    wrapper.unmount()
  })

  it('loads the full trend window once, then requests only an overlapping recent tail', async () => {
    vi.useFakeTimers()
    const initialTimestamp = Date.now() - 10_000
    const initialReading = createSensorReading({
      id: 'initial-trend-reading',
      recorded_at: new Date(initialTimestamp).toISOString(),
    })
    const nextReading = createSensorReading({
      id: 'next-trend-reading',
      recorded_at: new Date(Date.now() + 10_000).toISOString(),
    })
    apiMocks.loadDashboard
      .mockResolvedValueOnce(createDashboardSnapshot({ fetchedAt: new Date().toISOString() }))
      .mockResolvedValueOnce(
        createDashboardSnapshot({ fetchedAt: new Date(Date.now() + 10_000).toISOString() }),
      )
    apiMocks.loadTrendReadings
      .mockResolvedValueOnce([initialReading])
      .mockResolvedValueOnce([nextReading])

    const { wrapper } = await renderPage()
    await vi.advanceTimersByTimeAsync(10_000)
    await flushPromises()

    expect(apiMocks.loadTrendReadings).toHaveBeenCalledTimes(2)
    expect(Date.parse(apiMocks.loadTrendReadings.mock.calls[0]?.[2] ?? '')).toBeLessThan(
      initialTimestamp - 5 * 60_000,
    )
    expect(Date.parse(apiMocks.loadTrendReadings.mock.calls[1]?.[2] ?? '')).toBe(
      initialTimestamp - 5 * 60_000,
    )
    expect(wrapper.get('.trend-panel').text()).toContain('5 分钟窗口中位数')

    wrapper.unmount()
    vi.useRealTimers()
  })

  it('links soil moisture to a simulated pump with hysteresis and an observation state', async () => {
    const snapshot = (soilMoisture: number) =>
      createDashboardSnapshot({
        devices: [
          createDevice(),
          createDevice({
            id: 'sim-pump',
            code: 'SIM-PUMP-01',
            name: '灌溉水泵模拟设备',
            device_type: 'actuator',
            actuator_type: 'water_pump',
            status_source: 'simulated',
          }),
        ],
        readings: [createSensorReading({ metric: 'soil_moisture', value: soilMoisture, unit: '%' })],
      })
    let soilMoisture = 34.8
    apiMocks.loadDashboard.mockImplementation(() => Promise.resolve(snapshot(soilMoisture)))

    const { wrapper } = await renderPage()
    const pumpPanel = wrapper.get('[aria-label="土壤水分与水泵联动"]')
    expect(pumpPanel.find('.ops-pump-state').classes()).toContain('is-running')
    expect(pumpPanel.text()).toContain('水泵运行')
    expect(pumpPanel.text()).toContain('土壤水分 34.8%')

    soilMoisture = 37.2
    await wrapper.get('[aria-label="立即刷新数据"]').trigger('click')
    await flushPromises()
    expect(pumpPanel.find('.ops-pump-state').classes()).toContain('is-running')
    expect(pumpPanel.text()).toContain('保持当前泵机状态并观察')

    soilMoisture = 40.2
    await wrapper.get('[aria-label="立即刷新数据"]').trigger('click')
    await flushPromises()
    expect(pumpPanel.find('.ops-pump-state').classes()).toContain('is-standby')
    expect(pumpPanel.text()).toContain('水泵待机')

    wrapper.unmount()
  })

  it('shows an unknown pump state when the demo greenhouse has no simulated pump', async () => {
    apiMocks.loadDashboard.mockResolvedValue(
      createDashboardSnapshot({
        devices: [createDevice()],
        readings: [createSensorReading({ metric: 'soil_moisture', value: 30, unit: '%' })],
      }),
    )

    const { wrapper } = await renderPage()
    const pumpPanel = wrapper.get('[aria-label="土壤水分与水泵联动"]')
    expect(pumpPanel.find('.ops-pump-state').classes()).toContain('is-unknown')
    expect(pumpPanel.text()).toContain('水泵状态未知')

    wrapper.unmount()
  })

  it('links soil moisture to a simulated pump with hysteresis and an observation state', async () => {
    const snapshot = (soilMoisture: number) =>
      createDashboardSnapshot({
        devices: [
          createDevice(),
          createDevice({
            id: 'sim-pump',
            code: 'SIM-PUMP-01',
            name: '灌溉水泵模拟设备',
            device_type: 'actuator',
            actuator_type: 'water_pump',
            status_source: 'simulated',
          }),
        ],
        readings: [createSensorReading({ metric: 'soil_moisture', value: soilMoisture, unit: '%' })],
      })
    let soilMoisture = 34.8
    apiMocks.loadDashboard.mockImplementation(() => Promise.resolve(snapshot(soilMoisture)))

    const { wrapper } = await renderPage()
    const pumpPanel = wrapper.get('[aria-label="土壤水分与水泵联动"]')
    expect(pumpPanel.find('.ops-pump-state').classes()).toContain('is-running')
    expect(pumpPanel.text()).toContain('水泵运行')
    expect(pumpPanel.text()).toContain('土壤水分 34.8%')

    soilMoisture = 37.2
    await wrapper.get('[aria-label="立即刷新数据"]').trigger('click')
    await flushPromises()
    expect(pumpPanel.find('.ops-pump-state').classes()).toContain('is-running')
    expect(pumpPanel.text()).toContain('保持当前泵机状态并观察')

    soilMoisture = 40.2
    await wrapper.get('[aria-label="立即刷新数据"]').trigger('click')
    await flushPromises()
    expect(pumpPanel.find('.ops-pump-state').classes()).toContain('is-standby')
    expect(pumpPanel.text()).toContain('水泵待机')

    wrapper.unmount()
  })

  it('shows an unknown pump state when the demo greenhouse has no simulated pump', async () => {
    apiMocks.loadDashboard.mockResolvedValue(
      createDashboardSnapshot({
        devices: [createDevice()],
        readings: [createSensorReading({ metric: 'soil_moisture', value: 30, unit: '%' })],
      }),
    )

    const { wrapper } = await renderPage()
    const pumpPanel = wrapper.get('[aria-label="土壤水分与水泵联动"]')
    expect(pumpPanel.find('.ops-pump-state').classes()).toContain('is-unknown')
    expect(pumpPanel.text()).toContain('水泵状态未知')

    wrapper.unmount()
  })

  it('derives the connected-device online rate and shows real gateway and MQTT timestamps', async () => {
    const { wrapper } = await renderPage()

    const onlineRate = wrapper.get('[aria-label="已接入设备在线率"]')
    expect(onlineRate.text()).toContain('50%')
    expect(onlineRate.attributes('aria-valuenow')).toBe('50')
    expect(wrapper.get('[aria-label="网关最近上报"]').attributes('datetime')).toBe(
      '2026-11-12T10:00:00Z',
    )
    expect(wrapper.get('[aria-label="最近 MQTT 消息"]').text()).toContain('等待首条消息')

    wrapper.unmount()
  })

  it('shows no online-rate denominator when every device is inventory-only', async () => {
    apiMocks.loadDashboard.mockResolvedValue(
      createDashboardSnapshot({
        devices: [createDevice({ id: 'planned-1', status_source: 'inventory' })],
      }),
    )
    const { wrapper } = await renderPage()

    const onlineRate = wrapper.get('[aria-label="已接入设备在线率"]')
    expect(onlineRate.text()).toContain('—')
    expect(onlineRate.attributes('aria-valuenow')).toBeUndefined()

    wrapper.unmount()
  })

  it('links overview alarms to their registered devices and the full alarm list', async () => {
    const { wrapper } = await renderPage()
    const alarmPanel = wrapper.get('.ops-alert-card')

    expect(alarmPanel.text()).toContain('空气温湿度节点 · STM32-T01')
    expect(alarmPanel.get('a[href="/ops/alarms"]').text()).toContain('查看全部告警')

    wrapper.unmount()
  })
})
