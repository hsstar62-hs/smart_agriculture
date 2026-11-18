import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createDashboardSnapshot,
  createDevice,
  createGreenhouseSummary,
} from '../../test/factories'

const apiMocks = vi.hoisted(() => ({
  listGreenhouses: vi.fn(),
  loadDashboard: vi.fn(),
}))

vi.mock('../dashboard/api', () => apiMocks)

import { OpsWorkspaceProvider } from './OpsWorkspaceProvider'
import { DevicesPage } from './DevicesPage'

const greenhouse = createGreenhouseSummary()
const gateway = createDevice({
  id: 'gateway-1',
  code: 'GW-01',
  name: 'ZigBee 边缘网关',
  device_type: 'gateway',
  protocol: 'ethernet',
  hardware_model: 'ZigBee/IP Gateway',
  gateway_id: null,
  status: 'online',
  signal_strength_dbm: null,
  last_seen_at: '2026-11-12T10:00:00Z',
})
const onlineNode = createDevice({
  id: 'node-1',
  code: 'STM32-T01',
  name: '空气温湿度节点',
  device_type: 'sensor_node',
  protocol: 'zigbee',
  hardware_model: 'STM32 + SHT30',
  gateway_id: gateway.id,
  status: 'online',
  signal_strength_dbm: -51,
  last_seen_at: '2026-11-12T10:05:00Z',
})
const offlineNode = createDevice({
  id: 'node-2',
  code: 'STM32-T02',
  name: '土壤湿度节点',
  device_type: 'sensor_node',
  protocol: 'zigbee',
  hardware_model: 'STM32 + SHT20',
  gateway_id: gateway.id,
  status: 'offline',
  signal_strength_dbm: -72,
  last_seen_at: '2026-11-12T09:00:00Z',
})
const snapshot = createDashboardSnapshot({ devices: [gateway, onlineNode, offlineNode] })

function renderDevices() {
  return render(
    <MemoryRouter>
      <OpsWorkspaceProvider>
        <DevicesPage />
      </OpsWorkspaceProvider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  apiMocks.listGreenhouses.mockResolvedValue([greenhouse])
  apiMocks.loadDashboard.mockResolvedValue(snapshot)
})

afterEach(() => {
  vi.useRealTimers()
})

describe('devices page', () => {
  it('shows protocol, model, gateway relation, signal and last-seen time', async () => {
    renderDevices()

    const row = await screen.findByRole('row', { name: /STM32-T01/ })
    expect(within(row).getByText('ZigBee')).toBeInTheDocument()
    expect(within(row).getByText('STM32 + SHT30')).toBeInTheDocument()
    expect(within(row).getByText('接入网关 GW-01')).toBeInTheDocument()
    expect(within(row).getByText('-51 dBm')).toBeInTheDocument()
    expect(row.querySelector('time[datetime="2026-11-12T10:05:00Z"]')).not.toBeNull()
    expect(await screen.findByText('以太网')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /重启|配置|控制|固件/ })).not.toBeInTheDocument()
  })

  it('updates the stale label when a reading passes the freshness window', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-13T12:00:00.000Z'))
    const lastSeenAt = new Date(Date.now() - 2 * 60 * 60 * 1000 + 15_000).toISOString()
    const nearStaleNode = createDevice({
      ...onlineNode,
      last_seen_at: lastSeenAt,
    })
    apiMocks.loadDashboard.mockResolvedValue(createDashboardSnapshot({ devices: [nearStaleNode] }))

    renderDevices()
    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(screen.getByRole('row', { name: /STM32-T01/ })).toBeInTheDocument()
    expect(screen.queryByText('数据陈旧')).not.toBeInTheDocument()

    await act(async () => {
      vi.advanceTimersByTime(30_000)
    })

    expect(screen.getByText('数据陈旧')).toBeInTheDocument()
  })

  it('updates rows from search, type and status filters', async () => {
    const user = userEvent.setup()
    renderDevices()
    await screen.findByRole('row', { name: /STM32-T01/ })

    await user.type(screen.getByRole('searchbox', { name: '搜索设备' }), 'STM32-T02')
    expect(await screen.findByRole('row', { name: /STM32-T02/ })).toBeInTheDocument()
    expect(screen.queryByRole('row', { name: /STM32-T01/ })).not.toBeInTheDocument()

    await user.clear(screen.getByRole('searchbox', { name: '搜索设备' }))
    await user.selectOptions(screen.getByLabelText('设备类型'), 'sensor_node')
    await user.selectOptions(screen.getByLabelText('设备状态'), 'offline')

    expect(screen.getByRole('row', { name: /STM32-T02/ })).toBeInTheDocument()
    expect(screen.queryByRole('row', { name: /ZigBee 边缘网关/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('row', { name: /STM32-T01/ })).not.toBeInTheDocument()
  })

  it('distinguishes loading, error, empty and no-match states', async () => {
    apiMocks.loadDashboard
      .mockReturnValueOnce(new Promise(() => {}))
      .mockRejectedValueOnce(new Error('设备查询失败'))
      .mockResolvedValueOnce(createDashboardSnapshot({ devices: [] }))
    const { unmount } = renderDevices()
    expect(await screen.findByText('正在加载设备列表')).toBeInTheDocument()
    unmount()

    const failed = renderDevices()
    expect(await screen.findByRole('alert')).toHaveTextContent('设备查询失败')
    failed.unmount()

    const empty = renderDevices()
    expect(await screen.findByText('当前温室暂无设备')).toBeInTheDocument()
    empty.unmount()

    renderDevices()
    await screen.findByRole('row', { name: /STM32-T01/ })
    await userEvent.setup().type(screen.getByRole('searchbox', { name: '搜索设备' }), 'not-found')
    expect(await screen.findByText('没有匹配的设备')).toBeInTheDocument()
  })

  it('retries a failed device query', async () => {
    const user = userEvent.setup()
    apiMocks.loadDashboard
      .mockRejectedValueOnce(new Error('连接超时'))
      .mockResolvedValueOnce(snapshot)
    renderDevices()

    expect(await screen.findByRole('alert')).toHaveTextContent('连接超时')
    await user.click(screen.getByRole('button', { name: '重试' }))

    await waitFor(() => expect(apiMocks.loadDashboard).toHaveBeenCalledTimes(2))
    expect(await screen.findByRole('row', { name: /STM32-T01/ })).toBeInTheDocument()
  })
})
