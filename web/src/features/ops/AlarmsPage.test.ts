import { jobKey } from '../ops/jobs'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { computed, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAlarm, createDashboardSnapshot, createGreenhouse } from '@/test/factories'
import { authServiceKey } from '../auth/authServiceKey'
import type { AuthService } from '../auth/vueAuthService'
import { opsWorkspaceKey } from './opsVueKeys'

const apiMocks = vi.hoisted(() => ({
  loadDashboard: vi.fn(),
  loadAlarmPage: vi.fn(),
  acknowledgeAlarm: vi.fn(),
  deleteResolvedAlarm: vi.fn(),
  resolveAlarm: vi.fn(),
  createSimulatedAlarm: vi.fn(),
  isCurrentUserOperatorAdmin: vi.fn(),
  softDeleteSimulatedAlarm: vi.fn(),
  restoreSimulatedAlarm: vi.fn(),
}))
vi.mock('@/features/dashboard/api', () => apiMocks)

import AlarmsPage from './AlarmsPage.vue'

let mountedWrapper: ReturnType<typeof mount> | null = null

async function renderPage(options: { adminStatus?: 'allowed' | 'denied'; isDemo?: boolean } = {}) {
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
  const auth = {
    session: computed(() => ({ user: { id: 'operator-1' } })),
  } as unknown as AuthService
  apiMocks.isCurrentUserOperatorAdmin.mockResolvedValue(options.adminStatus !== 'denied')
  apiMocks.loadDashboard.mockResolvedValue(
    createDashboardSnapshot({
      greenhouse: createGreenhouse({ is_demo: options.isDemo ?? true }),
      alarms: [],
    }),
  )
  const wrapper = mount(AlarmsPage, {
    global: {
      plugins: [router],
      provide: {
        [jobKey as symbol]: ref('admin'),
        [opsWorkspaceKey as symbol]: workspace,
        [authServiceKey as symbol]: auth,
      },
    },
  })
  mountedWrapper = wrapper
  await router.isReady()
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  vi.clearAllMocks()
  apiMocks.acknowledgeAlarm.mockResolvedValue(undefined)
  apiMocks.resolveAlarm.mockResolvedValue(undefined)
  apiMocks.deleteResolvedAlarm.mockResolvedValue(undefined)
  apiMocks.createSimulatedAlarm.mockResolvedValue('created-alarm')
  apiMocks.softDeleteSimulatedAlarm.mockResolvedValue(new Date().toISOString())
  apiMocks.restoreSimulatedAlarm.mockResolvedValue(undefined)
  apiMocks.loadAlarmPage.mockResolvedValue({
    rows: [
      createAlarm({ id: 'open-warning', title: '土壤湿度偏低', severity: 'warning', status: 'open' }),
      createAlarm({ id: 'active-critical', title: '空气温度偏高', severity: 'critical', status: 'acknowledged' }),
      createAlarm({ id: 'resolved-info', title: '光照提示', severity: 'info', status: 'resolved' }),
    ],
    total: 3,
  })
  apiMocks.loadDashboard.mockResolvedValue(
    createDashboardSnapshot({
      alarms: [],
    }),
  )
})

afterEach(() => {
  mountedWrapper?.unmount()
  mountedWrapper = null
})

describe('AlarmsPage', () => {
  it('filters by severity and status and keeps acknowledge/resolve actions connected to existing APIs', async () => {
    const wrapper = await renderPage()
    expect(wrapper.get('[aria-label="告警管理"]').text()).toContain('空气温度偏高')

    await wrapper.get('select[aria-label="告警严重程度"]').setValue('warning')
    await flushPromises()
    expect(apiMocks.loadAlarmPage).toHaveBeenLastCalledWith('greenhouse-1', {
      page: 1,
      severity: 'warning',
      status: undefined,
    })

    await wrapper.get('select[aria-label="告警严重程度"]').setValue('all')
    await wrapper.get('select[aria-label="告警状态"]').setValue('acknowledged')
    await flushPromises()
    expect(apiMocks.loadAlarmPage).toHaveBeenLastCalledWith('greenhouse-1', {
      page: 1,
      severity: undefined,
      status: 'acknowledged',
    })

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
  })

  it('offers generation only to an administrator viewing a demo greenhouse', async () => {
    const adminPage = await renderPage()
    expect(adminPage.find('[aria-label="生成模拟告警"]').exists()).toBe(true)
    adminPage.unmount()
    mountedWrapper = null

    const nonAdminPage = await renderPage({ adminStatus: 'denied' })
    expect(nonAdminPage.find('[aria-label="生成模拟告警"]').exists()).toBe(false)
    nonAdminPage.unmount()
    mountedWrapper = null

    const realGreenhousePage = await renderPage({ isDemo: false })
    expect(realGreenhousePage.find('[aria-label="生成模拟告警"]').exists()).toBe(false)
  })

  it('generates one server-side alarm and resets both filters to page one', async () => {
    const wrapper = await renderPage()

    await wrapper.get('select[aria-label="告警状态"]').setValue('resolved')
    await wrapper.get('select[aria-label="告警严重程度"]').setValue('critical')
    await flushPromises()
    await wrapper.get('[aria-label="生成模拟告警"]').trigger('click')
    await flushPromises()

    expect(apiMocks.createSimulatedAlarm).toHaveBeenCalledWith('greenhouse-1')
    expect((wrapper.get('select[aria-label="告警状态"]').element as HTMLSelectElement).value).toBe('all')
    expect((wrapper.get('select[aria-label="告警严重程度"]').element as HTMLSelectElement).value).toBe('all')
    expect(apiMocks.loadAlarmPage).toHaveBeenLastCalledWith('greenhouse-1', {
      page: 1,
      severity: undefined,
      status: undefined,
    })
  })

  it('shows seven-row server pages and resets pagination when a filter changes', async () => {
    const rows = Array.from({ length: 7 }, (_, index) => createAlarm({ id: `alarm-${index}` }))
    apiMocks.loadAlarmPage.mockImplementation(async (_greenhouseId: string, filters: { page: number }) => ({
      rows: filters.page === 1 ? rows : [createAlarm({ id: 'alarm-7' })],
      total: 8,
    }))
    const wrapper = await renderPage()
    await flushPromises()

    expect(wrapper.findAll('.alarm-row')).toHaveLength(7)
    expect(wrapper.get('[aria-label="告警分页信息"]').text()).toContain('第 1 / 2 页')
    await wrapper.get('[aria-label="下一页告警"]').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('.alarm-row')).toHaveLength(1)
    expect(apiMocks.loadAlarmPage).toHaveBeenLastCalledWith('greenhouse-1', {
      page: 2,
      severity: undefined,
      status: undefined,
    })

    await wrapper.get('select[aria-label="告警状态"]').setValue('open')
    await flushPromises()
    expect(apiMocks.loadAlarmPage).toHaveBeenLastCalledWith('greenhouse-1', {
      page: 1,
      severity: undefined,
      status: 'open',
    })
  })

  it('deletes only through the simulated alarm RPC and exposes server-timed undo', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    const resolvedSimulation = createAlarm({
      id: 'simulated-resolved',
      title: '模拟土壤告警',
      source: 'simulated',
      status: 'resolved',
    })
    apiMocks.loadAlarmPage.mockResolvedValue({ rows: [resolvedSimulation], total: 1 })
    const wrapper = await renderPage()

    await wrapper.get('[aria-label="删除模拟告警 simulated-resolved"]').trigger('click')
    await flushPromises()
    expect(apiMocks.softDeleteSimulatedAlarm).toHaveBeenCalledWith('simulated-resolved')
    expect(wrapper.get('[role="status"]').text()).toContain('撤销')
    await wrapper.get('[aria-label="撤销删除模拟告警"]').trigger('click')
    await flushPromises()
    expect(apiMocks.restoreSimulatedAlarm).toHaveBeenCalledWith('simulated-resolved')
    wrapper.unmount()
    confirm.mockRestore()
  })

})
