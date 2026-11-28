import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createAlarm, createDashboardSnapshot } from '@/test/factories'
import { opsWorkspaceKey } from './opsVueKeys'

const apiMocks = vi.hoisted(() => ({
  loadDashboard: vi.fn(),
  acknowledgeAlarm: vi.fn(),
  resolveAlarm: vi.fn(),
}))
vi.mock('@/features/dashboard/api', () => apiMocks)

import AlarmsPage from './AlarmsPage.vue'

async function renderPage() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/ops/alarms', component: AlarmsPage }],
  })
  await router.push('/ops/alarms')
  const workspace = {
    greenhouses: ref([]),
    greenhouseId: ref('greenhouse-1'),
    isLoading: ref(false),
    error: ref(null),
    retry: vi.fn(),
    setGreenhouseId: vi.fn(),
  }
  const wrapper = mount(AlarmsPage, {
    global: { plugins: [router], provide: { [opsWorkspaceKey as symbol]: workspace } },
  })
  await router.isReady()
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  vi.clearAllMocks()
  apiMocks.acknowledgeAlarm.mockResolvedValue(undefined)
  apiMocks.resolveAlarm.mockResolvedValue(undefined)
  apiMocks.loadDashboard.mockResolvedValue(
    createDashboardSnapshot({
      alarms: [
        createAlarm({
          id: 'open-warning',
          title: '土壤湿度偏低',
          severity: 'warning',
          status: 'open',
        }),
        createAlarm({
          id: 'active-critical',
          title: '空气温度偏高',
          severity: 'critical',
          status: 'acknowledged',
        }),
        createAlarm({
          id: 'resolved-info',
          title: '光照提示',
          severity: 'info',
          status: 'resolved',
        }),
      ],
    }),
  )
})

describe('AlarmsPage', () => {
  it('filters by severity and status and keeps acknowledge/resolve actions connected to existing APIs', async () => {
    const wrapper = await renderPage()
    expect(wrapper.get('[aria-label="告警管理"]').text()).toContain('严重')

    await wrapper.get('select[aria-label="告警严重程度"]').setValue('warning')
    expect(wrapper.get('[aria-label="告警管理"]').text()).toContain('土壤湿度偏低')
    expect(wrapper.get('[aria-label="告警管理"]').text()).not.toContain('空气温度偏高')

    await wrapper.get('select[aria-label="告警严重程度"]').setValue('all')
    await wrapper.get('select[aria-label="告警状态"]').setValue('acknowledged')
    expect(wrapper.get('[aria-label="告警管理"]').text()).toContain('空气温度偏高')
    expect(wrapper.get('[aria-label="告警管理"]').text()).not.toContain('土壤湿度偏低')

    await wrapper.get('select[aria-label="告警状态"]').setValue('all')
    const acknowledgeButton = wrapper
      .findAll('.alarm-action')
      .find((button) => button.text().includes('确认告警'))
    expect(acknowledgeButton).toBeDefined()
    await acknowledgeButton!.trigger('click')
    await flushPromises()
    expect(apiMocks.acknowledgeAlarm).toHaveBeenCalledWith('open-warning')
    const resolveButton = wrapper
      .findAll('.alarm-action')
      .find((button) => button.text().includes('处理完成'))
    expect(resolveButton).toBeDefined()
    await resolveButton!.trigger('click')
    await flushPromises()
    expect(apiMocks.resolveAlarm).toHaveBeenCalledWith('active-critical')
    wrapper.unmount()
  })
})
