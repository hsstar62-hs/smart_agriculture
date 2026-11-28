import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createDevice, createGreenhouse } from '../../test/factories'
import type { DevicePlacement, DeviceSensorChannel, GreenhouseZone } from '../dashboard/types'

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  calls: [] as Array<{ table: string; method: string; args: unknown[] }>,
  results: {} as Record<string, { data: unknown; error: Error | null }>,
}))

vi.mock('../../lib/supabase/client', () => ({ supabase: { from: mocks.from } }))

import { loadGreenhouseModel } from './api'

const greenhouse = createGreenhouse()
const device = createDevice({ id: 'sensor-1', greenhouse_id: greenhouse.id })
const zone: GreenhouseZone = {
  id: 'zone-bed-1', greenhouse_id: greenhouse.id, code: 'BED-01', name: '栽培垄 1',
  zone_type: 'bed', x_start_m: 0, y_start_m: 1.2, length_m: 80, width_m: 0.7,
  height_m: 5.3, display_order: 1, is_estimate: true, created_at: '2026-11-19T00:00:00Z',
}
const placement: DevicePlacement = {
  device_id: device.id, greenhouse_id: greenhouse.id, zone_id: zone.id, x_m: 13,
  y_m: 1.55, z_m: 1.8, height_reference: 'canopy', position_source: 'auto',
  placement_status: 'proposed', location_note: '建议点位', updated_at: '2026-11-19T00:00:00Z',
}
const channel: DeviceSensorChannel = {
  id: 'channel-1', device_id: device.id, channel_code: 'air-temperature',
  metric: 'air_temperature', unit: '°C', offset_x_m: 0, offset_y_m: 0, offset_z_m: 0,
  height_reference: 'canopy_air', created_at: '2026-11-19T00:00:00Z',
}

function makeQuery(table: string) {
  const record = (method: string) => (...args: unknown[]) => {
    mocks.calls.push({ table, method, args })
    return query
  }
  const query = {
    select: record('select'), eq: record('eq'), in: record('in'), order: record('order'),
    single: vi.fn(() => Promise.resolve(mocks.results[table])),
    then: (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
      Promise.resolve(mocks.results[table]).then(resolve, reject),
  }
  return query
}

beforeEach(() => {
  mocks.calls.length = 0
  mocks.results = {
    greenhouses: { data: greenhouse, error: null },
    greenhouse_zones: { data: [zone], error: null },
    devices: { data: [device], error: null },
    device_placements: { data: [placement], error: null },
    device_sensor_channels: { data: [channel], error: null },
  }
  mocks.from.mockReset()
  mocks.from.mockImplementation((table: string) => makeQuery(table))
})

describe('loadGreenhouseModel', () => {
  it('loads the greenhouse model and resolves placement zone codes', async () => {
    const model = await loadGreenhouseModel(greenhouse.id)

    expect(model).toEqual({
      greenhouse, zones: [zone], devices: [device], sensorChannels: [channel],
      placements: [{ ...placement, zone_code: 'BED-01' }],
    })
    expect(mocks.calls).toContainEqual({ table: 'greenhouses', method: 'eq', args: ['id', greenhouse.id] })
    expect(mocks.calls).toContainEqual({
      table: 'device_sensor_channels', method: 'in', args: ['device_id', [device.id]],
    })
  })

  it('does not request sensor channels when there are no devices', async () => {
    mocks.results.devices = { data: [], error: null }

    const model = await loadGreenhouseModel(greenhouse.id)

    expect(model.sensorChannels).toEqual([])
    expect(mocks.from).not.toHaveBeenCalledWith('device_sensor_channels')
  })
})
