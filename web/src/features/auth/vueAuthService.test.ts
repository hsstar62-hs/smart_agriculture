import type { AuthChangeEvent, Session } from '@supabase/supabase-js'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createAuthService, type AuthApi } from './vueAuthService'

type AuthCallback = (event: AuthChangeEvent, session: Session | null) => void

function createSession(id: string) {
  return { user: { id } } as Session
}

function createAuthMock() {
  let callback: AuthCallback | undefined
  const unsubscribe = vi.fn()
  const auth = {
    onAuthStateChange: vi.fn((next: AuthCallback) => {
      callback = next
      return { data: { subscription: { unsubscribe } } }
    }),
    getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
    signInWithPassword: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
    signUp: vi.fn().mockResolvedValue({ error: null }),
    resend: vi.fn().mockResolvedValue({ error: null }),
    verifyOtp: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
    signOut: vi.fn().mockResolvedValue({ error: null }),
  } satisfies AuthApi

  return {
    auth,
    unsubscribe,
    emit: (event: AuthChangeEvent, session: Session | null) => callback?.(event, session),
  }
}

describe('createAuthService', () => {
  beforeEach(() => vi.clearAllMocks())

  it('restores the session returned by Supabase', async () => {
    const session = createSession('restored')
    const { auth } = createAuthMock()
    auth.getSession.mockResolvedValueOnce({ data: { session }, error: null })
    const service = createAuthService(auth)

    await service.initialize()

    expect(service.session.value).toMatchObject({ user: { id: 'restored' } })
    expect(service.isLoading.value).toBe(false)
  })

  it('treats a failed session restore as anonymous without rejecting initialization', async () => {
    const { auth } = createAuthMock()
    auth.getSession.mockRejectedValueOnce(new Error('session unavailable'))
    const service = createAuthService(auth)

    await expect(service.initialize()).resolves.toBeUndefined()

    expect(service.session.value).toBeNull()
    expect(service.isLoading.value).toBe(false)
  })

  it('keeps a newer auth event when the initial session lookup resolves later', async () => {
    let resolveSession!: (value: { data: { session: Session | null }; error: null }) => void
    const { auth, emit } = createAuthMock()
    auth.getSession.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveSession = resolve
      }),
    )
    const service = createAuthService(auth)
    const initialize = service.initialize()
    const latestSession = createSession('latest-event')

    emit('SIGNED_IN', latestSession)
    resolveSession({ data: { session: createSession('stale-session') }, error: null })
    await initialize

    expect(service.session.value).toMatchObject({ user: { id: 'latest-event' } })
    expect(service.isLoading.value).toBe(false)
  })

  it('shares one initialization and auth subscription across repeated calls', async () => {
    const { auth } = createAuthMock()
    const service = createAuthService(auth)

    await Promise.all([service.initialize(), service.initialize()])

    expect(auth.onAuthStateChange).toHaveBeenCalledOnce()
    expect(auth.getSession).toHaveBeenCalledOnce()
  })

  it('passes sign-in credentials and propagates Supabase errors', async () => {
    const { auth } = createAuthMock()
    const session = createSession('signed-in')
    auth.signInWithPassword.mockResolvedValueOnce({ data: { session }, error: null })
    const service = createAuthService(auth)

    await service.signIn('operator@example.com', 'secret', 'turnstile-token')

    expect(auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'operator@example.com',
      password: 'secret',
      options: { captchaToken: 'turnstile-token' },
    })
    expect(service.session.value).toMatchObject({ user: { id: 'signed-in' } })

    const error = new Error('invalid login credentials')
    auth.signInWithPassword.mockResolvedValueOnce({ data: { session: null }, error })
    await expect(service.signIn('operator@example.com', 'bad', 'turnstile-token')).rejects.toBe(error)
  })

  it('sends the Turnstile token with email signup and signup-code resend', async () => {
    const { auth } = createAuthMock()
    const service = createAuthService(auth)

    await service.signUp('new@example.com', 'long-password', 'signup-captcha')
    await service.resendSignupCode('new@example.com', 'resend-captcha')

    expect(auth.signUp).toHaveBeenCalledWith({
      email: 'new@example.com',
      password: 'long-password',
      options: { captchaToken: 'signup-captcha' },
    })
    expect(auth.resend).toHaveBeenCalledWith({
      type: 'signup',
      email: 'new@example.com',
      options: { captchaToken: 'resend-captcha' },
    })
  })

  it('verifies the email signup code through Supabase Auth', async () => {
    const { auth } = createAuthMock()
    const service = createAuthService(auth)

    await service.verifySignupCode('new@example.com', '001204')

    expect(auth.verifyOtp).toHaveBeenCalledWith({
      email: 'new@example.com',
      token: '001204',
      type: 'signup',
    })
  })

  it('maps the current-user allowlist result to allowed or pending', async () => {
    const { auth } = createAuthMock()
    const checkOperator = vi.fn().mockResolvedValue({ data: true, error: null })
    const service = createAuthService(auth, checkOperator)
    auth.getSession.mockResolvedValueOnce({ data: { session: createSession('operator') }, error: null })
    await service.initialize()

    await expect(service.refreshOperatorAccess()).resolves.toBe('allowed')
    expect(service.operatorAccessStatus.value).toBe('allowed')

    checkOperator.mockResolvedValueOnce({ data: false, error: null })
    await expect(service.refreshOperatorAccess()).resolves.toBe('pending')
    expect(service.operatorAccessStatus.value).toBe('pending')
    expect(checkOperator).toHaveBeenCalledTimes(2)
  })

  it('fails closed when the operator status RPC is unavailable', async () => {
    const { auth } = createAuthMock()
    const checkOperator = vi.fn().mockResolvedValue({ data: null, error: new Error('RPC unavailable') })
    const service = createAuthService(auth, checkOperator)
    auth.getSession.mockResolvedValueOnce({ data: { session: createSession('operator') }, error: null })
    await service.initialize()
    await expect(service.refreshOperatorAccess()).resolves.toBe('unavailable')
    expect(service.operatorAccessStatus.value).toBe('unavailable')
  })

  it('maps the separate administrator RPC to allowed, denied, or unavailable', async () => {
    const { auth } = createAuthMock()
    const checkAdmin = vi.fn()
      .mockResolvedValueOnce({ data: true, error: null })
      .mockResolvedValueOnce({ data: false, error: null })
      .mockResolvedValueOnce({ data: null, error: new Error('RPC unavailable') })
    const service = createAuthService(
      auth,
      vi.fn().mockResolvedValue({ data: true, error: null }),
      checkAdmin,
    )
    auth.getSession.mockResolvedValueOnce({ data: { session: createSession('operator') }, error: null })
    await service.initialize()

    await expect(service.refreshOperatorAdminAccess()).resolves.toBe('allowed')
    expect(service.operatorAdminStatus.value).toBe('allowed')
    await expect(service.refreshOperatorAdminAccess()).resolves.toBe('denied')
    expect(service.operatorAdminStatus.value).toBe('denied')
    await expect(service.refreshOperatorAdminAccess()).resolves.toBe('unavailable')
    expect(service.operatorAdminStatus.value).toBe('unavailable')
    expect(checkAdmin).toHaveBeenCalledTimes(3)
  })

  it('resets the administrator decision when the auth session changes', async () => {
    const { auth, emit } = createAuthMock()
    const service = createAuthService(
      auth,
      vi.fn().mockResolvedValue({ data: true, error: null }),
      vi.fn().mockResolvedValue({ data: true, error: null }),
    )
    auth.getSession.mockResolvedValueOnce({ data: { session: createSession('first') }, error: null })
    await service.initialize()
    await service.refreshOperatorAdminAccess()

    emit('SIGNED_IN', createSession('second'))

    expect(service.operatorAdminStatus.value).toBe('unknown')
  })

  it('does not let a stale administrator response authorize a different session', async () => {
    const { auth, emit } = createAuthMock()
    let resolveAdmin!: (value: { data: boolean; error: null }) => void
    const checkAdmin = vi.fn(() => new Promise<{ data: boolean; error: null }>((resolve) => {
      resolveAdmin = resolve
    }))
    const service = createAuthService(
      auth,
      vi.fn().mockResolvedValue({ data: true, error: null }),
      checkAdmin,
    )
    auth.getSession.mockResolvedValueOnce({ data: { session: createSession('first') }, error: null })
    await service.initialize()

    const check = service.refreshOperatorAdminAccess()
    emit('SIGNED_IN', createSession('second'))
    resolveAdmin({ data: true, error: null })
    await check

    expect(service.operatorAdminStatus.value).toBe('unknown')
  })

  it('resets the cached operator decision when the session changes', async () => {
    const { auth, emit } = createAuthMock()
    const service = createAuthService(auth, vi.fn().mockResolvedValue({ data: true, error: null }))
    auth.getSession.mockResolvedValueOnce({ data: { session: createSession('first') }, error: null })
    await service.initialize()
    await service.refreshOperatorAccess()

    emit('SIGNED_IN', createSession('second'))

    expect(service.operatorAccessStatus.value).toBe('unknown')
  })

  it('does not apply a stale allowlist response after the user signs out', async () => {
    const { auth } = createAuthMock()
    let resolveOperator!: (value: { data: boolean; error: null }) => void
    const checkOperator = vi.fn(() => new Promise<{ data: boolean; error: null }>((resolve) => {
      resolveOperator = resolve
    }))
    const service = createAuthService(auth, checkOperator)
    auth.getSession.mockResolvedValueOnce({ data: { session: createSession('operator') }, error: null })
    await service.initialize()

    const check = service.refreshOperatorAccess()
    await service.signOut()
    resolveOperator({ data: true, error: null })
    await check

    expect(service.session.value).toBeNull()
    expect(service.operatorAccessStatus.value).toBe('unknown')
  })

  it('clears the session after successful sign-out and unsubscribes on dispose', async () => {
    const { auth, unsubscribe } = createAuthMock()
    const session = createSession('signed-in')
    auth.getSession.mockResolvedValueOnce({ data: { session }, error: null })
    const service = createAuthService(auth)
    await service.initialize()

    await service.signOut()
    service.dispose()
    service.dispose()

    expect(auth.signOut).toHaveBeenCalledOnce()
    expect(service.session.value).toBeNull()
    expect(unsubscribe).toHaveBeenCalledOnce()
  })

  it('still clears local access when the cloud logout endpoint fails', async () => {
    const { auth } = createAuthMock()
    auth.getSession.mockResolvedValueOnce({ data: { session: createSession('operator') }, error: null })
    auth.signOut.mockRejectedValueOnce(new Error('service unavailable'))
    const service = createAuthService(auth)
    await service.initialize()
    await expect(service.signOut()).resolves.toBeUndefined()
    expect(service.session.value).toBeNull()
    expect(service.operatorAccessStatus.value).toBe('unknown')
  })

  it('does not trap the user when cloud logout never returns', async () => {
    vi.useFakeTimers()
    const { auth } = createAuthMock()
    auth.getSession.mockResolvedValueOnce({ data: { session: createSession('operator') }, error: null })
    auth.signOut.mockImplementationOnce(() => new Promise(() => {}))
    const service = createAuthService(auth)
    await service.initialize()
    const pending = service.signOut()
    await vi.advanceTimersByTimeAsync(3000)
    await expect(pending).resolves.toBeUndefined()
    expect(service.session.value).toBeNull()
    service.dispose()
    vi.useRealTimers()
  })
})
