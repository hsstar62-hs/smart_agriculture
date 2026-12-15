import { computed, ref, type ComputedRef } from 'vue'
import type { AuthChangeEvent, Session } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase/client'

export interface AuthApi {
  onAuthStateChange(callback: (event: AuthChangeEvent, session: Session | null) => void): {
    data: { subscription: { unsubscribe(): void } }
  }
  getSession(): Promise<{ data: { session: Session | null }; error: Error | null }>
  signInWithPassword(credentials: {
    email: string
    password: string
    options?: { captchaToken?: string }
  }): Promise<{ data: { session: Session | null }; error: Error | null }>
  signUp(credentials: {
    email: string
    password: string
    options: { captchaToken: string; data?: Record<string,string> }
  }): Promise<{ error: Error | null }>
  resend(credentials: {
    type: 'signup'
    email: string
    options: { captchaToken: string }
  }): Promise<{ error: Error | null }>
  verifyOtp(credentials: {
    email: string
    token: string
    type: 'signup'
  }): Promise<{ data: { session: Session | null }; error: Error | null }>
  signOut(): Promise<{ error: Error | null }>
}

export type OperatorAccessStatus = 'unknown' | 'allowed' | 'pending' | 'unavailable'
export type OperatorAdminStatus = 'unknown' | 'allowed' | 'denied' | 'unavailable'

export type OperatorAccessCheck = () => Promise<{
  data: boolean | null
  error: Error | null
}>

export type OperatorAdminAccessCheck = OperatorAccessCheck

export interface AuthService {
  session: ComputedRef<Session | null>
  isLoading: ComputedRef<boolean>
  operatorAccessStatus: ComputedRef<OperatorAccessStatus>
  operatorAdminStatus: ComputedRef<OperatorAdminStatus>
  initialize(): Promise<void>
  signIn(email: string, password: string, captchaToken: string): Promise<void>
  signUp(email: string, password: string, captchaToken: string, profile?: Record<string,string>): Promise<void>
  resendSignupCode(email: string, captchaToken: string): Promise<void>
  verifySignupCode(email: string, code: string): Promise<void>
  refreshOperatorAccess(): Promise<OperatorAccessStatus>
  refreshOperatorAdminAccess(): Promise<OperatorAdminStatus>
  signOut(): Promise<void>
  dispose(): void
}

export function createAuthService(
  auth: AuthApi = supabase.auth,
  checkOperator: OperatorAccessCheck = async () => await supabase.rpc('current_user_is_operator'),
  checkOperatorAdmin: OperatorAdminAccessCheck = async () =>
    await supabase.rpc('current_user_is_operator_admin'),
): AuthService {
  const currentSession = ref<Session | null>(null)
  const loading = ref(true)
  const accessStatus = ref<OperatorAccessStatus>('unknown')
  const adminStatus = ref<OperatorAdminStatus>('unknown')
  let initialization: Promise<void> | undefined
  let authRevision = 0
  let disposed = false
  let unsubscribe: (() => void) | undefined

  function initialize(): Promise<void> {
    if (initialization) return initialization
    if (disposed) return Promise.resolve()

    const {
      data: { subscription },
    } = auth.onAuthStateChange((_event, nextSession) => {
      if (disposed) return
      authRevision += 1
      currentSession.value = nextSession
      accessStatus.value = 'unknown'
      adminStatus.value = 'unknown'
      loading.value = false
    })
    unsubscribe = () => subscription.unsubscribe()

    const revisionAtRequest = authRevision
    initialization = auth
      .getSession()
      .then(({ data, error }) => {
        if (disposed || authRevision !== revisionAtRequest) return
        currentSession.value = error ? null : data.session
      })
      .catch(() => {
        if (!disposed && authRevision === revisionAtRequest) currentSession.value = null
      })
      .finally(() => {
        if (!disposed && authRevision === revisionAtRequest) loading.value = false
      })

    return initialization
  }

  async function signIn(email: string, password: string, captchaToken: string): Promise<void> {
    authRevision += 1
    accessStatus.value = 'unknown'
    adminStatus.value = 'unknown'
    const { data, error } = await auth.signInWithPassword({
      email,
      password,
      options: { captchaToken },
    })
    if (error) throw error
    currentSession.value = data.session
  }

  async function signUp(email: string, password: string, captchaToken: string, profile?: Record<string,string>): Promise<void> {
    const { error } = await auth.signUp({
      email,
      password,
      options: { captchaToken, ...(profile ? { data: profile } : {}) },
    })
    if (error) throw error
  }

  async function resendSignupCode(email: string, captchaToken: string): Promise<void> {
    const { error } = await auth.resend({
      type: 'signup',
      email,
      options: { captchaToken },
    })
    if (error) throw error
  }

  async function verifySignupCode(email: string, code: string): Promise<void> {
    const { data, error } = await auth.verifyOtp({
      email,
      token: code,
      type: 'signup',
    })
    if (error) throw error
    if (data.session) currentSession.value = data.session
  }

  async function refreshOperatorAccess(): Promise<OperatorAccessStatus> {
    const session = currentSession.value
    if (!session) {
      accessStatus.value = 'unknown'
      return 'unknown'
    }

    const revisionAtRequest = authRevision
    try {
      const { data, error } = await checkOperator()
      if (disposed || revisionAtRequest !== authRevision) return accessStatus.value
      const status: OperatorAccessStatus = error || typeof data !== 'boolean'
        ? 'unavailable'
        : data
          ? 'allowed'
          : 'pending'
      accessStatus.value = status
      return status
    } catch {
      if (disposed || revisionAtRequest !== authRevision) return accessStatus.value
      accessStatus.value = 'unavailable'
      return 'unavailable'
    }
  }

  async function refreshOperatorAdminAccess(): Promise<OperatorAdminStatus> {
    const session = currentSession.value
    if (!session) {
      adminStatus.value = 'unknown'
      return 'unknown'
    }

    const revisionAtRequest = authRevision
    try {
      const { data, error } = await checkOperatorAdmin()
      if (disposed || revisionAtRequest !== authRevision) return adminStatus.value
      const status: OperatorAdminStatus = error || typeof data !== 'boolean'
        ? 'unavailable'
        : data
          ? 'allowed'
          : 'denied'
      adminStatus.value = status
      return status
    } catch {
      if (disposed || revisionAtRequest !== authRevision) return adminStatus.value
      adminStatus.value = 'unavailable'
      return 'unavailable'
    }
  }

  async function signOut(): Promise<void> {
    // A failed cloud revocation must not trap the browser on a protected page.
    authRevision += 1
    currentSession.value = null
    accessStatus.value = 'unknown'
    adminStatus.value = 'unknown'
    let timeout: ReturnType<typeof setTimeout> | undefined
    try {
      await Promise.race([
        auth.signOut(),
        new Promise<void>(resolve => { timeout = setTimeout(resolve, 3000) }),
      ])
    } catch { /* Local logout is complete; remote revocation may be unavailable. */ }
    finally {
      if (timeout !== undefined) clearTimeout(timeout)
      currentSession.value = null
      accessStatus.value = 'unknown'
      adminStatus.value = 'unknown'
      try {
        const host = new URL(import.meta.env.VITE_SUPABASE_URL).hostname.split('.')[0]
        const key = `sb-${host}-auth-token`
        window.localStorage.removeItem(key)
        window.localStorage.removeItem(`${key}-code-verifier`)
      } catch { /* Storage failure cannot preserve this application's access state. */ }
    }
  }

  function dispose() {
    if (disposed) return
    disposed = true
    unsubscribe?.()
  }

  return {
    session: computed(() => currentSession.value),
    isLoading: computed(() => loading.value),
    operatorAccessStatus: computed(() => accessStatus.value),
    operatorAdminStatus: computed(() => adminStatus.value),
    initialize,
    signIn,
    signUp,
    resendSignupCode,
    verifySignupCode,
    refreshOperatorAccess,
    refreshOperatorAdminAccess,
    signOut,
    dispose,
  }
}
