import { supabase } from '../../lib/supabase/client'
import { isLoopbackSupabaseUrl } from '../../lib/supabase/guards'
import { invalidateDashboardCache } from '../dashboard/api'
import type { SimulatedReading, SimulatedSnapshot } from './types'

type SnapshotReading = Pick<
  SimulatedReading,
  'device_id' | 'metric' | 'value' | 'unit' | 'recorded_at' | 'received_at' | 'quality'
>

function normalizeReadings(readings: SimulatedReading[]): SnapshotReading[] {
  const grouped = new Map<string, { reading: SimulatedReading; total: number; count: number }>()

  for (const reading of readings) {
    if (reading.source !== 'simulated') throw new Error('上传批次中包含非模拟读数。')
    const key = `${reading.device_id}:${reading.metric}`
    const existing = grouped.get(key)
    if (existing) {
      existing.total += reading.value
      existing.count += 1
    } else {
      grouped.set(key, { reading, total: reading.value, count: 1 })
    }
  }

  return Array.from(grouped.values(), ({ reading, total, count }) => ({
    device_id: reading.device_id,
    metric: reading.metric,
    value: Math.round((total / count) * 100) / 100,
    unit: reading.unit,
    recorded_at: reading.recorded_at,
    received_at: reading.received_at,
    quality: reading.quality,
  }))
}

export async function saveSimulatedSnapshot(
  greenhouseId: string,
  snapshot: SimulatedSnapshot,
): Promise<number> {
  if (!isLoopbackSupabaseUrl(import.meta.env.VITE_SUPABASE_URL)) {
    throw new Error('模拟数据只能上传到本地 Supabase。')
  }
  if (snapshot.source !== 'simulated') throw new Error('只能上传模拟数据。')

  const readings = normalizeReadings(snapshot.readings)
  const { data, error } = await supabase.rpc('replace_demo_simulated_telemetry', {
    p_greenhouse_id: greenhouseId,
    p_snapshot: {
      scenario: snapshot.scenario,
      simulated_at: snapshot.simulatedAt,
      readings,
      device_states: snapshot.deviceStates.map(({ device_id, status, simulated_at }) => ({
        device_id,
        status,
        last_seen_at: simulated_at,
      })),
    },
  })

  if (error) throw error
  if (typeof data !== 'number' || data !== readings.length) {
    throw new Error('模拟数据批次写入数量与当前读数不一致。')
  }
  invalidateDashboardCache()
  return data
}
