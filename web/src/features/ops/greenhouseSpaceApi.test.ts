import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createDevice, createGreenhouse } from '../../test/factories'
import type { DevicePlacement, DeviceSensorChannel, GreenhouseZone } from '../dashboard/types'
import type { GreenhouseLayoutInput } from '../greenhouse/types'
import { deriveDefaultZones } from '../greenhouse/layout'

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  rpc: vi.fn(),
  invalidateDashboardCache: vi.fn(),
  calls: [] as Array<{ table: string; method: string; args: unknown[] }>,
  results: {} as Record<string, { data: unknown; error: Error | null }>,
}))

vi.mock('../../lib/supabase/client', () => ({
  supabase: { from: mocks.from, rpc: mocks.rpc },
}))

vi.mock('../dashboard/api', () => ({ invalidateDashboardCache: mocks.invalidateDashboardCache }))

import {
  isLoopbackSupabaseUrl,
  loadGreenhouseModel,
  saveGreenhouseLayout,
} from './greenhouseSpaceApi'

const greenhouse = createGreenhouse()
const device = createDevice({ id: 'sensor-1', greenhouse_id: greenhouse.id })
const zone: GreenhouseZone = {
  id: 'zone-bed-1',
  greenhouse_id: greenhouse.id,
  code: 'BED-01',
  name: '栽培垄 1',
  zone_type: 'bed',
  x_start_m: 0,
  y_start_m: 1.2,
  length_m: 80,
  width_m: 0.7,
  height_m: 5.3,
  display_order: 2,
  is_estimate: true,
  created_at: '2026-11-19T00:00:00Z',
}
const placement: DevicePlacement = {
  device_id: device.id,
  greenhouse_id: greenhouse.id,
  zone_id: zone.id,
  x_m: 13,
  y_m: 1.55,
  z_m: 1.8,
  height_reference: 'canopy',
  position_source: 'auto',
  placement_status: 'proposed',
  location_note: '建议点位',
  updated_at: '2026-11-19T00:00:00Z',
}
const channel: DeviceSensorChannel = {
  id: 'channel-1',
  device_id: device.id,
  channel_code: 'air-temperature',
  metric: 'air_temperature',
  unit: '°C',
  offset_x_m: 0,
  offset_y_m: 0,
  offset_z_m: 0,
  height_reference: 'canopy_air',
  created_at: '2026-11-19T00:00:00Z',
}

function makeQuery(table: string) {
  const record =
    (method: string) =>
    (...args: unknown[]) => {
      mocks.calls.push({ table, method, args })
      return query
    }
  const query = {
    select: record('select'),
    eq: record('eq'),
    in: record('in'),
    order: record('order'),
    single: vi.fn(() => Promise.resolve(mocks.results[table])),
    then: (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
      Promise.resolve(mocks.results[table]).then(resolve, reject),
  }
  return query
}

function validLayout(): GreenhouseLayoutInput {
  const geometry = {
    total_span_m: greenhouse.total_span_m,
    usable_width_m: greenhouse.usable_width_m,
    length_m: greenhouse.length_m,
    bed_count: greenhouse.bed_count,
    bed_width_m: greenhouse.bed_width_m,
    bed_height_m: greenhouse.bed_height_m,
    rear_aisle_width_m: greenhouse.rear_aisle_width_m,
    inter_bed_aisle_width_m: greenhouse.inter_bed_aisle_width_m,
    front_vent_reserve_width_m: greenhouse.front_vent_reserve_width_m,
    rear_wall_height_m: greenhouse.rear_wall_height_m,
    front_eave_height_m: greenhouse.front_eave_height_m,
    ridge_height_m: greenhouse.ridge_height_m,
    crop_canopy_height_m: greenhouse.crop_canopy_height_m,
    plant_rows_per_bed: greenhouse.plant_rows_per_bed,
    plant_row_spacing_m: greenhouse.plant_row_spacing_m,
    plant_spacing_m: greenhouse.plant_spacing_m,
    geometry_is_estimate: true,
  }
  return { geometry, zones: deriveDefaultZones(geometry), placements: [] }
}

beforeEach(() => {
  mocks.calls.length = 0
  mocks.results = {}
  mocks.from.mockReset()
  mocks.from.mockImplementation((table: string) => makeQuery(table))
  mocks.rpc.mockReset()
  mocks.invalidateDashboardCache.mockReset()
})

describe('loadGreenhouseModel', () => {
  it('loads database-backed zones, devices, channels, and maps placement zone codes', async () => {
    mocks.results.greenhouses = { data: greenhouse, error: null }
    mocks.results.greenhouse_zones = { data: [zone], error: null }
    mocks.results.devices = { data: [device], error: null }
    mocks.results.device_placements = { data: [placement], error: null }
    mocks.results.device_sensor_channels = { data: [channel], error: null }

    const result = await loadGreenhouseModel(greenhouse.id)

    expect(result).toEqual({
      greenhouse,
      zones: [zone],
      devices: [device],
      sensorChannels: [channel],
      placements: [{ ...placement, zone_code: 'BED-01' }],
    })
    expect(
      mocks.calls.some(
        ({ table, method, args }) =>
          table === 'device_sensor_channels' && method === 'in' && args[0] === 'device_id',
      ),
    ).toBe(true)
  })

  it('does not query channels when the greenhouse has no devices', async () => {
    mocks.results.greenhouses = { data: greenhouse, error: null }
    mocks.results.greenhouse_zones = { data: [], error: null }
    mocks.results.devices = { data: [], error: null }
    mocks.results.device_placements = { data: [], error: null }

    const result = await loadGreenhouseModel(greenhouse.id)

    expect(result.sensorChannels).toEqual([])
    expect(mocks.from).not.toHaveBeenCalledWith('device_sensor_channels')
  })
})

describe('saveGreenhouseLayout', () => {
  it('sends one validated complete layout to the atomic RPC on loopback Supabase only', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'http://127.0.0.1:54321')
    mocks.rpc.mockResolvedValue({ error: null })
    const input = validLayout()

    await saveGreenhouseLayout(greenhouse.id, input)

    expect(mocks.invalidateDashboardCache).toHaveBeenCalledOnce()
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith('save_demo_greenhouse_layout', {
      p_greenhouse_id: greenhouse.id,
      p_layout: input,
    })
  })

  it('rejects an invalid layout before making a Supabase call', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'http://127.0.0.1:54321')
    const input = validLayout()
    input.geometry.front_vent_reserve_width_m = 0.4

    await expect(saveGreenhouseLayout(greenhouse.id, input)).rejects.toMatchObject({
      name: 'GreenhouseLayoutValidationError',
    })
    expect(mocks.rpc).not.toHaveBeenCalled()
  })

  it('refuses non-loopback Supabase URLs without making a write request', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co')

    await expect(saveGreenhouseLayout(greenhouse.id, validLayout())).rejects.toThrow(
      '温室布局只能保存到本地 Supabase',
    )
    expect(mocks.rpc).not.toHaveBeenCalled()
  })

  it('preserves the PostgreSQL error code so the caller can handle permission failures safely', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'http://127.0.0.1:54321')
    mocks.rpc.mockResolvedValue({
      error: { code: '42501', message: 'permission denied', details: null, hint: null },
    })

    await expect(saveGreenhouseLayout(greenhouse.id, validLayout())).rejects.toMatchObject({
      name: 'GreenhouseLayoutSaveError',
      code: '42501',
    })
  })
})

describe('isLoopbackSupabaseUrl', () => {
  it.each(['http://127.0.0.1:54321', 'http://localhost:54321', 'http://[::1]:54321'])(
    'accepts local endpoint %s',
    (url) => {
      expect(isLoopbackSupabaseUrl(url)).toBe(true)
    },
  )

  it.each(['https://example.com', 'http://192.168.1.20:54321', 'not a URL'])(
    'rejects non-loopback endpoint %s',
    (url) => {
      expect(isLoopbackSupabaseUrl(url)).toBe(false)
    },
  )
})
