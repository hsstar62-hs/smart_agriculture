import type { Session } from '@supabase/supabase-js'
import { flushPromises, mount } from '@vue/test-utils'
import { computed, defineComponent, h, ref } from 'vue'
import { createMemoryHistory } from 'vue-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../App.vue'
import { createVueRouter } from '../../app/router'
import { authServiceKey } from './authServiceKey'
import type { AuthService } from './vueAuthService'

let challengeTokenNumber = 0
const resetChallenge = vi.fn()

function createAuthMock() {
  const session = ref<Session | null>(null)
  const loading = ref(false)
  const accessStatus = ref<'unknown' | 'allowed' | 'pending' | 'unavailable'>('allowed')
  const adminStatus = ref<'unknown' | 'allowed' | 'denied' | 'unavailable'>('denied')
  const auth: AuthService = {
    session: computed(() => session.value),
    isLoading: computed(() => loading.value),
    operatorAccessStatus: computed(() => accessStatus.value),
    operatorAdminStatus: computed(() => adminStatus.value),
    initialize: vi.fn(async () => undefined),
    signIn: vi.fn(async () => {
      session.value = { user: { id: 'operator-1' } } as Session
    }),
    signUp: vi.fn(async () => undefined),
    resendSignupCode: vi.fn(async () => undefined),
    verifySignupCode: vi.fn(async () => {
      session.value = { user: { id: 'applicant-1' } } as Session
      accessStatus.value = 'pending'
    }),
    refreshOperatorAccess: vi.fn(async () => accessStatus.value),
    refreshOperatorAdminAccess: vi.fn(async () => adminStatus.value),
    signOut: vi.fn(async () => undefined),
    dispose: vi.fn(),
  }
  return { auth, session, accessStatus }
}

const TurnstileStub = defineComponent({
  name: 'TurnstileChallenge',
  emits: { verified: (token: string) => token.length > 0 },
  setup(_, { emit, expose }) {
    expose({ reset: resetChallenge })
    return () =>
      h(
        'button',
        {
          'aria-label': '模拟完成人机验证',
          'data-test': 'turnstile-verify',
          type: 'button',
          onClick: () => emit('verified', `turnstile-token-${++challengeTokenNumber}`),
        },
        '模拟完成人机验证',
      )
  },
})

async function mountLogin() {
  const { auth, accessStatus } = createAuthMock()
  const router = createVueRouter(auth, createMemoryHistory(), undefined, async ()=>'grower')
  await router.push('/ops/login')
  const wrapper = mount(App, {
    global: {
      plugins: [router],
      provide: { [authServiceKey]: auth },
      stubs: { InteractiveLoginBackground: true, LoginShoalBackground: true, TurnstileChallenge: TurnstileStub },
    },
  })
  await router.isReady()
  await flushPromises()
  return { auth, accessStatus, router, wrapper }
}

beforeEach(() => {
  challengeTokenNumber = 0
  resetChallenge.mockClear()
  localStorage.clear()
})

describe('LoginPage', () => {
  it('keeps the challenge intact until the auth request finishes and renews it after rejection', async () => {
    const { auth, wrapper } = await mountLogin()
    let rejectRequest!: (error: Error) => void
    vi.mocked(auth.signIn).mockImplementationOnce(() => new Promise((_resolve, reject) => {
      rejectRequest = reject
    }))
    await wrapper.get('input[name="email"]').setValue('operator@example.com')
    await wrapper.get('input[name="password"]').setValue('test-password')
    await wrapper.get('[data-test="turnstile-verify"]').trigger('click')
    resetChallenge.mockClear()
    await wrapper.get('form').trigger('submit')
    expect(auth.signIn).toHaveBeenCalledOnce()
    expect(resetChallenge).not.toHaveBeenCalled()
    await wrapper.get('form').trigger('submit')
    expect(auth.signIn).toHaveBeenCalledOnce()
    rejectRequest(new Error('captcha verification failed'))
    await flushPromises()
    expect(resetChallenge).toHaveBeenCalledOnce()
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('重新验证')
    await wrapper.get('[data-test="turnstile-verify"]').trigger('click')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    wrapper.unmount()
  })
  it('shares day/night preferences without clearing entered credentials', async () => {
    const { auth, wrapper } = await mountLogin()
    await wrapper.get('input[name="email"]').setValue('operator@example.com')
    await wrapper.get('input[name="password"]').setValue('preserved-password')
    await wrapper.get('[aria-label="切换为夜间主题"]').trigger('click')
    expect(wrapper.get('.login-shoal-page').attributes('data-login-theme')).toBe('night-shift')
    expect(localStorage.getItem('tomato-ops-appearance:v1')).toContain('night-shift')
    expect((wrapper.get('input[name="password"]').element as HTMLInputElement).value).toBe('preserved-password')
    await wrapper.get('[aria-label="暂停背景动效"]').trigger('click')
    expect(localStorage.getItem('tomato-ops-scene-motion:v1')).toBe('off')
    expect(auth.signIn).not.toHaveBeenCalled()
    wrapper.unmount()
  })
  it('offers login and operator-account registration tabs', async () => {
    const { wrapper } = await mountLogin()

    expect(wrapper.get('h1').text()).toBe('运维登录')
    expect(wrapper.get('button[aria-pressed="true"]').text()).toContain('登录')
    expect(wrapper.find('button[aria-label="模拟完成人机验证"]').exists()).toBe(true)
    await wrapper.get('button[aria-label="申请运维账号"]').trigger('click')
    expect(wrapper.get('h1').text()).toBe('申请运维账号')
    expect(wrapper.find('input[name="password-confirmation"]').exists()).toBe(true)
    wrapper.unmount()
  })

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

  it('does not submit credentials until a fresh Turnstile challenge is solved', async () => {
    const { auth, wrapper } = await mountLogin()
    await wrapper.get('input[name="email"]').setValue('operator@example.com')
    await wrapper.get('input[name="password"]').setValue('test-password')
    await wrapper.get('form').trigger('submit')

    expect(auth.signIn).not.toHaveBeenCalled()
    expect(wrapper.get('[role="alert"]').text()).toContain('完成人机验证')
    wrapper.unmount()
  })

  it('submits the entered credentials and challenge token into the protected workspace', async () => {
    const { auth, router, wrapper } = await mountLogin()
    await wrapper.get('input[name="email"]').setValue('operator@example.com')
    await wrapper.get('input[name="password"]').setValue('test-password')
    await wrapper.get('[data-test="turnstile-verify"]').trigger('click')
    await wrapper.get('form').trigger('submit')
    await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/ops'), {
      timeout: 5_000,
    })

    expect(auth.signIn).toHaveBeenCalledWith('operator@example.com', 'test-password', 'turnstile-token-1')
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
    await wrapper.get('[data-test="turnstile-verify"]').trigger('click')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(wrapper.get('[role="alert"]').text()).toBe('邮箱或密码不正确')
    expect((email.element as HTMLInputElement).value).toBe('operator@example.com')
    wrapper.unmount()
  })

  it('requires matching passwords before creating an account', async () => {
    const { auth, wrapper } = await mountLogin()
    await wrapper.get('button[aria-label="申请运维账号"]').trigger('click')
    await wrapper.get('input[name="email"]').setValue('new@example.com')
    await wrapper.get('input[name="password"]').setValue('tomato-pass-1')
    await wrapper.get('input[name="password-confirmation"]').setValue('tomato-pass-2')
    await wrapper.get('[data-test="turnstile-verify"]').trigger('click')
    await wrapper.get('form').trigger('submit')

    expect(auth.signUp).not.toHaveBeenCalled()
    expect(wrapper.get('[role="alert"]').text()).toContain('两次输入的密码不一致')
    wrapper.unmount()
  })

  it('requests an eight-digit email code, preserves leading zeroes, and shows manual-approval status', async () => {
    const { auth, router, wrapper } = await mountLogin()
    await wrapper.get('button[aria-label="申请运维账号"]').trigger('click')
    await wrapper.get('input[name="email"]').setValue('new@example.com')
    await wrapper.get('input[name="password"]').setValue('tomato-pass-1')
    await wrapper.get('input[name="password-confirmation"]').setValue('tomato-pass-1')
    await wrapper.get('#full-name').setValue('测试人员')
    await wrapper.get('#job').setValue('grower')
    await wrapper.get('[data-test="turnstile-verify"]').trigger('click')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(auth.signUp).toHaveBeenCalledWith('new@example.com', 'tomato-pass-1', 'turnstile-token-1', expect.objectContaining({requested_job:'grower',full_name:'测试人员'}))
    expect(wrapper.get('h1').text()).toBe('验证邮箱')
    expect(wrapper.text()).toContain('验证码已发送至 new@example.com')
    const code = wrapper.get('input[name="signup-code"]')
    expect(code.attributes('inputmode')).toBe('numeric')
    expect(code.attributes('maxlength')).toBe('8')
    await code.setValue('00000042')
    await wrapper.get('form').trigger('submit')
    await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/ops/access-pending'))

    expect(auth.verifySignupCode).toHaveBeenCalledWith('new@example.com', '00000042')
    expect(wrapper.get('h1').text()).toBe('邮箱已验证，等待授权')
    expect(wrapper.text()).toContain('管理员审核并授权后')
    wrapper.unmount()
  })

  it('filters OTP entry to eight digits and requires a fresh challenge to resend', async () => {
    const { auth, wrapper } = await mountLogin()
    await wrapper.get('button[aria-label="申请运维账号"]').trigger('click')
    await wrapper.get('input[name="email"]').setValue('new@example.com')
    await wrapper.get('input[name="password"]').setValue('tomato-pass-1')
    await wrapper.get('input[name="password-confirmation"]').setValue('tomato-pass-1')
    await wrapper.get('#full-name').setValue('测试人员')
    await wrapper.get('#job').setValue('grower')
    await wrapper.get('[data-test="turnstile-verify"]').trigger('click')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    const code = wrapper.get('input[name="signup-code"]')
    await code.setValue('abc000000429')
    expect((code.element as HTMLInputElement).value).toBe('00000042')
    await wrapper.get('button[aria-label="重新发送验证码"]').trigger('click')
    expect(auth.resendSignupCode).not.toHaveBeenCalled()
    await wrapper.get('[data-test="turnstile-verify"]').trigger('click')
    await wrapper.get('button[aria-label="重新发送验证码"]').trigger('click')
    await flushPromises()

    expect(auth.resendSignupCode).toHaveBeenCalledWith('new@example.com', 'turnstile-token-2')
    expect(wrapper.text()).toContain('验证码已重新发送')
    wrapper.unmount()
  })

  it('keeps invalid or expired codes on the verification step with actionable Chinese guidance', async () => {
    const { auth, router, wrapper } = await mountLogin()
    vi.mocked(auth.verifySignupCode).mockRejectedValueOnce(
      new Error('Token has expired or is invalid'),
    )
    await wrapper.get('button[aria-label="申请运维账号"]').trigger('click')
    await wrapper.get('input[name="email"]').setValue('new@example.com')
    await wrapper.get('input[name="password"]').setValue('tomato-pass-1')
    await wrapper.get('input[name="password-confirmation"]').setValue('tomato-pass-1')
    await wrapper.get('#full-name').setValue('测试人员')
    await wrapper.get('#job').setValue('grower')
    await wrapper.get('[data-test="turnstile-verify"]').trigger('click')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    await wrapper.get('input[name="signup-code"]').setValue('12345678')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/ops/login')
    expect(wrapper.get('h1').text()).toBe('验证邮箱')
    expect(wrapper.get('[role="alert"]').text()).toContain('验证码无效或已过期')
    expect(auth.verifySignupCode).toHaveBeenCalledWith('new@example.com', '12345678')
    wrapper.unmount()
  })

  it('keeps resend rate-limit errors visible on the email-code step', async () => {
    const { auth, router, wrapper } = await mountLogin()
    vi.mocked(auth.resendSignupCode).mockRejectedValueOnce(new Error('Email rate limit exceeded'))
    await wrapper.get('button[aria-label="申请运维账号"]').trigger('click')
    await wrapper.get('input[name="email"]').setValue('new@example.com')
    await wrapper.get('input[name="password"]').setValue('tomato-pass-1')
    await wrapper.get('input[name="password-confirmation"]').setValue('tomato-pass-1')
    await wrapper.get('#full-name').setValue('测试人员')
    await wrapper.get('#job').setValue('grower')
    await wrapper.get('[data-test="turnstile-verify"]').trigger('click')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    await wrapper.get('[data-test="turnstile-verify"]').trigger('click')
    await wrapper.get('button[aria-label="重新发送验证码"]').trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/ops/login')
    expect(wrapper.get('h1').text()).toBe('验证邮箱')
    expect(wrapper.get('[role="alert"]').text()).toContain('操作过于频繁')
    wrapper.unmount()
  })

  it('discards stale results even after a suspended tab returns', async () => {
    const { auth, wrapper } = await mountLogin()
    const clock = vi.spyOn(Date, 'now')
    try {
      await wrapper.get('[data-test="turnstile-verify"]').trigger('click')
      expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeUndefined()
      clock.mockReturnValue(Date.now() + 280_000)
      await wrapper.get('form').trigger('submit')
      expect(auth.signIn).not.toHaveBeenCalled()
      expect(resetChallenge).toHaveBeenCalledOnce()
      expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeDefined()
    } finally {
      clock.mockRestore()
      wrapper.unmount()
    }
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
