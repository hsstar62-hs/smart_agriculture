import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createSensorReading } from '../../test/factories'
import type { Alarm, Device, Greenhouse } from './types'

const mockState = vi.hoisted(() => ({
  from: vi.fn(),
  rpc: vi.fn(),
  calls: [] as Array<{ table: string; method: string; args: unknown[] }>,
  results: {} as Record<string, { data: unknown; error: Error | null; count?: number | null }>,
  rangeResults: {} as Record<number, { data: unknown; error: Error | null; count?: number | null }>,
}))

vi.mock('../../lib/supabase/client', () => ({
  supabase: { from: mockState.from, rpc: mockState.rpc },
}))

import {
  acknowledgeAlarm,
  deleteResolvedAlarm,
  createSimulatedAlarm,
  isCurrentUserOperatorAdmin,
  invalidateDashboardCache,
  listGreenhouses,
  loadAlarmPage,
  loadDashboard,
  loadTrendReadings,
  resolveAlarm,
  restoreSimulatedAlarm,
  softDeleteSimulatedAlarm,
} from './api'

function makeQuery(table: string) {
  let rangeStart: number | null = null
  const record =
    (method: string) =>
    (...args: unknown[]) => {
      mockState.calls.push({ table, method, args })
      return query
    }

  const query = {
    select: record('select'),
    eq: record('eq'),
    in: record('in'),
    gte: record('gte'),
    lte: record('lte'),
    order: record('order'),
    limit: record('limit'),
    range: (from: number, to: number) => {
      mockState.calls.push({ table, method: 'range', args: [from, to] })
      rangeStart = from
      return query
    },
    is: record('is'),
    abortSignal: record('abortSignal'),
    single: vi.fn(() => Promise.resolve(mockState.results[table])),
    then: (onFulfilled: (value: unknown) => unknown, onRejected?: (reason: unknown) => unknown) =>
      Promise.resolve(
        rangeStart === null
          ? mockState.results[table]
          : mockState.rangeResults[rangeStart] ?? mockState.results[table],
      ).then(onFulfilled, onRejected),
  }

  return query
}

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
  total_span_m: 9,
  usable_width_m: 8.2,
  length_m: 80,
  bed_count: 6,
  bed_width_m: 0.7,
  bed_height_m: 0.15,
  rear_aisle_width_m: 1.2,
  inter_bed_aisle_width_m: 0.5,
  front_vent_reserve_width_m: 0.3,
  rear_wall_height_m: 3,
  front_eave_height_m: 1.5,
  ridge_height_m: 5.3,
  crop_canopy_height_m: 1.8,
  plant_rows_per_bed: 2,
  plant_row_spacing_m: 0.4,
  plant_spacing_m: 0.3,
  geometry_is_estimate: true,
  updated_at: '2026-11-12T00:00:00Z',
}

const device: Device = {
  id: 'device-1',
  greenhouse_id: greenhouse.id,
  code: 'STM32-T01',
  name: '空气温湿度节点',
  device_type: 'sensor_node',
  actuator_type: null,
  protocol: 'zigbee',
  hardware_model: 'STM32 + SHT30',
  gateway_id: 'gateway-1',
  status: 'online',
  status_source: 'mqtt',
  signal_strength_dbm: -51,
  last_seen_at: '2026-11-12T10:00:00Z',
  created_at: '2026-11-01T00:00:00Z',
}

const alarm: Alarm = {
  id: 'alarm-1',
  greenhouse_id: greenhouse.id,
  device_id: device.id,
  metric: 'soil_moisture',
  severity: 'warning',
  title: '土壤湿度偏低',
  details: '演示告警',
  actual_value: 32.4,
  threshold_value: 35,
  status: 'open',
  opened_at: '2026-11-12T08:00:00Z',
  acknowledged_at: null,
  acknowledged_by: null,
  resolved_at: null,
  created_at: '2026-11-12T08:00:00Z',
  source: 'rule',
  deleted_at: null,
  deleted_by: null,
}

function setResult(table: string, data: unknown, error: Error | null = null) {
  mockState.results[table] = { data, error }
}

function findCall(table: string, method: string) {
  return mockState.calls.find((call) => call.table === table && call.method === method)
}

beforeEach(() => {
  invalidateDashboardCache()
  mockState.calls.length = 0
  mockState.results = {}
  mockState.rangeResults = {}
  mockState.from.mockReset()
  mockState.from.mockImplementation((table: string) => makeQuery(table))
  mockState.rpc.mockReset()
  mockState.rpc.mockResolvedValue({ data: undefined, error: null })
})

describe('dashboard data API', () => {
  it('lists greenhouse display columns and leaves demo filtering to RLS', async () => {
    const summary = {
      id: greenhouse.id,
      code: greenhouse.code,
      name: greenhouse.name,
      province: greenhouse.province,
      city: greenhouse.city,
      crop: greenhouse.crop,
      area_m2: greenhouse.area_m2,
      is_demo: greenhouse.is_demo,
    }
    setResult('greenhouses', [summary])

    await expect(listGreenhouses()).resolves.toEqual([summary])

    expect(findCall('greenhouses', 'select')?.args[0]).toBe(
      'id,code,name,province,city,crop,area_m2,is_demo',
    )
    expect(
      mockState.calls.some(
        ({ table, method, args }) =>
          table === 'greenhouses' && method === 'eq' && args[0] === 'is_demo',
      ),
    ).toBe(false)
  })

  it('loads greenhouse devices, bounded alarms and readings for the selected period', async () => {
    const sinceIso = '2026-11-11T10:00:00.000Z'
    const reading = createSensorReading({ device_id: device.id })
    setResult('greenhouses', greenhouse)
    setResult('devices', [device])
    setResult('alarms', [alarm])
    setResult('sensor_readings', [reading])

    const snapshot = await loadDashboard(greenhouse.id, sinceIso)

    expect(snapshot).toMatchObject({
      greenhouse,
      devices: [device],
      alarms: [alarm],
      readings: [reading],
    })
    expect(snapshot.fetchedAt).toEqual(expect.any(String))
    expect(findCall('greenhouses', 'eq')?.args).toEqual(['id', greenhouse.id])
    expect(findCall('devices', 'eq')?.args).toEqual(['greenhouse_id', greenhouse.id])
    expect(findCall('alarms', 'eq')?.args).toEqual(['greenhouse_id', greenhouse.id])
    expect(findCall('alarms', 'order')?.args).toEqual(['opened_at', { ascending: false }])
    expect(findCall('alarms', 'limit')?.args).toEqual([100])
    expect(findCall('sensor_readings', 'in')?.args).toEqual(['device_id', [device.id]])
    expect(findCall('sensor_readings', 'gte')?.args).toEqual(['recorded_at', sinceIso])
    expect(findCall('sensor_readings', 'order')?.args).toEqual(['recorded_at', { ascending: false }])
    expect(findCall('sensor_readings', 'limit')?.args).toEqual([500])
  })

  it('loads every actual trend reading with metric filters and inclusive paginated ranges', async () => {
    const firstPage = Array.from({ length: 1000 }, (_, index) =>
      createSensorReading({ id: `reading-${index}`, device_id: device.id }),
    )
    const lastReading = createSensorReading({ id: 'reading-last', device_id: device.id })
    mockState.rangeResults = {
      0: { data: firstPage, error: null, count: 1001 },
      1000: { data: [lastReading], error: null, count: 1001 },
    }
    const signal = new AbortController().signal

    const readings = await loadTrendReadings(
      [device.id],
      'air_temperature',
      '2026-11-28T00:00:00.000Z',
      { signal, untilIso: '2026-11-29T00:00:00.000Z' },
    )

    expect(readings).toHaveLength(1001)
    expect(readings.at(-1)).toEqual(lastReading)
    expect(mockState.calls).toContainEqual({
      table: 'sensor_readings',
      method: 'eq',
      args: ['metric', 'air_temperature'],
    })
    expect(mockState.calls).toContainEqual({
      table: 'sensor_readings',
      method: 'lte',
      args: ['recorded_at', '2026-11-29T00:00:00.000Z'],
    })
    expect(mockState.calls.filter(({ method }) => method === 'range').map(({ args }) => args)).toEqual([
      [0, 999],
      [1000, 1999],
    ])
    expect(mockState.calls.filter(({ method }) => method === 'abortSignal').map(({ args }) => args)).toEqual([
      [signal],
      [signal],
    ])
  })

  it('starts greenhouse, device, and alarm requests in the same turn', async () => {
    setResult('greenhouses', greenhouse)
    setResult('devices', [device])
    setResult('alarms', [alarm])
    setResult('sensor_readings', [])

    const pendingSnapshot = loadDashboard(greenhouse.id, '2026-11-11T10:00:00.000Z')

    expect(mockState.from.mock.calls.map(([table]) => table)).toEqual([
      'greenhouses',
      'devices',
      'alarms',
    ])
    await pendingSnapshot
  })

  it('can omit sensor readings for pages that only need device and alarm records', async () => {
    setResult('greenhouses', greenhouse)
    setResult('devices', [device])
    setResult('alarms', [alarm])

    const snapshot = await loadDashboard(greenhouse.id, '2026-11-11T10:00:00.000Z', {
      includeReadings: false,
    })

    expect(snapshot).toMatchObject({ greenhouse, devices: [device], alarms: [alarm], readings: [] })
    expect(mockState.from).not.toHaveBeenCalledWith('sensor_readings')
  })

  it('can omit the alarm preview for pages that load a separately paginated alarm list', async () => {
    setResult('greenhouses', greenhouse)
    setResult('devices', [device])
    setResult('sensor_readings', [])

    const snapshot = await loadDashboard(greenhouse.id, '2026-11-11T10:00:00.000Z', {
      includeAlarms: false,
      includeReadings: false,
    })

    expect(snapshot.alarms).toEqual([])
    expect(mockState.from).not.toHaveBeenCalledWith('alarms')
  })

  it('reuses a recently loaded snapshot when another ops route requests the same range', async () => {
    setResult('greenhouses', greenhouse)
    setResult('devices', [device])
    setResult('alarms', [alarm])
    setResult('sensor_readings', [createSensorReading({ device_id: device.id })])
    const sinceIso = '2000-01-01T00:00:00.000Z'

    const firstSnapshot = await loadDashboard(greenhouse.id, sinceIso)
    const callsAfterFirstLoad = mockState.from.mock.calls.length
    const secondSnapshot = await loadDashboard(greenhouse.id, sinceIso, { includeReadings: false })

    expect(secondSnapshot).toBe(firstSnapshot)
    expect(mockState.from).toHaveBeenCalledTimes(callsAfterFirstLoad)

    await loadDashboard(greenhouse.id, sinceIso, { forceRefresh: true })
    expect(mockState.from.mock.calls.length).toBeGreaterThan(callsAfterFirstLoad)
  })

  it('shares an in-flight snapshot request when ops routes ask for the same data', async () => {
    setResult('greenhouses', greenhouse)
    setResult('devices', [device])
    setResult('alarms', [alarm])
    setResult('sensor_readings', [createSensorReading({ device_id: device.id })])
    const sinceIso = '2000-02-01T00:00:00.000Z'

    const firstRequest = loadDashboard(greenhouse.id, sinceIso)
    const secondRequest = loadDashboard(greenhouse.id, sinceIso, { includeReadings: false })

    expect(mockState.from.mock.calls.map(([table]) => table)).toEqual([
      'greenhouses',
      'devices',
      'alarms',
    ])
    const [firstSnapshot, secondSnapshot] = await Promise.all([firstRequest, secondRequest])
    expect(secondSnapshot).toBe(firstSnapshot)
  })

  it('passes cancellation signals to each database request', async () => {
    setResult('greenhouses', greenhouse)
    setResult('devices', [device])
    setResult('alarms', [alarm])
    setResult('sensor_readings', [])
    const signal = new AbortController().signal

    await loadDashboard(greenhouse.id, '2026-11-11T10:00:00.000Z', { signal })

    expect(mockState.calls.filter(({ method }) => method === 'abortSignal')).toHaveLength(4)
    expect(mockState.calls.filter(({ method }) => method === 'abortSignal').map(({ args }) => args)).toEqual([
      [signal],
      [signal],
      [signal],
      [signal],
    ])
  })

  it('returns no readings and avoids an empty device id filter', async () => {
    setResult('greenhouses', greenhouse)
    setResult('devices', [])
    setResult('alarms', [])

    const snapshot = await loadDashboard(greenhouse.id, '2026-11-11T10:00:00.000Z')

    expect(snapshot.readings).toEqual([])
    expect(mockState.from).not.toHaveBeenCalledWith('sensor_readings')
    expect(mockState.calls.some(({ method }) => method === 'in')).toBe(false)
  })

  it('rejects with the original Supabase error', async () => {
    const error = new Error('database unavailable')
    setResult('greenhouses', null, error)

    await expect(loadDashboard(greenhouse.id, '2026-11-11T10:00:00Z')).rejects.toBe(error)
  })

  it('uses only the narrow acknowledge and resolve RPCs', async () => {
    await acknowledgeAlarm('alarm-1')
    await resolveAlarm('alarm-2')

    expect(mockState.rpc).toHaveBeenNthCalledWith(1, 'acknowledge_alarm', {
      p_alarm_id: 'alarm-1',
    })
    expect(mockState.rpc).toHaveBeenNthCalledWith(2, 'resolve_alarm', {
      p_alarm_id: 'alarm-2',
    })
    expect(mockState.calls.some(({ method }) => method === 'update')).toBe(false)
  })

  it('deletes resolved alarms through the operator RPC and invalidates cached snapshots', async () => {
    setResult('greenhouses', greenhouse)
    setResult('devices', [device])
    setResult('alarms', [alarm])
    setResult('sensor_readings', [])
    const sinceIso = '2000-01-01T00:00:00.000Z'
    await loadDashboard(greenhouse.id, sinceIso)
    mockState.results.alarms = { data: [], error: null }

    await deleteResolvedAlarm('alarm-1')
    const refreshed = await loadDashboard(greenhouse.id, sinceIso)

    expect(mockState.rpc).toHaveBeenCalledWith('delete_resolved_alarm', {
      p_alarm_id: 'alarm-1',
    })
    expect(refreshed.alarms).toEqual([])
    expect(mockState.from).toHaveBeenCalledTimes(8)
  })

  it('rejects with the original RPC error', async () => {
    const error = new Error('invalid alarm transition')
    mockState.rpc.mockResolvedValueOnce({ data: null, error })

    await expect(acknowledgeAlarm('alarm-1')).rejects.toBe(error)
  })

  it('surfaces the original resolved-alarm deletion error', async () => {
    const error = new Error('alarm must be resolved before deletion')
    mockState.rpc.mockResolvedValueOnce({ data: null, error })

    await expect(deleteResolvedAlarm('alarm-1')).rejects.toBe(error)
  })

  it('loads seven active alarms with exact count, page range, and optional filters', async () => {
    setResult('alarms', [alarm])
    mockState.results.alarms.count = 15

    await expect(loadAlarmPage(greenhouse.id, { page: 2, status: 'open', severity: 'warning' })).resolves.toEqual({
      rows: [alarm],
      total: 15,
    })

    expect(findCall('alarms', 'select')?.args).toEqual(['*', { count: 'exact' }])
    expect(mockState.calls.filter(({ table, method }) => table === 'alarms' && method === 'eq').map(({ args }) => args)).toEqual([
      ['greenhouse_id', greenhouse.id],
      ['status', 'open'],
      ['severity', 'warning'],
    ])
    expect(findCall('alarms', 'is')?.args).toEqual(['deleted_at', null])
    expect(findCall('alarms', 'order')?.args).toEqual(['opened_at', { ascending: false }])
    expect(findCall('alarms', 'range')?.args).toEqual([7, 13])
  })

  it('loads alarm pages without applying absent filters', async () => {
    setResult('alarms', [])
    mockState.results.alarms.count = 0

    await expect(loadAlarmPage(greenhouse.id, { page: 1 })).resolves.toEqual({ rows: [], total: 0 })

    expect(mockState.calls.filter(({ table, method }) => table === 'alarms' && method === 'eq').map(({ args }) => args)).toEqual([
      ['greenhouse_id', greenhouse.id],
    ])
    expect(findCall('alarms', 'range')?.args).toEqual([0, 6])
  })

  it('rejects with the original paginated alarm query error', async () => {
    const error = new Error('alarm query unavailable')
    setResult('alarms', null, error)

    await expect(loadAlarmPage(greenhouse.id, { page: 1 })).rejects.toBe(error)
  })

  it('uses the narrow simulated alarm lifecycle RPCs and returns their payloads', async () => {
    mockState.rpc
      .mockResolvedValueOnce({ data: 'alarm-created', error: null })
      .mockResolvedValueOnce({ data: '2026-12-02T10:00:00.000Z', error: null })
      .mockResolvedValueOnce({ data: null, error: null })

    await expect(createSimulatedAlarm(greenhouse.id)).resolves.toBe('alarm-created')
    await expect(softDeleteSimulatedAlarm('alarm-delete')).resolves.toBe('2026-12-02T10:00:00.000Z')
    await expect(restoreSimulatedAlarm('alarm-restore')).resolves.toBeUndefined()

    expect(mockState.rpc).toHaveBeenNthCalledWith(1, 'create_simulated_alarm', {
      p_greenhouse_id: greenhouse.id,
    })
    expect(mockState.rpc).toHaveBeenNthCalledWith(2, 'soft_delete_simulated_alarm', {
      p_alarm_id: 'alarm-delete',
    })
    expect(mockState.rpc).toHaveBeenNthCalledWith(3, 'restore_simulated_alarm', {
      p_alarm_id: 'alarm-restore',
    })
    expect(mockState.calls.some(({ method }) => method === 'update' || method === 'delete')).toBe(false)
  })

  it('returns the administrator RPC result and propagates authorization lookup failures', async () => {
    mockState.rpc.mockResolvedValueOnce({ data: true, error: null })
    await expect(isCurrentUserOperatorAdmin()).resolves.toBe(true)
    expect(mockState.rpc).toHaveBeenCalledWith('current_user_is_operator_admin')

    const error = new Error('administrator check unavailable')
    mockState.rpc.mockResolvedValueOnce({ data: null, error })
    await expect(isCurrentUserOperatorAdmin()).rejects.toBe(error)
  })

  it('invalidates a cached dashboard snapshot after simulated alarm writes', async () => {
    setResult('greenhouses', greenhouse)
    setResult('devices', [device])
    setResult('alarms', [alarm])
    setResult('sensor_readings', [])
    const sinceIso = '2001-01-01T00:00:00.000Z'

    await loadDashboard(greenhouse.id, sinceIso)
    mockState.rpc.mockResolvedValueOnce({ data: 'alarm-created', error: null })
    await createSimulatedAlarm(greenhouse.id)
    await loadDashboard(greenhouse.id, sinceIso)

    expect(mockState.from).toHaveBeenCalledTimes(8)
  })
})
