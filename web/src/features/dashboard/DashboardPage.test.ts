import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createDashboardSnapshot,
  createGreenhouseSummary,
  createSensorReading,
} from '@/test/factories'

const apiMocks = vi.hoisted(() => ({
  listGreenhouses: vi.fn(),
  loadDashboard: vi.fn(),
}))
const chartMocks = vi.hoisted(() => ({
  setOption: vi.fn(),
  resize: vi.fn(),
  dispose: vi.fn(),
}))
vi.mock('@/features/dashboard/api', () => apiMocks)
vi.mock('echarts/core', () => ({ use: vi.fn(), init: vi.fn(() => chartMocks) }))

import DemoDashboardPage from './DemoDashboardPage.vue'

const greenhouse = createGreenhouseSummary()

async function mountDemo() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/demo', component: DemoDashboardPage },
      { path: '/ops/login', component: { template: '<main>登录</main>' } },
    ],
  })
  await router.push('/demo')
  const wrapper = mount(DemoDashboardPage, { global: { plugins: [router] } })
  await router.isReady()
  await flushPromises()
  return { router, wrapper }
}

beforeEach(() => {
  vi.clearAllMocks()
  apiMocks.listGreenhouses.mockResolvedValue([greenhouse])
  apiMocks.loadDashboard.mockResolvedValue(createDashboardSnapshot())
})

describe('DemoDashboardPage', () => {
  it('loads the selected greenhouse and presents supplied readings, devices, and alarms', async () => {
    apiMocks.loadDashboard.mockResolvedValue(
      createDashboardSnapshot({
        readings: [
          createSensorReading({ metric: 'air_temperature', value: 22.1 }),
          createSensorReading({ metric: 'air_humidity', value: 65, unit: '%' }),
          createSensorReading({ metric: 'soil_moisture', value: 36, unit: '%' }),
          createSensorReading({ metric: 'light_intensity', value: 9100, unit: 'lx' }),
        ],
      }),
    )
    const { wrapper } = await mountDemo()

    expect(wrapper.get('h1').text()).toBe('运城番茄示范温室')
    expect(wrapper.get('a[href="/ops/login"]').text()).toBe('运维登录')
    expect(wrapper.get('[aria-label="空气温度当前值"]').text()).toContain('22.1')
    expect(wrapper.get('[aria-label="空气湿度当前值"]').text()).toContain('65')
    expect(wrapper.get('[aria-label="土壤湿度当前值"]').text()).toContain('36')
    expect(wrapper.get('[aria-label="光照强度当前值"]').text()).toContain('9,100')
    expect(wrapper.get('[role="img"]').attributes('aria-label')).toBe('空气温度趋势图')
    expect(wrapper.text()).toContain('空气温湿度节点')
    expect(wrapper.text()).toContain('土壤湿度偏低')
    expect(wrapper.find('button.alarm-action').exists()).toBe(false)
    expect(apiMocks.loadDashboard).toHaveBeenCalledWith(
      'greenhouse-1',
      expect.any(String),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    )
    wrapper.unmount()
  })

  it('keeps other sections visible when the supplied snapshot has no readings', async () => {
    apiMocks.loadDashboard.mockResolvedValue(createDashboardSnapshot({ readings: [] }))
    const { wrapper } = await mountDemo()

    expect(wrapper.text()).toContain('暂无传感器读数')
    expect(wrapper.text()).toContain('设备状态')
    expect(wrapper.text()).toContain('告警记录')
    wrapper.unmount()
  })

  it('shows an initial data error and lets the operator retry', async () => {
    apiMocks.loadDashboard
      .mockRejectedValueOnce(new Error('数据服务不可用'))
      .mockResolvedValueOnce(createDashboardSnapshot())
    const { wrapper } = await mountDemo()

    expect(wrapper.get('[role="alert"]').text()).toContain('数据服务不可用')
    await wrapper.get('button[aria-label="重试"]').trigger('click')
    await vi.waitFor(() => expect(wrapper.find('h1').exists()).toBe(true))
    expect(apiMocks.loadDashboard).toHaveBeenCalledTimes(2)
    wrapper.unmount()
  })
})
