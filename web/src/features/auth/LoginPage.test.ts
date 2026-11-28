import type { Session } from '@supabase/supabase-js'
import { flushPromises, mount } from '@vue/test-utils'
import { computed, ref } from 'vue'
import { createMemoryHistory } from 'vue-router'
import { describe, expect, it, vi } from 'vitest'
import App from '../../App.vue'
import { createVueRouter } from '../../app/router'
import { authServiceKey } from './authServiceKey'
import type { AuthService } from './vueAuthService'

function createAuthMock() {
  const session = ref<Session | null>(null)
  const loading = ref(false)
  const auth: AuthService = {
    session: computed(() => session.value),
    isLoading: computed(() => loading.value),
    initialize: vi.fn(async () => undefined),
    signIn: vi.fn(async () => {
      session.value = { user: { id: 'operator-1' } } as Session
    }),
    signOut: vi.fn(async () => undefined),
    dispose: vi.fn(),
  }
  return { auth, session }
}

async function mountLogin() {
  const { auth } = createAuthMock()
  const router = createVueRouter(auth, createMemoryHistory())
  await router.push('/ops/login')
  const wrapper = mount(App, {
    global: {
      plugins: [router],
      provide: { [authServiceKey]: auth },
      stubs: { InteractiveLoginBackground: true },
    },
  })
  await router.isReady()
  await flushPromises()
  return { auth, router, wrapper }
}

describe('LoginPage', () => {
  it('provides labeled email and password inputs with keyboard-friendly autocomplete', async () => {
    const { wrapper } = await mountLogin()
    const email = wrapper.get('input[name="email"]')
    const password = wrapper.get('input[name="password"]')

    expect(wrapper.get('label[for="operator-email"]').text()).toBe('邮箱')
    expect(email.attributes('type')).toBe('email')
    expect(email.attributes('autocomplete')).toBe('username')
    expect(password.attributes('autocomplete')).toBe('current-password')
    expect(email.attributes('required')).toBeDefined()
    wrapper.unmount()
  })

  it('submits the entered credentials and navigates into the protected workspace', async () => {
    const { auth, router, wrapper } = await mountLogin()
    await wrapper.get('input[name="email"]').setValue('operator@example.com')
    await wrapper.get('input[name="password"]').setValue('test-password')
    await wrapper.get('form').trigger('submit')
    await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/ops'))

    expect(auth.signIn).toHaveBeenCalledWith('operator@example.com', 'test-password')
    expect(wrapper.find('.ops-shell').exists()).toBe(true)
    expect(wrapper.find('.ops-current-title').text()).toBe('总览')
    expect(wrapper.get('[aria-label="模拟环境说明"]').text()).toContain('均为模拟数据')
    wrapper.unmount()
  })

  it('keeps the entered email and announces sign-in errors', async () => {
    const { auth, wrapper } = await mountLogin()
    const error = new Error('邮箱或密码不正确')
    vi.mocked(auth.signIn).mockRejectedValueOnce(error)
    const email = wrapper.get('input[name="email"]')
    await email.setValue('operator@example.com')
    await wrapper.get('input[name="password"]').setValue('incorrect')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(wrapper.get('[role="alert"]').text()).toBe('邮箱或密码不正确')
    expect((email.element as HTMLInputElement).value).toBe('operator@example.com')
    wrapper.unmount()
  })

  it('can reveal and hide the password without losing its value', async () => {
    const { wrapper } = await mountLogin()
    const password = wrapper.get('input[name="password"]')
    await password.setValue('tomato-secret')

    await wrapper.get('button[aria-label="显示密码"]').trigger('click')
    expect(password.attributes('type')).toBe('text')
    expect((password.element as HTMLInputElement).value).toBe('tomato-secret')

    await wrapper.get('button[aria-label="隐藏密码"]').trigger('click')
    expect(password.attributes('type')).toBe('password')
    wrapper.unmount()
  })
})
