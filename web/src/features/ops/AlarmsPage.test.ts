import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createAlarm, createDashboardSnapshot } from '@/test/factories'
import { opsWorkspaceKey } from './opsVueKeys'

const apiMocks = vi.hoisted(() => ({
  loadDashboard: vi.fn(),
  acknowledgeAlarm: vi.fn(),
  deleteResolvedAlarm: vi.fn(),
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
  apiMocks.deleteResolvedAlarm.mockResolvedValue(undefined)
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

  it('shows at most seven alarms and resets to the first page when filters change', async () => {
    const alarms = Array.from({ length: 9 }, (_, index) =>
      createAlarm({
        id: `alarm-${index + 1}`,
        title: `历史告警 ${index + 1}`,
        status: 'resolved',
        severity: index < 8 ? 'warning' : 'critical',
      }),
    )
    apiMocks.loadDashboard.mockResolvedValue(createDashboardSnapshot({ alarms }))
    const wrapper = await renderPage()

    expect(wrapper.findAll('.alarm-row')).toHaveLength(7)
    expect(wrapper.get('[aria-label="告警分页"]').text()).toContain('第 1 / 2 页')
    await wrapper.get('[aria-label="下一页告警"]').trigger('click')
    expect(wrapper.findAll('.alarm-row')).toHaveLength(2)
    expect(wrapper.text()).toContain('历史告警 9')

    await wrapper.get('select[aria-label="告警严重程度"]').setValue('warning')
    expect(wrapper.findAll('.alarm-row')).toHaveLength(7)
    expect(wrapper.get('[aria-label="告警分页"]').text()).toContain('第 1 / 2 页')
    expect(wrapper.text()).toContain('历史告警 1')

    wrapper.unmount()
  })

  it('deletes only after confirmation and clamps the page after the last item is removed', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    const eightAlarms = Array.from({ length: 8 }, (_, index) =>
      createAlarm({ id: `resolved-${index + 1}`, title: `已处理告警 ${index + 1}`, status: 'resolved' }),
    )
    apiMocks.loadDashboard
      .mockResolvedValueOnce(createDashboardSnapshot({ alarms: eightAlarms }))
      .mockResolvedValueOnce(createDashboardSnapshot({ alarms: eightAlarms.slice(0, 7) }))
    const wrapper = await renderPage()

    await wrapper.get('[aria-label="下一页告警"]').trigger('click')
    expect(wrapper.findAll('.alarm-row')).toHaveLength(1)
    expect(wrapper.text()).toContain('已处理告警 8')
    await wrapper.get('.alarm-delete').trigger('click')
    await flushPromises()

    expect(confirm).toHaveBeenCalledOnce()
    expect(apiMocks.deleteResolvedAlarm).toHaveBeenCalledWith('resolved-8')
    expect(wrapper.find('[aria-label="告警分页"]').exists()).toBe(false)
    expect(wrapper.findAll('.alarm-row')).toHaveLength(7)

    wrapper.unmount()
    confirm.mockRestore()
  })
})
