import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { SimulatedSnapshot } from './types'

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), invalidateDashboardCache: vi.fn() }))

vi.mock('../../lib/supabase/client', () => ({
  supabase: { rpc: mocks.rpc },
}))

vi.mock('../dashboard/api', () => ({ invalidateDashboardCache: mocks.invalidateDashboardCache }))

import { saveSimulatedSnapshot } from './simulationApi'

const simulatedAt = '2026-11-19T08:00:00.000Z'
const snapshot: SimulatedSnapshot = {
  source: 'simulated',
  scenario: 'normal',
  simulatedAt,
  readings: [
    { id: 'temperature', device_id: 'climate', channel_code: 'air', metric: 'air_temperature', value: 24, unit: '°C', recorded_at: simulatedAt, received_at: simulatedAt, quality: 'good', source: 'simulated' },
    { id: 'humidity', device_id: 'climate', channel_code: 'humidity', metric: 'air_humidity', value: 66, unit: '%', recorded_at: simulatedAt, received_at: simulatedAt, quality: 'good', source: 'simulated' },
    { id: 'soil-shallow', device_id: 'root', channel_code: 'shallow', metric: 'soil_moisture', value: 39, unit: '%', recorded_at: simulatedAt, received_at: simulatedAt, quality: 'good', source: 'simulated' },
    { id: 'soil-deep', device_id: 'root', channel_code: 'deep', metric: 'soil_moisture', value: 42, unit: '%', recorded_at: simulatedAt, received_at: simulatedAt, quality: 'good', source: 'simulated' },
    { id: 'light', device_id: 'climate', channel_code: 'light', metric: 'light_intensity', value: 12000, unit: 'lx', recorded_at: simulatedAt, received_at: simulatedAt, quality: 'good', source: 'simulated' },
  ],
  deviceStates: [
    { device_id: 'climate', status: 'online', simulated_at: simulatedAt, minutes_since_seen: 0, source: 'simulated' },
    { device_id: 'root', status: 'online', simulated_at: simulatedAt, minutes_since_seen: 0, source: 'simulated' },
  ],
  alarms: [],
  actuatorStates: [],
}

beforeEach(() => {
  mocks.rpc.mockReset()
  mocks.invalidateDashboardCache.mockReset()
  mocks.rpc.mockResolvedValue({ data: 4, error: null })
  vi.stubEnv('VITE_SUPABASE_URL', 'http://127.0.0.1:54321')
})

describe('saveSimulatedSnapshot', () => {
  it('replaces only a normalized current snapshot through the local RPC', async () => {
    await expect(saveSimulatedSnapshot('greenhouse-1', snapshot)).resolves.toBe(4)

    expect(mocks.invalidateDashboardCache).toHaveBeenCalledOnce()
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith('replace_demo_simulated_telemetry', {
      p_greenhouse_id: 'greenhouse-1',
      p_snapshot: {
        scenario: 'normal',
        simulated_at: simulatedAt,
        readings: [
          { device_id: 'climate', metric: 'air_temperature', value: 24, unit: '°C', recorded_at: simulatedAt, received_at: simulatedAt, quality: 'good' },
          { device_id: 'climate', metric: 'air_humidity', value: 66, unit: '%', recorded_at: simulatedAt, received_at: simulatedAt, quality: 'good' },
          { device_id: 'root', metric: 'soil_moisture', value: 40.5, unit: '%', recorded_at: simulatedAt, received_at: simulatedAt, quality: 'good' },
          { device_id: 'climate', metric: 'light_intensity', value: 12000, unit: 'lx', recorded_at: simulatedAt, received_at: simulatedAt, quality: 'good' },
        ],
        device_states: [
          { device_id: 'climate', status: 'online', last_seen_at: simulatedAt },
          { device_id: 'root', status: 'online', last_seen_at: simulatedAt },
        ],
      },
    })
  })

  it('refuses to write to a non-loopback Supabase project', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co')

    await expect(saveSimulatedSnapshot('greenhouse-1', snapshot)).rejects.toThrow('只能上传到本地 Supabase')
    expect(mocks.rpc).not.toHaveBeenCalled()
  })

  it('surfaces an atomic RPC failure without claiming the replacement succeeded', async () => {
    mocks.rpc.mockResolvedValueOnce({ data: null, error: new Error('operator access required') })

    await expect(saveSimulatedSnapshot('greenhouse-1', snapshot)).rejects.toThrow('operator access required')
  })
})
