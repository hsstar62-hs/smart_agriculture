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

    await service.signIn('operator@example.com', 'secret')

    expect(auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'operator@example.com',
      password: 'secret',
    })
    expect(service.session.value).toMatchObject({ user: { id: 'signed-in' } })

    const error = new Error('invalid login credentials')
    auth.signInWithPassword.mockResolvedValueOnce({ data: { session: null }, error })
    await expect(service.signIn('operator@example.com', 'bad')).rejects.toBe(error)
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
})
