import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createAlarm,
  createDashboardSnapshot,
  createDevice,
  createGreenhouseSummary,
} from '../../test/factories'

const apiMocks = vi.hoisted(() => ({
  listGreenhouses: vi.fn(),
  loadDashboard: vi.fn(),
  acknowledgeAlarm: vi.fn(),
  resolveAlarm: vi.fn(),
}))

vi.mock('../dashboard/api', () => apiMocks)

import { OpsWorkspaceProvider } from './OpsWorkspaceProvider'
import { AlarmsPage } from './AlarmsPage'

const greenhouse = createGreenhouseSummary()
const device = createDevice({ id: 'device-1', code: 'STM32-T01' })
const openAlarm = createAlarm({
  id: 'alarm-open',
  device_id: device.id,
  severity: 'critical',
  title: '土壤湿度偏低',
  actual_value: 32.4,
  threshold_value: 35,
  status: 'open',
  opened_at: '2026-11-12T10:00:00Z',
})
const acknowledgedAlarm = createAlarm({
  id: 'alarm-acknowledged',
  device_id: device.id,
  severity: 'warning',
  title: '空气温度偏高',
  status: 'acknowledged',
  opened_at: '2026-11-12T09:00:00Z',
})
const resolvedAlarm = createAlarm({
  id: 'alarm-resolved',
  device_id: device.id,
  severity: 'info',
  title: '光照数据恢复',
  status: 'resolved',
  opened_at: '2026-11-12T08:00:00Z',
})
const snapshot = createDashboardSnapshot({
  devices: [device],
  alarms: [openAlarm, acknowledgedAlarm, resolvedAlarm],
})

function renderAlarms() {
  return render(
    <MemoryRouter>
      <OpsWorkspaceProvider>
        <AlarmsPage />
      </OpsWorkspaceProvider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  apiMocks.listGreenhouses.mockResolvedValue([greenhouse])
  apiMocks.loadDashboard.mockResolvedValue(snapshot)
  apiMocks.acknowledgeAlarm.mockResolvedValue(undefined)
  apiMocks.resolveAlarm.mockResolvedValue(undefined)
})

describe('alarms page', () => {
  it('shows device, actual and threshold values, time and no action for resolved alarms', async () => {
    renderAlarms()

    const heading = await screen.findByRole('heading', { name: '土壤湿度偏低' })
    const row = heading.closest('article')!
    expect(within(row).getByText(/空气温湿度节点 · STM32-T01/)).toBeInTheDocument()
    expect(within(row).getByText('32.4 / 35')).toBeInTheDocument()
    expect(row.querySelector('time[datetime="2026-11-12T10:00:00Z"]')).not.toBeNull()

    const resolvedHeading = screen.getByRole('heading', { name: '光照数据恢复' })
    expect(
      within(resolvedHeading.closest('article')!).queryByRole('button'),
    ).not.toBeInTheDocument()
  })

  it('filters by status and severity together', async () => {
    const user = userEvent.setup()
    renderAlarms()
    await screen.findByRole('heading', { name: '土壤湿度偏低' })

    await user.selectOptions(screen.getByLabelText('告警状态'), 'acknowledged')
    expect(await screen.findByRole('heading', { name: '空气温度偏高' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: '土壤湿度偏低' })).not.toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('告警严重程度'), 'critical')
    expect(await screen.findByText('没有匹配的告警')).toBeInTheDocument()
  })

  it('disables a pending action and refreshes after the RPC succeeds', async () => {
    const user = userEvent.setup()
    let finishAction!: () => void
    apiMocks.acknowledgeAlarm.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        finishAction = resolve
      }),
    )
    const openOnlySnapshot = { ...snapshot, alarms: [openAlarm] }
    apiMocks.loadDashboard.mockResolvedValueOnce(openOnlySnapshot).mockResolvedValueOnce({
      ...openOnlySnapshot,
      alarms: [{ ...openAlarm, status: 'acknowledged', acknowledged_at: '2026-11-12T10:05:00Z' }],
    })
    renderAlarms()
    await screen.findByRole('heading', { name: '土壤湿度偏低' })

    await user.click(screen.getByRole('button', { name: '确认告警' }))
    expect(screen.getByRole('button', { name: '处理中' })).toBeDisabled()

    await act(async () => finishAction())
    await waitFor(() => expect(apiMocks.loadDashboard).toHaveBeenCalledTimes(2))
    expect(apiMocks.acknowledgeAlarm).toHaveBeenCalledWith(openAlarm.id)
    expect(
      await within(
        screen.getByRole('heading', { name: '土壤湿度偏低' }).closest('article')!,
      ).findByRole('button', { name: '处理完成' }),
    ).toBeInTheDocument()
  })

  it('shows RPC errors without changing the alarm state', async () => {
    const user = userEvent.setup()
    apiMocks.acknowledgeAlarm.mockRejectedValueOnce(new Error('处置权限不足'))
    renderAlarms()
    await screen.findByRole('heading', { name: '土壤湿度偏低' })

    await user.click(screen.getByRole('button', { name: '确认告警' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('处置权限不足')
    const heading = screen.getByRole('heading', { name: '土壤湿度偏低' })
    expect(within(heading.closest('article')!).getByText('待确认')).toBeInTheDocument()
    expect(apiMocks.loadDashboard).toHaveBeenCalledOnce()
  })
})
