import type { Session } from '@supabase/supabase-js'
import { flushPromises } from '@vue/test-utils'
import { computed, ref } from 'vue'
import { createMemoryHistory } from 'vue-router'
import { describe, expect, it, vi } from 'vitest'
import { createVueRouter } from './router'
import type { AuthService } from '../features/auth/vueAuthService'

function createAuthMock(initialSession: Session | null = null) {
  const session = ref(initialSession)
  const isLoading = ref(false)
  const auth: AuthService = {
    session: computed(() => session.value),
    isLoading: computed(() => isLoading.value),
    initialize: vi.fn(async () => undefined),
    signIn: vi.fn(async () => undefined),
    signOut: vi.fn(async () => undefined),
    dispose: vi.fn(),
  }
  return { auth, session }
}

describe('migration router', () => {
  it('preserves all public and operations URLs', () => {
    const { auth } = createAuthMock()
    const router = createVueRouter(auth, createMemoryHistory())
    const paths = [
      '/demo',
      '/ops/login',
      '/ui-preview',
      '/ops',
      '/ops/greenhouse',
      '/ops/devices',
      '/ops/alarms',
      '/ops/integrations/mqtt',
    ]

    for (const path of paths) {
      expect(router.resolve(path).matched.length, path).toBeGreaterThan(0)
    }
    expect(router.resolve('/demo').meta.requiresAuth).not.toBe(true)
    expect(router.resolve('/ops/login').meta.requiresAuth).not.toBe(true)
    expect(router.resolve('/ops/greenhouse').meta.requiresAuth).toBe(true)
  })

  it('waits for session restoration before redirecting a protected route', async () => {
    let releaseInitialize!: () => void
    const { auth } = createAuthMock()
    const initialization = new Promise<void>((resolve) => (releaseInitialize = resolve))
    auth.initialize = vi.fn(() => initialization)
    const router = createVueRouter(auth, createMemoryHistory())
    const navigation = router.push('/ops/alarms')

    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(auth.initialize).toHaveBeenCalledOnce()
    expect(router.currentRoute.value.fullPath).toBe('/')
    releaseInitialize()
    await navigation
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/ops/login')
  })

  it('keeps an authenticated operator on the requested Ops route', async () => {
    const { auth } = createAuthMock({ user: { id: 'operator-1' } } as Session)
    const router = createVueRouter(auth, createMemoryHistory())

    await router.push('/ops')
    await flushPromises()

    expect(auth.initialize).toHaveBeenCalledOnce()
    expect(router.currentRoute.value.fullPath).toBe('/ops')
  })

  it('does not require authentication on demo or login and redirects unknown URLs to demo', async () => {
    const { auth } = createAuthMock()
    const router = createVueRouter(auth, createMemoryHistory())

    await router.push('/demo')
    expect(auth.initialize).not.toHaveBeenCalled()
    await router.push('/ops/login')
    expect(router.currentRoute.value.fullPath).toBe('/ops/login')
    await router.push('/not-a-route')

    expect(router.currentRoute.value.fullPath).toBe('/demo')
  })
})
