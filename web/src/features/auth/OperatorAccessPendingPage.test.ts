import type { Session } from '@supabase/supabase-js'
import { flushPromises, mount } from '@vue/test-utils'
import { computed, ref } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { describe, expect, it, vi } from 'vitest'
import { authServiceKey } from './authServiceKey'
import OperatorAccessPendingPage from './OperatorAccessPendingPage.vue'
import type { AuthService, OperatorAccessStatus, OperatorAdminStatus } from './vueAuthService'

function setup(initialStatus: OperatorAccessStatus = 'pending') {
  const status = ref(initialStatus)
  const adminStatus = ref<OperatorAdminStatus>('denied')
  const session = ref<Session | null>({ user: { id: 'applicant-1' } } as Session)
  const auth: AuthService = {
    session: computed(() => session.value),
    isLoading: computed(() => false),
    operatorAccessStatus: computed(() => status.value),
    operatorAdminStatus: computed(() => adminStatus.value),
    initialize: vi.fn(async () => undefined),
    signIn: vi.fn(async () => undefined),
    signUp: vi.fn(async () => undefined),
    resendSignupCode: vi.fn(async () => undefined),
    verifySignupCode: vi.fn(async () => undefined),
    refreshOperatorAccess: vi.fn(async () => status.value),
    refreshOperatorAdminAccess: vi.fn(async () => adminStatus.value),
    signOut: vi.fn(async () => {
      session.value = null
      status.value = 'unknown'
    }),
    dispose: vi.fn(),
  }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/ops/access-pending', component: OperatorAccessPendingPage },
      { path: '/ops', component: { template: '<main>运维工作台</main>' } },
      { path: '/ops/login', component: { template: '<main>登录</main>' } },
    ],
  })
  return { auth, router, session, status }
}

async function mountPage(initialStatus: OperatorAccessStatus = 'pending') {
  const context = setup(initialStatus)
  await context.router.push('/ops/access-pending')
  const wrapper = mount(OperatorAccessPendingPage, {
    global: {
      plugins: [context.router],
      provide: { [authServiceKey]: context.auth },
      stubs: { InteractiveLoginBackground: true },
    },
  })
  return { ...context, wrapper }
}

describe('OperatorAccessPendingPage', () => {
  it('explains that verified accounts need manual operator approval', async () => {
    const { wrapper } = await mountPage()

    expect(wrapper.get('h1').text()).toBe('邮箱已验证，等待授权')
    expect(wrapper.text()).toContain('管理员审核并授权后')
    expect(wrapper.get('button').text()).toContain('重新检查权限')

    wrapper.unmount()
  })

  it('shows a recoverable message when the authorization check is unavailable', async () => {
    const { wrapper, auth } = await mountPage('unavailable')
    vi.mocked(auth.refreshOperatorAccess).mockResolvedValueOnce('unavailable')

    await wrapper.get('button.login-submit').trigger('click')
    await flushPromises()

    expect(wrapper.get('[role="alert"]').text()).toContain('暂时无法确认授权状态')
    expect(wrapper.get('button.login-submit').attributes('disabled')).toBeUndefined()

    wrapper.unmount()
  })

  it('opens the operations workspace after a successful permission recheck', async () => {
    const { wrapper, auth, router, status } = await mountPage()
    vi.mocked(auth.refreshOperatorAccess).mockImplementationOnce(async () => {
      status.value = 'allowed'
      return 'allowed'
    })

    await wrapper.get('button.login-submit').trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/ops')
    expect(auth.refreshOperatorAccess).toHaveBeenCalledOnce()

    wrapper.unmount()
  })

  it('signs out and returns the applicant to the login page', async () => {
    const { wrapper, auth, router, session } = await mountPage()

    await wrapper.get('.access-pending-signout').trigger('click')
    await flushPromises()

    expect(auth.signOut).toHaveBeenCalledOnce()
    expect(session.value).toBeNull()
    expect(router.currentRoute.value.fullPath).toBe('/ops/login')

    wrapper.unmount()
  })
})
