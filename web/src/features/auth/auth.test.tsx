import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Session } from '@supabase/supabase-js'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { createDashboardSnapshot, createGreenhouseSummary } from '../../test/factories'
import { AppRoutes } from '../../app/router'
import { AuthProvider } from './AuthProvider'

const authMocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  signInWithPassword: vi.fn(),
  signOut: vi.fn(),
  unsubscribe: vi.fn(),
}))

const apiMocks = vi.hoisted(() => ({
  listGreenhouses: vi.fn(),
  loadDashboard: vi.fn(),
  acknowledgeAlarm: vi.fn(),
  resolveAlarm: vi.fn(),
}))

vi.mock('../../lib/supabase/client', () => ({
  supabase: { auth: authMocks },
}))

vi.mock('../dashboard/api', () => apiMocks)

const greenhouse = createGreenhouseSummary()
const snapshot = createDashboardSnapshot()

const session = {
  access_token: 'test-token',
  refresh_token: 'test-refresh-token',
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: 1_800_000_000,
  user: {
    id: 'operator-1',
    aud: 'authenticated',
    role: 'authenticated',
    email: 'operator@example.com',
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: {},
    created_at: '2026-11-12T00:00:00Z',
  },
} as unknown as Session

function renderRoute(path: string) {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </AuthProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  authMocks.getSession.mockResolvedValue({
    data: { session: null },
    error: null,
  })
  authMocks.onAuthStateChange.mockReturnValue({
    data: { subscription: { unsubscribe: authMocks.unsubscribe } },
  })
  authMocks.signInWithPassword.mockResolvedValue({
    data: { session: null },
    error: null,
  })
  authMocks.signOut.mockResolvedValue({ error: null })
  apiMocks.listGreenhouses.mockResolvedValue([greenhouse])
  apiMocks.loadDashboard.mockResolvedValue(snapshot)
})

describe('single-account authentication and routing', () => {
  it('waits for the initial session check and redirects anonymous ops visits', async () => {
    let resolveSession!: (value: { data: { session: Session | null }; error: null }) => void
    authMocks.getSession.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveSession = resolve
      }),
    )

    renderRoute('/ops')

    expect(screen.getByRole('status')).toHaveTextContent('正在校验登录状态')
    resolveSession({ data: { session: null }, error: null })

    expect(await screen.findByRole('heading', { name: '运维登录' })).toBeInTheDocument()
    expect(authMocks.onAuthStateChange).toHaveBeenCalledTimes(1)
  })

  it('renders the protected outlet for an authenticated session', async () => {
    authMocks.getSession.mockResolvedValueOnce({
      data: { session },
      error: null,
    })

    renderRoute('/ops')

    expect(
      await screen.findByRole('heading', { name: snapshot.greenhouse.name }),
    ).toBeInTheDocument()
    expect(screen.getByText('运维值守')).toBeInTheDocument()
  })

  it('redirects an existing session away from the login route', async () => {
    authMocks.getSession.mockResolvedValueOnce({
      data: { session },
      error: null,
    })

    renderRoute('/ops/login')

    expect(
      await screen.findByRole('heading', { name: snapshot.greenhouse.name }),
    ).toBeInTheDocument()
  })

  it('logs in with email and password and supports logout', async () => {
    const user = userEvent.setup()
    authMocks.signInWithPassword.mockResolvedValueOnce({
      data: { session },
      error: null,
    })

    renderRoute('/ops/login')

    await user.type(await screen.findByLabelText('邮箱'), 'operator@example.com')
    await user.type(screen.getByLabelText('密码'), 'test-password')
    await user.click(screen.getByRole('button', { name: '进入运维台' }))

    expect(authMocks.signInWithPassword).toHaveBeenCalledWith({
      email: 'operator@example.com',
      password: 'test-password',
    })
    expect(
      await screen.findByRole('heading', { name: snapshot.greenhouse.name }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '退出登录' }))

    expect(authMocks.signOut).toHaveBeenCalledOnce()
    expect(await screen.findByRole('heading', { name: '运维登录' })).toBeInTheDocument()
  })

  it('lets operators reveal and conceal the password without losing it', async () => {
    const user = userEvent.setup()
    renderRoute('/ops/login')

    const password = await screen.findByLabelText('密码')
    await user.type(password, 'tomato-secret')
    expect(password).toHaveAttribute('type', 'password')

    await user.click(screen.getByRole('button', { name: '显示密码' }))
    expect(password).toHaveAttribute('type', 'text')
    expect(password).toHaveValue('tomato-secret')

    await user.click(screen.getByRole('button', { name: '隐藏密码' }))
    expect(password).toHaveAttribute('type', 'password')
    expect(password).toHaveValue('tomato-secret')
  })

  it('has no signup action or registration route', async () => {
    renderRoute('/ops/register')

    expect(
      await screen.findByRole('heading', { name: snapshot.greenhouse.name }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /注册/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /注册/ })).not.toBeInTheDocument()
  })

  it('shows sign-in errors without losing the entered email', async () => {
    const user = userEvent.setup()
    authMocks.signInWithPassword.mockResolvedValueOnce({
      data: { session: null },
      error: new Error('邮箱或密码不正确'),
    })

    renderRoute('/ops/login')

    const email = await screen.findByLabelText('邮箱')
    await user.type(email, 'operator@example.com')
    await user.type(screen.getByLabelText('密码'), 'incorrect')
    await user.click(screen.getByRole('button', { name: '进入运维台' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('邮箱或密码不正确')
    expect(email).toHaveValue('operator@example.com')
  })

  it('unsubscribes from auth state changes when the provider unmounts', async () => {
    const { unmount } = renderRoute('/demo')

    await waitFor(() => expect(authMocks.getSession).toHaveBeenCalledOnce())
    unmount()

    expect(authMocks.unsubscribe).toHaveBeenCalledOnce()
  })
})
