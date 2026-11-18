import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createAlarm,
  createDevice,
  createDashboardSnapshot,
  createGreenhouse,
  createGreenhouseSummary,
  createSensorReading,
} from '../../test/factories'

const apiMocks = vi.hoisted(() => ({
  listGreenhouses: vi.fn(),
  loadDashboard: vi.fn(),
  acknowledgeAlarm: vi.fn(),
  resolveAlarm: vi.fn(),
}))

const authMocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(() => ({
    data: { subscription: { unsubscribe: vi.fn() } },
  })),
  signInWithPassword: vi.fn(),
  signOut: vi.fn(),
}))

vi.mock('./api', () => apiMocks)
vi.mock('../../lib/supabase/client', () => ({
  supabase: { auth: authMocks },
}))

import { AuthProvider } from '../auth/AuthProvider'
import { OpsWorkspaceProvider } from '../ops/OpsWorkspaceProvider'
import { OpsDashboardPage } from './OpsDashboardPage'

const firstGreenhouse = createGreenhouseSummary()
const secondGreenhouse = createGreenhouseSummary({
  id: 'greenhouse-2',
  code: 'YC-TOMATO-02',
  name: '运城二号温室',
  is_demo: false,
})
const firstSnapshot = createDashboardSnapshot()
const secondSnapshot = createDashboardSnapshot({
  greenhouse: {
    ...firstSnapshot.greenhouse,
    id: secondGreenhouse.id,
    code: secondGreenhouse.code,
    name: secondGreenhouse.name,
    is_demo: false,
  },
})
const acknowledgedSnapshot = createDashboardSnapshot({
  alarms: [
    createAlarm({
      status: 'acknowledged',
      acknowledged_at: '2026-11-12T10:02:00Z',
      acknowledged_by: '运维账号',
    }),
  ],
})

function renderOps() {
  return render(
    <MemoryRouter>
      <AuthProvider>
        <OpsWorkspaceProvider>
          <OpsDashboardPage />
        </OpsWorkspaceProvider>
      </AuthProvider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  authMocks.getSession.mockResolvedValue({ data: { session: null }, error: null })
  apiMocks.listGreenhouses.mockResolvedValue([firstGreenhouse, secondGreenhouse])
  apiMocks.loadDashboard.mockImplementation(async (id: string) =>
    id === secondGreenhouse.id ? secondSnapshot : firstSnapshot,
  )
  apiMocks.acknowledgeAlarm.mockResolvedValue(undefined)
  apiMocks.resolveAlarm.mockResolvedValue(undefined)
})

describe('ops dashboard', () => {
  it('shows the greenhouse plan with estimated rather than live device positions', async () => {
    renderOps()

    expect(await screen.findByRole('heading', { name: '大棚平面图' })).toBeInTheDocument()
    expect(screen.getByText('估算点位 · 非现场安装状态')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '全部 23' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('shows quality and source for each current metric', async () => {
    const snapshot = createDashboardSnapshot({
      greenhouse: createGreenhouse({ is_demo: false }),
      readings: [
        createSensorReading({
          metric: 'air_temperature',
          value: 23.4,
          ingest_source: 'mqtt',
        }),
        createSensorReading({
          id: 'humidity',
          metric: 'air_humidity',
          value: 67,
          ingest_source: 'seed',
        }),
        createSensorReading({
          id: 'soil',
          metric: 'soil_moisture',
          value: 42,
        }),
        createSensorReading({
          id: 'light',
          metric: 'light_intensity',
          value: 8300,
          ingest_source: 'mqtt',
        }),
      ],
    })
    apiMocks.loadDashboard.mockResolvedValueOnce(snapshot)
    renderOps()

    await screen.findByLabelText('空气温度当前值')

    expect(
      within(screen.getByLabelText('空气温度当前值')).getByText('MQTT采集'),
    ).toBeInTheDocument()
    expect(
      within(screen.getByLabelText('空气湿度当前值')).getByText('模拟数据'),
    ).toBeInTheDocument()
    expect(
      within(screen.getByLabelText('土壤湿度当前值')).getByText('来源未标记'),
    ).toBeInTheDocument()
    expect(
      within(screen.getByLabelText('光照强度当前值')).getByText('MQTT采集'),
    ).toBeInTheDocument()
    expect(within(screen.getByLabelText('空气温度当前值')).getByText('正常')).toBeInTheDocument()
  })

  it('summarizes device and unresolved alarm counts with links to operations pages', async () => {
    const snapshot = createDashboardSnapshot({
      greenhouse: createGreenhouse({ is_demo: false }),
      devices: [
        createDevice({ device_type: 'gateway', status: 'online' }),
        createDevice({ id: 'offline', status: 'offline' }),
        createDevice({ id: 'maintenance', status: 'maintenance' }),
      ],
      alarms: [
        createAlarm({ id: 'open', status: 'open' }),
        createAlarm({ id: 'acknowledged', status: 'acknowledged' }),
        createAlarm({ id: 'resolved', status: 'resolved' }),
      ],
    })
    apiMocks.loadDashboard.mockResolvedValueOnce(snapshot)
    renderOps()

    await screen.findByLabelText('在线设备数量')

    expect(screen.getByLabelText('在线设备数量')).toHaveTextContent('1')
    expect(screen.getByLabelText('离线设备数量')).toHaveTextContent('1')
    expect(screen.getByLabelText('维护设备数量')).toHaveTextContent('1')
    expect(screen.getByLabelText('待处理告警数量')).toHaveTextContent('2')
    expect(screen.getByRole('link', { name: '设备台账' })).toHaveAttribute('href', '/ops/devices')
    expect(screen.getByRole('link', { name: '告警处置' })).toHaveAttribute('href', '/ops/alarms')
  })

  it('defaults to a 24-hour range', async () => {
    renderOps()

    expect(
      await screen.findByRole('heading', { name: firstSnapshot.greenhouse.name }),
    ).toBeInTheDocument()
    const [greenhouseId, sinceIso] = apiMocks.loadDashboard.mock.calls[0]

    expect(greenhouseId).toBe(firstGreenhouse.id)
    expect(Math.abs(Date.now() - Date.parse(sinceIso) - 24 * 60 * 60 * 1000)).toBeLessThan(5000)
  })

  it('reloads readings when the selected time range changes', async () => {
    const user = userEvent.setup()
    renderOps()
    await screen.findByRole('heading', { name: firstSnapshot.greenhouse.name })

    await user.click(screen.getByRole('button', { name: '6 小时' }))
    await waitFor(() => expect(apiMocks.loadDashboard).toHaveBeenCalledTimes(2))

    const [greenhouseId, sinceIso] = apiMocks.loadDashboard.mock.calls[1]
    expect(greenhouseId).toBe(firstGreenhouse.id)
    expect(Math.abs(Date.now() - Date.parse(sinceIso) - 6 * 60 * 60 * 1000)).toBeLessThan(5000)
  })

  it('reloads the selected greenhouse', async () => {
    const user = userEvent.setup()
    renderOps()
    await screen.findByRole('heading', { name: firstSnapshot.greenhouse.name })

    await user.selectOptions(screen.getByLabelText('温室'), secondGreenhouse.id)

    expect(
      await screen.findByRole('heading', { name: secondSnapshot.greenhouse.name }),
    ).toBeInTheDocument()
    expect(apiMocks.loadDashboard).toHaveBeenLastCalledWith(secondGreenhouse.id, expect.any(String))
  })

  it('disables the current action while its RPC is pending', async () => {
    const user = userEvent.setup()
    let finishAction!: () => void
    apiMocks.acknowledgeAlarm.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        finishAction = resolve
      }),
    )
    renderOps()
    await screen.findByRole('heading', { name: firstSnapshot.greenhouse.name })

    await user.click(screen.getByRole('button', { name: '确认告警' }))
    expect(screen.getByRole('button', { name: '处理中' })).toBeDisabled()

    await act(async () => finishAction())
    await waitFor(() => expect(apiMocks.loadDashboard).toHaveBeenCalledTimes(2))
  })

  it('shows an RPC failure without changing the local alarm state', async () => {
    const user = userEvent.setup()
    apiMocks.acknowledgeAlarm.mockRejectedValueOnce(new Error('数据库拒绝'))
    renderOps()
    await screen.findByRole('heading', { name: firstSnapshot.greenhouse.name })

    await user.click(screen.getByRole('button', { name: '确认告警' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('数据库拒绝')
    expect(screen.getByText('待确认')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '确认告警' })).toBeEnabled()
    expect(apiMocks.loadDashboard).toHaveBeenCalledOnce()
  })

  it('acknowledges open alarms and immediately reloads the selected greenhouse', async () => {
    const user = userEvent.setup()
    apiMocks.loadDashboard
      .mockResolvedValueOnce(firstSnapshot)
      .mockResolvedValueOnce(acknowledgedSnapshot)
    renderOps()
    await screen.findByRole('heading', { name: firstSnapshot.greenhouse.name })

    await user.click(screen.getByRole('button', { name: '确认告警' }))

    await waitFor(() => expect(apiMocks.loadDashboard).toHaveBeenCalledTimes(2))
    expect(apiMocks.acknowledgeAlarm).toHaveBeenCalledWith('alarm-1')
    expect(apiMocks.resolveAlarm).not.toHaveBeenCalled()
    expect(await screen.findByRole('button', { name: '处理完成' })).toBeInTheDocument()
  })

  it('resolves acknowledged alarms through the matching RPC', async () => {
    const user = userEvent.setup()
    apiMocks.loadDashboard.mockResolvedValueOnce(acknowledgedSnapshot)
    renderOps()
    await screen.findByRole('heading', { name: firstSnapshot.greenhouse.name })

    await user.click(screen.getByRole('button', { name: '处理完成' }))

    await waitFor(() => expect(apiMocks.loadDashboard).toHaveBeenCalledTimes(2))
    expect(apiMocks.resolveAlarm).toHaveBeenCalledWith('alarm-1')
    expect(apiMocks.acknowledgeAlarm).not.toHaveBeenCalled()
  })
})
