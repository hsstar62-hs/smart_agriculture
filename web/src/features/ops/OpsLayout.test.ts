import { jobKey } from '../ops/jobs'
import { flushPromises, mount } from '@vue/test-utils'
import { computed, defineComponent, ref } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Session } from '@supabase/supabase-js'
import { createGreenhouseSummary } from '@/test/factories'
import { authServiceKey } from '../auth/authServiceKey'
import type { AuthService, OperatorAdminStatus } from '../auth/vueAuthService'

const apiMocks = vi.hoisted(() => ({ listGreenhouses: vi.fn(), loadMqttHealth: vi.fn() }))
vi.mock('@/features/dashboard/api', () => ({ listGreenhouses: apiMocks.listGreenhouses, invalidateDashboardCache: vi.fn() }))
vi.mock('@/features/ops/mqttHealth', async (importOriginal) => ({
  ...(await importOriginal()),
  loadMqttHealth: apiMocks.loadMqttHealth,
}))

import OpsLayout from './OpsLayout.vue'

const greenhouse = createGreenhouseSummary()
const Page = defineComponent({ template: '<div>路由页面内容</div>' })

function createAuth(initialAdminStatus: OperatorAdminStatus = 'denied') {
  const session = ref<Session | null>({ user: { email: 'ops@example.test' } } as Session)
  const adminAccessStatus = ref<OperatorAdminStatus>(initialAdminStatus)
  const auth: AuthService = {
    session: computed(() => session.value),
    isLoading: computed(() => false),
    operatorAccessStatus: computed(() => 'allowed'),
    operatorAdminStatus: computed(() => adminAccessStatus.value),
    initialize: vi.fn(async () => undefined),
    signIn: vi.fn(async () => undefined),
    signUp: vi.fn(async () => undefined),
    resendSignupCode: vi.fn(async () => undefined),
    verifySignupCode: vi.fn(async () => undefined),
    refreshOperatorAccess: vi.fn(async () => 'allowed' as const),
    refreshOperatorAdminAccess: vi.fn(async () => adminAccessStatus.value),
    signOut: vi.fn(async () => {
      session.value = null
    }),
    dispose: vi.fn(),
  }
  return { auth, session, adminAccessStatus }
}

async function renderOps(path = '/ops/devices', adminStatus: OperatorAdminStatus = 'denied') {
  const { auth, session } = createAuth(adminStatus)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/ops/login', component: Page },
      {
        path: '/ops',
        component: Page,
        children: [
          { path: '', component: Page },
          { path: 'greenhouse', component: Page },
          { path: 'devices', component: Page },
          { path: 'alarms', component: Page },
          { path: 'integrations/mqtt', component: Page },
          { path: 'account-review', component: Page },
          ...['drills','jobs','audit','history'].map(path=>({path, component:Page})),
        ],
      },
    ],
  })
  await router.push(path)
  const wrapper = mount(OpsLayout, {
    global: { plugins: [router], provide: {
        [jobKey as symbol]: ref(adminStatus==='allowed'?'admin':'director'), [authServiceKey as symbol]: auth } },
  })
  await router.isReady()
  await flushPromises()
  return { router, wrapper, auth, session }
}

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  apiMocks.listGreenhouses.mockResolvedValue([greenhouse])
  apiMocks.loadMqttHealth.mockResolvedValue({
    status: 'ok',
    brokerConnected: true,
    ingestDegraded: false,
    startedAt: '2026-11-12T08:00:00Z',
    lastMessageAt: '2026-11-12T09:00:00Z',
    lastMessageDeviceCode: 'STM32-T01',
    acceptedCount: 1,
    rejectedCount: 0,
  })
})

describe('OpsLayout', () => {
  it('keeps greenhouse space after MQTT in the operations navigation', async () => {
    const { wrapper } = await renderOps()
    const labels = wrapper
      .get('[aria-label="运维导航"]')
      .findAll('.ops-nav-link span')
      .map((element) => element.text())

    expect(labels).toEqual(['总览', '设备管理', '告警', '预警模拟', '历史数据', 'MQTT 接入', '温室空间', '关于我们'])
    expect(wrapper.get('[aria-label="关于我们"]').attributes('href')).toBe('/about.html')
    wrapper.unmount()
  })

  it('shows account review navigation only after administrator status is confirmed', async () => {
    const regularOperator = await renderOps()
    expect(regularOperator.auth.refreshOperatorAdminAccess).toHaveBeenCalledOnce()
    expect(regularOperator.wrapper.find('[aria-label="账号审核"]').exists()).toBe(false)
    regularOperator.wrapper.unmount()

    const administrator = await renderOps('/ops/account-review', 'allowed')
    expect(administrator.wrapper.get('[aria-label="账号审核"]').attributes('href')).toBe(
      '/ops/account-review',
    )
    expect(administrator.wrapper.get('.ops-current-title').text()).toBe('账号审核')
    administrator.wrapper.unmount()
  })

  it('lets desktop users collapse the sidebar without losing navigation labels', async () => {
    const { wrapper } = await renderOps()

    expect(wrapper.get('.ops-shell').classes()).not.toContain('is-sidebar-collapsed')
    await wrapper.get('button[aria-label="折叠导航栏"]').trigger('click')
    expect(wrapper.get('.ops-shell').classes()).toContain('is-sidebar-collapsed')
    expect(wrapper.get('button[aria-label="展开导航栏"]').attributes('aria-expanded')).toBe('false')
    expect(wrapper.get('[aria-label="总览"]').attributes('title')).toBe('总览')

    wrapper.unmount()
  })

  it('shows one greenhouse selector in the global header on the overview too', async () => {
    const { wrapper } = await renderOps('/ops')

    const topbar = wrapper.get('.ops-shell > .ops-main > .ops-sticky-head > .ops-topbar')
    expect(topbar.findAll('select[aria-label="温室"]')).toHaveLength(1)
    expect((topbar.get('select[aria-label="温室"]').element as HTMLSelectElement).value).toBe(
      greenhouse.id,
    )

    wrapper.unmount()
  })

  it('redirects to login immediately after successful sign out', async () => {
    const { router, wrapper, auth, session } = await renderOps()

    await wrapper.get('.ops-logout').trigger('click')
    await flushPromises()

    expect(auth.signOut).toHaveBeenCalledOnce()
    expect(session.value).toBeNull()
    expect(router.currentRoute.value.fullPath).toBe('/ops/login')
    wrapper.unmount()
  })

  it('shows route navigation, the selected greenhouse, simulated-data disclosure, and MQTT state', async () => {
    const { wrapper } = await renderOps()
    expect(wrapper.get('.ops-current-title').text()).toBe('设备管理')
    expect(wrapper.find('.ops-page-title').exists()).toBe(false)
    expect(wrapper.get('[aria-label="运维导航"]').text()).toContain('温室空间')
    expect(wrapper.get('[aria-label="场站信息"]').text()).toContain(greenhouse.name)
    expect(wrapper.get('[aria-label="模拟环境说明"]').text()).toContain('均为模拟数据')
    expect(wrapper.get('[data-state="stale"]').text()).toContain('数据陈旧')

    const callsBeforeGreenhouseRoute = apiMocks.loadMqttHealth.mock.calls.length
    await wrapper.vm.$router.push('/ops/greenhouse')
    await flushPromises()
    expect(wrapper.get('[data-state="simulated"]').text()).toContain('模拟模式')
    expect(apiMocks.loadMqttHealth).toHaveBeenCalledTimes(callsBeforeGreenhouseRoute)
    wrapper.unmount()
  })

  it('opens appearance controls, persists a theme/font change, and supports the mobile menu', async () => {
    const { wrapper } = await renderOps()
    await wrapper.get('button[aria-label="外观设置"]').trigger('click')
    expect(wrapper.get('[role="dialog"][aria-labelledby="ops-appearance-title"]').text()).toContain(
      '外观与可读性',
    )
    await wrapper.get('button[aria-label="选择主题配色 日光暖白"]').trigger('click')
    await wrapper.get('input[aria-label="工作台字号"]').setValue('18')
    expect(wrapper.get('.ops-shell').attributes('data-ops-theme')).toBe('daylight')
    expect(localStorage.getItem('tomato-ops-appearance:v1')).toContain('"fontSize":18')

    await wrapper.get('button[aria-label="打开导航"]').trigger('click')
    expect(wrapper.get('button[aria-label="关闭导航"]').attributes('aria-expanded')).toBe('true')
    expect(wrapper.find('button[aria-label="关闭导航遮罩"]').exists()).toBe(true)
    wrapper.unmount()
  })
})
