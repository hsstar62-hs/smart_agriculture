import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { createGreenhouseSummary } from '../../test/factories'
import { AuthContext } from '../auth/AuthContext'
import type { MqttHealth } from './mqttHealth'

const apiMocks = vi.hoisted(() => ({ listGreenhouses: vi.fn() }))

vi.mock('../dashboard/api', () => apiMocks)

import { OpsWorkspaceProvider } from './OpsWorkspaceProvider'
import { useOpsWorkspace } from './OpsWorkspaceContext'
import { MqttHealthContext } from './MqttHealthContext'
import { OpsLayout } from './OpsLayout'

const first = createGreenhouseSummary()
const second = createGreenhouseSummary({
  id: 'greenhouse-2',
  name: '运城二号温室',
})
const signOut = vi.fn()

function SelectedGreenhouse() {
  const { greenhouseId } = useOpsWorkspace()
  return <p>选中温室 ID：{greenhouseId}</p>
}

function DevicePageWithSelection() {
  return (
    <>
      <SelectedGreenhouse />
      <p>设备页面内容</p>
    </>
  )
}

function renderLayout(path = '/ops', health: MqttHealth | null = null) {
  return render(
    <MqttHealthContext.Provider value={{ health, isLoading: false, error: null }}>
      <AuthContext.Provider value={{ session: null, isLoading: false, signIn: vi.fn(), signOut }}>
        <OpsWorkspaceProvider>
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route element={<OpsLayout />} path="/ops">
                <Route element={<SelectedGreenhouse />} index />
                <Route element={<DevicePageWithSelection />} path="devices" />
                <Route element={<p>告警页面内容</p>} path="alarms" />
                <Route element={<p>MQTT 页面内容</p>} path="integrations/mqtt" />
              </Route>
            </Routes>
          </MemoryRouter>
        </OpsWorkspaceProvider>
      </AuthContext.Provider>
    </MqttHealthContext.Provider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  apiMocks.listGreenhouses.mockResolvedValue([first, second])
})

describe('operations layout', () => {
  it('provides a keyboard skip link to the main workspace content', () => {
    renderLayout('/ops/devices')

    expect(screen.getByRole('link', { name: '跳到主内容' })).toHaveAttribute(
      'href',
      '#ops-main-content',
    )
    expect(screen.getByRole('main')).toHaveAttribute('id', 'ops-main-content')
  })

  it('marks the current route as active', async () => {
    renderLayout('/ops/devices')

    expect(await screen.findByText('设备页面内容')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '设备' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('navigation', { name: '运维导航' })).toBeInTheDocument()
  })

  it('uses the shared bridge health in the operations header', async () => {
    renderLayout('/ops', {
      status: 'ok',
      brokerConnected: true,
      ingestDegraded: false,
      startedAt: new Date().toISOString(),
      lastMessageAt: null,
      lastMessageDeviceCode: null,
      acceptedCount: 0,
      rejectedCount: 0,
    })

    expect(await screen.findByText('等待首条遥测')).toBeInTheDocument()
    expect(screen.getByTitle('本地 MQTT 桥接状态')).toHaveAttribute('data-state', 'waiting')
  })

  it('shows the greenhouse identity as location, crop and code without a photo', async () => {
    renderLayout('/ops/devices')

    expect(await screen.findByText('山西省运城市')).toBeInTheDocument()
    expect(screen.getByText('番茄')).toBeInTheDocument()
    expect(screen.getByText(first.code)).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: '运城番茄温室' })).not.toBeInTheDocument()
  })

  it('avoids repeating the site strip and greenhouse selector on the overview', async () => {
    renderLayout('/ops')

    expect(await screen.findByText(`选中温室 ID：${first.id}`)).toBeInTheDocument()
    expect(screen.queryByLabelText('场站信息')).not.toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: '温室' })).not.toBeInTheDocument()
  })

  it('logs out through the authenticated context', async () => {
    const user = userEvent.setup()
    renderLayout()

    await user.click(await screen.findByRole('button', { name: '退出登录' }))

    expect(signOut).toHaveBeenCalledOnce()
  })

  it('opens and closes the mobile route menu', async () => {
    const user = userEvent.setup()
    renderLayout()

    const toggle = await screen.findByRole('button', { name: '打开导航' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('navigation', { name: '运维导航' })).toBeVisible()
    await user.click(screen.getByRole('button', { name: '关闭导航' }))
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
  })

  it('shares greenhouse selection with the child route', async () => {
    const user = userEvent.setup()
    renderLayout('/ops/devices')

    expect(await screen.findByText(`选中温室 ID：${first.id}`)).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('温室'), second.id)

    expect(screen.getByText(`选中温室 ID：${second.id}`)).toBeInTheDocument()
  })
})
