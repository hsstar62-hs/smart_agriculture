import type { Session } from '@supabase/supabase-js'
import { flushPromises } from '@vue/test-utils'
import { computed, ref } from 'vue'
import { createMemoryHistory } from 'vue-router'
import { describe, expect, it, vi } from 'vitest'
import { createVueRouter } from './router'
import type {
  AuthService,
  OperatorAccessStatus,
  OperatorAdminStatus,
} from '../features/auth/vueAuthService'

function createAuthMock(initialSession: Session | null = null) {
  const session = ref(initialSession)
  const isLoading = ref(false)
  const accessStatus = ref<OperatorAccessStatus>('unknown')
  const adminAccessStatus = ref<OperatorAdminStatus>('unknown')
  const auth: AuthService = {
    session: computed(() => session.value),
    isLoading: computed(() => isLoading.value),
    operatorAccessStatus: computed(() => accessStatus.value),
    operatorAdminStatus: computed(() => adminAccessStatus.value),
    initialize: vi.fn(async () => undefined),
    signIn: vi.fn(async () => undefined),
    signUp: vi.fn(async () => undefined),
    resendSignupCode: vi.fn(async () => undefined),
    verifySignupCode: vi.fn(async () => undefined),
    refreshOperatorAccess: vi.fn(async () => accessStatus.value),
    refreshOperatorAdminAccess: vi.fn(async () => adminAccessStatus.value),
    signOut: vi.fn(async () => undefined),
    dispose: vi.fn(),
  }
  return { auth, session, accessStatus, adminAccessStatus }
}

describe('migration router', () => {
  it('preserves all public and operations URLs', () => {
    const { auth } = createAuthMock()
    const router = createVueRouter(auth, createMemoryHistory(),undefined,async()=>'admin')
    const paths = [
      '/demo',
      '/ops/login',
      '/ops/access-pending',
      '/ui-preview',
      '/ops',
      '/ops/greenhouse',
      '/ops/devices',
      '/ops/alarms',
      '/ops/integrations/mqtt',
      '/ops/account-review',
    ]

    for (const path of paths) {
      expect(router.resolve(path).matched.length, path).toBeGreaterThan(0)
    }
    expect(router.resolve('/demo').meta.requiresAuth).not.toBe(true)
    expect(router.resolve('/ops/login').meta.requiresAuth).not.toBe(true)
    expect(router.resolve('/ops/access-pending').meta.requiresAuth).toBe(true)
    expect(router.resolve('/ops/greenhouse').meta.requiresAuth).toBe(true)
    expect(router.resolve('/ops/account-review').meta.requiresOperatorAdmin).toBe(true)
  })

  it('waits for session restoration before redirecting a protected route', async () => {
    let releaseInitialize!: () => void
    const { auth } = createAuthMock()
    const initialization = new Promise<void>((resolve) => (releaseInitialize = resolve))
    auth.initialize = vi.fn(() => initialization)
    const router = createVueRouter(auth, createMemoryHistory(),undefined,async()=>'admin')
    const navigation = router.push('/ops/alarms')

    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(auth.initialize).toHaveBeenCalledOnce()
    expect(router.currentRoute.value.fullPath).toBe('/')
    releaseInitialize()
    await navigation
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/ops/login')
  })

  it('checks access and job concurrently, once each, when reopening login', async () => {
    const { auth, accessStatus } = createAuthMock({ user: { id: 'operator' } } as Session)
    accessStatus.value = 'allowed'
    let release!: () => void
    const gate = new Promise<void>(resolve => { release = resolve })
    auth.refreshOperatorAccess = vi.fn(async () => { await gate; return accessStatus.value })
    const load = vi.fn(async () => 'grower' as const)
    const router = createVueRouter(auth, createMemoryHistory(), undefined, load)
    const navigation = router.push('/ops/login')
    await flushPromises()
    const started = load.mock.calls.length
    release()
    await navigation
    expect(started).toBe(1)
    expect(auth.refreshOperatorAccess).toHaveBeenCalledOnce()
    expect(load).toHaveBeenCalledOnce()
    expect(router.currentRoute.value.path).toBe('/ops')
  })

  it('keeps an authenticated operator on the requested Ops route', async () => {
    const { auth, accessStatus } = createAuthMock({ user: { id: 'operator-1' } } as Session)
    accessStatus.value = 'allowed'
    const router = createVueRouter(auth, createMemoryHistory(),undefined,async()=>'admin')

    await router.push('/ops')
    await router.push('/ops/devices')
    await router.push('/ops/alarms')
    await flushPromises()

    expect(auth.initialize).toHaveBeenCalledTimes(3)
    expect(auth.refreshOperatorAccess).toHaveBeenCalledOnce()
    expect(router.currentRoute.value.fullPath).toBe('/ops/alarms')
  })

  it.each(['pending', 'unavailable'] as const)(
    'keeps a signed-in %s user out of the Ops shell', async (status) => {
      const { auth, accessStatus } = createAuthMock({ user: { id: 'applicant-1' } } as Session)
      accessStatus.value = status
      const router = createVueRouter(auth, createMemoryHistory(),undefined,async()=>'admin')

      await router.push('/ops/devices')

      expect(router.currentRoute.value.fullPath).toBe('/ops/access-pending')
      expect(auth.refreshOperatorAccess).toHaveBeenCalledOnce()
    },
  )

  it('expires permission reuse and never carries it over to a different session', async () => {
    const { auth, session, accessStatus } = createAuthMock({ user: { id: 'first' } } as Session)
    accessStatus.value = 'allowed'
    const router = createVueRouter(auth, createMemoryHistory(),undefined,async()=>'admin')
    const clock = vi.spyOn(Date, 'now')
    try {
      await router.push('/ops')
      clock.mockReturnValue(Date.now() + 61_000)
      await router.push('/ops/devices')
      expect(auth.refreshOperatorAccess).toHaveBeenCalledTimes(2)
      session.value = { user: { id: 'second' } } as Session
      vi.mocked(auth.refreshOperatorAccess).mockResolvedValueOnce('pending')
      await router.push('/ops/alarms')
      expect(router.currentRoute.value.path).toBe('/ops/access-pending')
    } finally {
      clock.mockRestore()
    }
  })

  it('lets a newly approved pending user enter Ops after a permission recheck', async () => {
    const { auth, accessStatus } = createAuthMock({ user: { id: 'applicant-1' } } as Session)
    auth.refreshOperatorAccess = vi.fn(async (): Promise<OperatorAccessStatus> => {
      accessStatus.value = 'allowed'
      return 'allowed'
    })
    const router = createVueRouter(auth, createMemoryHistory(),undefined,async()=>'admin')

    await router.push('/ops/access-pending')
    await router.push('/ops')
    await router.push('/ops/devices')

    expect(router.currentRoute.value.fullPath).toBe('/ops/devices')
    expect(auth.refreshOperatorAccess).toHaveBeenCalledOnce()
  })

  it('rechecks operator access after the auth service invalidates its cached status', async () => {
    const { auth, accessStatus } = createAuthMock({ user: { id: 'operator-1' } } as Session)
    accessStatus.value = 'allowed'
    auth.refreshOperatorAccess = vi.fn(async (): Promise<OperatorAccessStatus> => {
      accessStatus.value = 'allowed'
      return 'allowed'
    })
    const router = createVueRouter(auth, createMemoryHistory(),undefined,async()=>'admin')

    await router.push('/ops')
    accessStatus.value = 'unknown'
    await router.push('/ops/greenhouse')

    expect(auth.refreshOperatorAccess).toHaveBeenCalledTimes(2)
    expect(router.currentRoute.value.fullPath).toBe('/ops/greenhouse')
  })

  it.each(['denied', 'unavailable'] as const)(
    'redirects an operator with administrator status %s away from account review',
    async (status) => {
      const { auth, accessStatus, adminAccessStatus } = createAuthMock({ user: { id: 'operator-1' } } as Session)
      accessStatus.value = 'allowed'
      adminAccessStatus.value = status
      const router = createVueRouter(auth, createMemoryHistory(),undefined,async()=>'admin')

      await router.push('/ops/account-review')

      expect(auth.refreshOperatorAccess).toHaveBeenCalledTimes(2)
      expect(auth.refreshOperatorAdminAccess).toHaveBeenCalledOnce()
      expect(router.currentRoute.value.fullPath).toBe('/ops')
    },
  )

  it('keeps an administrator on the account review route', async () => {
    const { auth, accessStatus, adminAccessStatus } = createAuthMock({ user: { id: 'admin-1' } } as Session)
    accessStatus.value = 'allowed'
    adminAccessStatus.value = 'allowed'
    const router = createVueRouter(auth, createMemoryHistory(),undefined,async()=>'admin')

    await router.push('/ops/account-review')

    expect(auth.refreshOperatorAccess).toHaveBeenCalledOnce()
    expect(auth.refreshOperatorAdminAccess).toHaveBeenCalledOnce()
    expect(router.currentRoute.value.fullPath).toBe('/ops/account-review')
  })

  it('does not require authentication on demo or login and redirects unknown URLs to demo', async () => {
    const { auth } = createAuthMock()
    const router = createVueRouter(auth, createMemoryHistory(),undefined,async()=>'admin')

    await router.push('/demo')
    expect(auth.initialize).not.toHaveBeenCalled()
    await router.push('/ops/login')
    expect(router.currentRoute.value.fullPath).toBe('/ops/login')
    await router.push('/not-a-route')

    expect(router.currentRoute.value.fullPath).toBe('/demo')
  })
})
