import type { SupabaseClient } from '@supabase/supabase-js'
import type { WokwiMetric, WokwiTelemetry } from './contracts.js'

const DEMO_GREENHOUSE_CODE = 'YC-TOMATO-01'
const WOKWI_DEVICE_CODE = 'SIM-ESP32-01'
const SIMULATED_ALARM_MARKER = '模拟 MQTT / Wokwi：'

const ALARM_RULES: Partial<Record<WokwiMetric, {
  warning: number
  critical: number
  direction: 'high' | 'low'
  title: string
  unit: string
}>> = {
  air_temperature: {
    warning: 32,
    critical: 36,
    direction: 'high',
    title: '冠层温度过高',
    unit: '°C',
  },
  soil_moisture: {
    warning: 35,
    critical: 25,
    direction: 'low',
    title: '根区土壤水分偏低',
    unit: '%',
  },
}

export interface WokwiTelemetryRepositoryOptions {
  now?: () => Date
}

export interface WokwiTelemetryRepository {
  ingest(message: WokwiTelemetry): Promise<number>
}

export function createWokwiTelemetryRepository(
  client: Pick<SupabaseClient, 'rpc' | 'from'>,
  options: WokwiTelemetryRepositoryOptions = {},
): WokwiTelemetryRepository {
  return {
    async ingest(message) {
      const { data, error } = await client.rpc('ingest_wokwi_simulated_telemetry', {
        p_message_id: message.message_id,
        p_recorded_at: message.recorded_at,
        p_measurements: message.measurements,
      })

      if (error) throw error
      if (typeof data !== 'number' || data !== 4) {
        throw new Error('Wokwi ingestion RPC returned an unexpected row count')
      }
      await synchronizeDemoStatusAndAlarms(client, message, options.now ?? (() => new Date()))
      return data
    },
  }
}

async function synchronizeDemoStatusAndAlarms(
  client: Pick<SupabaseClient, 'from'>,
  message: WokwiTelemetry,
  now: () => Date,
): Promise<void> {
  const { data: greenhouse, error: greenhouseError } = await client
    .from('greenhouses')
    .select('id')
    .eq('code', DEMO_GREENHOUSE_CODE)
    .eq('is_demo', true)
    .maybeSingle()
  if (greenhouseError) throw greenhouseError
  if (!greenhouse?.id) throw new Error('registered Wokwi demo greenhouse was not found')

  const { data: devices, error: devicesError } = await client
    .from('devices')
    .select('id, code')
    .eq('greenhouse_id', greenhouse.id)
  if (devicesError) throw devicesError
  const simulator = devices?.find((device) => device.code === WOKWI_DEVICE_CODE)
  if (!simulator?.id) throw new Error('registered Wokwi simulator device was not found')

  const receivedAt = now().toISOString()
  const { error: statusError } = await client
    .from('devices')
    .update({ status: 'online', status_source: 'simulated', last_seen_at: receivedAt })
    .eq('greenhouse_id', greenhouse.id)
  if (statusError) throw statusError

  const { data: activeAlarms, error: alarmsError } = await client
    .from('alarms')
    .select('id, device_id, metric, status, opened_at')
    .eq('greenhouse_id', greenhouse.id)
    .like('details', `${SIMULATED_ALARM_MARKER}%`)
    .in('status', ['open', 'acknowledged'])
  if (alarmsError) throw alarmsError

  for (const [metric, rule] of Object.entries(ALARM_RULES) as Array<[
    WokwiMetric,
    NonNullable<(typeof ALARM_RULES)[WokwiMetric]>,
  ]>) {
    const measurement = message.measurements.find((item) => item.metric === metric)
    if (!measurement) continue

    const breached = rule.direction === 'high'
      ? measurement.value >= rule.warning
      : measurement.value <= rule.warning
    const severity = !breached
      ? null
      : rule.direction === 'high'
        ? measurement.value >= rule.critical ? 'critical' : 'warning'
        : measurement.value <= rule.critical ? 'critical' : 'warning'
    const matchingAlarms = (activeAlarms ?? []).filter((alarm) =>
      alarm.device_id === simulator.id && alarm.metric === metric,
    )

    if (severity) {
      const details = `${SIMULATED_ALARM_MARKER}${metric === 'air_temperature' ? '空气温度' : '根区土壤水分'} ${measurement.value}${rule.unit} 越过演示预警值 ${rule.warning}${rule.unit}。`
      const values = {
        severity,
        title: `模拟告警 · ${rule.title}`,
        details,
        actual_value: measurement.value,
        threshold_value: rule.warning,
      }
      const current = matchingAlarms[0]
      if (current) {
        const { error } = await client.from('alarms').update(values).eq('id', current.id)
        if (error) throw error
        for (const duplicate of matchingAlarms.slice(1)) {
          const { error: duplicateError } = await client.from('alarms').update({
            status: 'resolved',
            resolved_at: receivedAt,
          }).eq('id', duplicate.id)
          if (duplicateError) throw duplicateError
        }
      } else {
        const { error } = await client.from('alarms').insert({
          greenhouse_id: greenhouse.id,
          device_id: simulator.id,
          metric,
          ...values,
          status: 'open',
          opened_at: message.recorded_at,
        })
        if (error) throw error
      }
      continue
    }

    for (const alarm of matchingAlarms) {
      const resolvedAt = new Date(Math.max(now().getTime(), Date.parse(alarm.opened_at))).toISOString()
      const { error } = await client.from('alarms').update({
        status: 'resolved',
        resolved_at: resolvedAt,
      }).eq('id', alarm.id)
      if (error) throw error
    }
  }
}
