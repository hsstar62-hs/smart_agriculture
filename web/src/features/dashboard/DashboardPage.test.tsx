import { act, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createSensorReading } from '../../test/factories'
import type {
  Alarm,
  DashboardSnapshot,
  Device,
  Greenhouse,
  GreenhouseSummary,
  SensorReading,
} from './types'

const apiMocks = vi.hoisted(() => ({
  listGreenhouses: vi.fn(),
  loadDashboard: vi.fn(),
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

import { DemoDashboardPage } from './DashboardPage'

const greenhouse: Greenhouse = {
  id: 'greenhouse-1',
  code: 'YC-TOMATO-01',
  name: '运城番茄示范温室',
  province: '山西省',
  city: '运城市',
  crop: '番茄',
  area_m2: null,
  responsible_person: '演示值守员',
  created_at: '2026-11-12T00:00:00Z',
  is_demo: true,
}

const greenhouseSummary: GreenhouseSummary = {
  id: greenhouse.id,
  code: greenhouse.code,
  name: greenhouse.name,
  province: greenhouse.province,
  city: greenhouse.city,
  crop: greenhouse.crop,
  area_m2: greenhouse.area_m2,
  is_demo: true,
}

const devices: Device[] = [
  {
    id: 'gateway-1',
    greenhouse_id: greenhouse.id,
    code: 'GW-01',
    name: 'ZigBee 边缘网关',
    device_type: 'gateway',
    protocol: 'ethernet',
    hardware_model: 'ZigBee/IP Gateway',
    gateway_id: null,
    status: 'online',
    signal_strength_dbm: null,
    last_seen_at: '2026-11-12T10:00:00Z',
    created_at: '2026-11-01T00:00:00Z',
  },
  {
    id: 'device-1',
    greenhouse_id: greenhouse.id,
    code: 'STM32-T01',
    name: '空气温湿度节点',
    device_type: 'sensor_node',
    protocol: 'zigbee',
    hardware_model: 'STM32 + SHT30',
    gateway_id: 'gateway-1',
    status: 'online',
    signal_strength_dbm: -51,
    last_seen_at: '2026-11-12T10:00:00Z',
    created_at: '2026-11-01T00:00:00Z',
  },
]

const alarm: Alarm = {
  id: 'alarm-1',
  greenhouse_id: greenhouse.id,
  device_id: 'device-1',
  metric: 'soil_moisture',
  severity: 'warning',
  title: '土壤湿度偏低',
  details: '演示告警：土壤湿度低于设定阈值。',
  actual_value: 32.4,
  threshold_value: 35,
  status: 'open',
  opened_at: '2026-11-12T08:00:00Z',
  acknowledged_at: null,
  acknowledged_by: null,
  resolved_at: null,
  created_at: '2026-11-12T08:00:00Z',
}

const readings: SensorReading[] = [
  createSensorReading({
    id: 'temperature-current',
    metric: 'air_temperature',
    value: 22.1,
    recorded_at: '2026-11-12T10:00:00Z',
    device_id: 'device-1',
  }),
  createSensorReading({
    id: 'temperature-invalid',
    metric: 'air_temperature',
    value: 99,
    quality: 'invalid',
    recorded_at: '2026-11-12T11:00:00Z',
    device_id: 'device-1',
  }),
  createSensorReading({
    id: 'humidity-current',
    metric: 'air_humidity',
    value: 65,
    recorded_at: '2026-11-12T10:00:00Z',
    device_id: 'device-1',
  }),
  createSensorReading({
    id: 'soil-current',
    metric: 'soil_moisture',
    value: 36,
    unit: '%',
    recorded_at: '2026-11-12T10:00:00Z',
    device_id: 'device-1',
  }),
  createSensorReading({
    id: 'light-current',
    metric: 'light_intensity',
    value: 9100,
    unit: 'lx',
    recorded_at: '2026-11-12T10:00:00Z',
    device_id: 'device-1',
  }),
]

function createSnapshot(sensorReadings: SensorReading[] = readings): DashboardSnapshot {
  return {
    greenhouse,
    devices,
    readings: sensorReadings,
    alarms: [alarm],
    fetchedAt: '2026-11-12T10:01:00Z',
  }
}

function renderDemo() {
  return render(
    <MemoryRouter>
      <DemoDashboardPage />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  apiMocks.listGreenhouses.mockResolvedValue([greenhouseSummary])
  apiMocks.loadDashboard.mockResolvedValue(createSnapshot())
})

describe('demo dashboard', () => {
  it('shows a loading state until the first dashboard snapshot arrives', async () => {
    apiMocks.loadDashboard.mockReturnValueOnce(new Promise(() => {}))

    renderDemo()

    expect(await screen.findByText('正在加载监测数据')).toBeInTheDocument()
  })

  it('shows greenhouse metrics, trend, device status and alarms without actions', async () => {
    renderDemo()

    expect(await screen.findByRole('heading', { name: greenhouse.name })).toBeInTheDocument()
    expect(screen.getByLabelText('空气温度当前值')).toHaveTextContent('22.1')
    expect(screen.getByLabelText('空气湿度当前值')).toHaveTextContent('65')
    expect(screen.getByLabelText('土壤湿度当前值')).toHaveTextContent('36')
    expect(screen.getByLabelText('光照强度当前值')).toHaveTextContent('9,100')
    expect(screen.getByRole('img', { name: '空气温度趋势图' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '设备状态' })).toBeInTheDocument()
    expect(screen.getByText('ZigBee 边缘网关')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '告警记录' })).toBeInTheDocument()
    expect(screen.getByText('土壤湿度偏低')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /确认告警|处理完成/ })).not.toBeInTheDocument()
  })

  it('shows an empty-reading state while keeping the device and alarm sections', async () => {
    apiMocks.loadDashboard.mockResolvedValueOnce(createSnapshot([]))

    renderDemo()

    expect(await screen.findByText('暂无传感器读数')).toBeInTheDocument()
    expect(screen.getByText('ZigBee 边缘网关')).toBeInTheDocument()
    expect(screen.getByText('土壤湿度偏低')).toBeInTheDocument()
  })

  it('shows an initial query error and retries the load', async () => {
    apiMocks.loadDashboard
      .mockRejectedValueOnce(new Error('数据服务不可用'))
      .mockResolvedValueOnce(createSnapshot())

    renderDemo()

    expect(await screen.findByRole('alert')).toHaveTextContent('数据服务不可用')
    screen.getByRole('button', { name: '重试' }).click()
    expect(await screen.findByRole('heading', { name: greenhouse.name })).toBeInTheDocument()
    expect(apiMocks.loadDashboard).toHaveBeenCalledTimes(2)
  })

  it('retains the last snapshot and warns when a 60-second refresh fails', async () => {
    vi.useFakeTimers()
    apiMocks.loadDashboard
      .mockResolvedValueOnce(createSnapshot())
      .mockRejectedValueOnce(new Error('网络中断'))

    renderDemo()

    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(screen.getByLabelText('空气温度当前值')).toHaveTextContent('22.1')

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })

    expect(apiMocks.loadDashboard).toHaveBeenCalledTimes(2)
    expect(screen.getByLabelText('空气温度当前值')).toHaveTextContent('22.1')
    expect(screen.getByRole('status')).toHaveTextContent('网络中断')
  })

  it('never displays an invalid newest reading as the current value', async () => {
    renderDemo()

    expect(await screen.findByLabelText('空气温度当前值')).toHaveTextContent('22.1')
    expect(screen.queryByText('99')).not.toBeInTheDocument()
  })
})
