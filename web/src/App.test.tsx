import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import App from './App'

const authMocks = vi.hoisted(() => ({
  getSession: vi.fn(() => Promise.resolve({ data: { session: null }, error: null })),
  onAuthStateChange: vi.fn(() => ({
    data: { subscription: { unsubscribe: vi.fn() } },
  })),
}))

vi.mock('./lib/supabase/client', () => ({
  supabase: { auth: authMocks },
}))

vi.mock('./features/dashboard/DashboardPage', () => ({
  DemoDashboardPage: () => (
    <main>
      <h1>演示监测</h1>
    </main>
  ),
}))

describe('App', () => {
  it('renders the default demo route heading', async () => {
    render(<App />)

    expect(await screen.findByRole('heading', { name: '演示监测' })).toBeInTheDocument()
  })
})
