import { supabase } from '../../lib/supabase/client'
import type {
  Alarm,
  DashboardSnapshot,
  Device,
  Greenhouse,
  GreenhouseSummary,
  SensorReading,
} from './types'

function unwrap<T>(result: { data: T | null; error: Error | null }): T {
  if (result.error) throw result.error
  return result.data as T
}

export async function listGreenhouses(): Promise<GreenhouseSummary[]> {
  const result = await supabase
    .from('greenhouses')
    .select('id,code,name,province,city,crop,area_m2,is_demo')
    .order('name', { ascending: true })

  return unwrap<GreenhouseSummary[]>(result) ?? []
}

export async function loadDashboard(
  greenhouseId: string,
  sinceIso: string,
): Promise<DashboardSnapshot> {
  const greenhouseResult = await supabase
    .from('greenhouses')
    .select('*')
    .eq('id', greenhouseId)
    .single()

  const greenhouse = unwrap<Greenhouse>(greenhouseResult)
  if (!greenhouse) throw new Error('未找到温室')

  const [devicesResult, alarmsResult] = await Promise.all([
    supabase.from('devices').select('*').eq('greenhouse_id', greenhouseId),
    supabase
      .from('alarms')
      .select('*')
      .eq('greenhouse_id', greenhouseId)
      .order('opened_at', { ascending: false })
      .limit(100),
  ])

  const devices = unwrap<Device[]>(devicesResult) ?? []
  const alarms = unwrap<Alarm[]>(alarmsResult) ?? []
  let readings: SensorReading[] = []

  if (devices.length > 0) {
    const readingsResult = await supabase
      .from('sensor_readings')
      .select('*')
      .in(
        'device_id',
        devices.map((device) => device.id),
      )
      .gte('recorded_at', sinceIso)
      .order('recorded_at', { ascending: true })
      .limit(500)

    readings = unwrap<SensorReading[]>(readingsResult) ?? []
  }

  return {
    greenhouse,
    devices,
    readings,
    alarms,
    fetchedAt: new Date().toISOString(),
  }
}

async function runAlarmAction(
  rpcName: 'acknowledge_alarm' | 'resolve_alarm',
  alarmId: string,
): Promise<void> {
  const { error } = await supabase.rpc(rpcName, { p_alarm_id: alarmId })
  if (error) throw error
}

export function acknowledgeAlarm(alarmId: string): Promise<void> {
  return runAlarmAction('acknowledge_alarm', alarmId)
}

export function resolveAlarm(alarmId: string): Promise<void> {
  return runAlarmAction('resolve_alarm', alarmId)
}
