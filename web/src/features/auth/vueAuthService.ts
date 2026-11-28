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
  }): Promise<{ data: { session: Session | null }; error: Error | null }>
  signOut(): Promise<{ error: Error | null }>
}

export interface AuthService {
  session: ComputedRef<Session | null>
  isLoading: ComputedRef<boolean>
  initialize(): Promise<void>
  signIn(email: string, password: string): Promise<void>
  signOut(): Promise<void>
  dispose(): void
}

export function createAuthService(auth: AuthApi = supabase.auth): AuthService {
  const currentSession = ref<Session | null>(null)
  const loading = ref(true)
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

  async function signIn(email: string, password: string): Promise<void> {
    const { data, error } = await auth.signInWithPassword({ email, password })
    if (error) throw error
    currentSession.value = data.session
  }

  async function signOut(): Promise<void> {
    const { error } = await auth.signOut()
    if (error) throw error
    currentSession.value = null
  }

  function dispose() {
    if (disposed) return
    disposed = true
    unsubscribe?.()
  }

  return {
    session: computed(() => currentSession.value),
    isLoading: computed(() => loading.value),
    initialize,
    signIn,
    signOut,
    dispose,
  }
}
