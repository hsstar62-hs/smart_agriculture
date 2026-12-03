import type { AlarmSeverity, Metric, ReadingQuality } from '../dashboard/types'
import type {
  GreenhouseModel,
  SimulatedActuatorState,
  SimulatedAlarm,
  SimulatedDeviceState,
  SimulatedReading,
  SimulatedSnapshot,
  SimulationConfig,
  SimulationConfigIssue,
  SimulationScenario,
} from './types'

export const DEFAULT_SIMULATION_CONFIG: SimulationConfig = {
  offlineAfterMinutes: 15,
  temperatureWarningC: 32,
  temperatureCriticalC: 36,
  soilMoistureWarningPercent: 35,
  soilMoistureCriticalPercent: 25,
}

function round(value: number): number {
  return Math.round(value * 100) / 100
}

function simulatedValue(metric: Metric, scenario: SimulationScenario, hour: number, depth: number): number {
  if (metric === 'air_temperature') {
    if (scenario === 'high_temperature') return 38.2
    return round(23 + 2.5 * Math.sin((hour - 8) * Math.PI / 12))
  }
  if (metric === 'air_humidity') {
    if (scenario === 'high_temperature') return 39
    return round(67 - 7 * Math.sin((hour - 8) * Math.PI / 12))
  }
  if (metric === 'soil_moisture') {
    if (scenario === 'low_soil_moisture') return depth < 0 ? 21 : 23
    return depth < 0 ? 39 : 42
  }
  if (hour < 6 || hour >= 19) return 0
  return round(9000 + 21000 * Math.sin(Math.PI * (hour - 6) / 13))
}

function getSeverity(actualValue: number, metric: Metric, config: SimulationConfig): AlarmSeverity | null {
  if (metric === 'air_temperature') {
    if (actualValue >= config.temperatureCriticalC) return 'critical'
    if (actualValue >= config.temperatureWarningC) return 'warning'
  }
  if (metric === 'soil_moisture') {
    if (actualValue <= config.soilMoistureCriticalPercent) return 'critical'
    if (actualValue <= config.soilMoistureWarningPercent) return 'warning'
  }
  return null
}

function thresholdFor(metric: Metric, config: SimulationConfig): number {
  if (metric === 'air_temperature') return config.temperatureWarningC
  if (metric === 'soil_moisture') return config.soilMoistureWarningPercent
  return 0
}

function makeAlarm(
  model: GreenhouseModel,
  simulatedAt: string,
  scenario: SimulationScenario,
  values: {
    deviceId: string | null
    metric: Metric | 'device_status'
    severity: AlarmSeverity
    title: string
    details: string
    actualValue: number
    thresholdValue: number
  },
): SimulatedAlarm {
  const { deviceId, metric, severity, title, details, actualValue, thresholdValue } = values
  const stableKey = `${deviceId ?? 'greenhouse'}:${metric}:${scenario}:${simulatedAt}`
  return {
    id: `sim-alarm:${stableKey}`,
    greenhouse_id: model.greenhouse.id,
    device_id: deviceId,
    metric,
    severity,
    title,
    details,
    actual_value: round(actualValue),
    threshold_value: thresholdValue,
    status: 'open',
    opened_at: simulatedAt,
    acknowledged_at: null,
    acknowledged_by: null,
    resolved_at: null,
    created_at: simulatedAt,
    source: 'simulated',
    deleted_at: null,
    deleted_by: null,
  }
}

function actuatorState(
  actuatorType: string | null,
  scenario: SimulationScenario,
): SimulatedActuatorState['state'] {
  if (scenario === 'high_temperature' && (actuatorType === 'vent_drive' || actuatorType === 'circulation_fan')) {
    return 'on'
  }
  if (scenario === 'low_soil_moisture' && (actuatorType === 'irrigation_valve' || actuatorType === 'water_pump')) {
    return 'on'
  }
  return actuatorType === 'water_pump' ? 'off' : 'auto'
}

export function validateSimulationConfig(config: SimulationConfig): SimulationConfigIssue[] {
  const issues: SimulationConfigIssue[] = []
  const fields: Array<keyof SimulationConfig> = [
    'offlineAfterMinutes',
    'temperatureWarningC',
    'temperatureCriticalC',
    'soilMoistureWarningPercent',
    'soilMoistureCriticalPercent',
  ]

  for (const field of fields) {
    if (!Number.isFinite(config[field]) || config[field] <= 0) {
      issues.push({ field, code: 'out_of_range', message: '阈值必须是大于 0 的有限数值。' })
    }
  }
  if (config.temperatureCriticalC <= config.temperatureWarningC) {
    issues.push({ field: 'temperatureCriticalC', code: 'threshold_order', message: '高温严重阈值必须大于提醒阈值。' })
  }
  if (config.soilMoistureCriticalPercent >= config.soilMoistureWarningPercent) {
    issues.push({ field: 'soilMoistureCriticalPercent', code: 'threshold_order', message: '土壤水分严重阈值必须低于提醒阈值。' })
  }
  return issues
}

export function buildSimulationSnapshot(
  model: GreenhouseModel,
  scenario: SimulationScenario,
  simulatedAt: Date,
  config: SimulationConfig,
  heartbeatAges: Record<string, number> = {},
): SimulatedSnapshot {
  const simulatedAtIso = simulatedAt.toISOString()
  const hour = simulatedAt.getUTCHours()
  const devicesById = new Map(model.devices.map((device) => [device.id, device]))
  const targetOffline = scenario === 'device_offline'
    ? model.devices.filter(({ device_type }) => device_type === 'sensor_node')
      .slice().sort((a, b) => a.code.localeCompare(b.code))[0]?.id
    : undefined

  const deviceStates: SimulatedDeviceState[] = model.devices
    .slice()
    .sort((a, b) => a.code.localeCompare(b.code))
    .map((device) => {
      const requestedAge = heartbeatAges[device.id]
      const age = Number.isFinite(requestedAge) && requestedAge >= 0
        ? requestedAge
        : device.id === targetOffline
          ? config.offlineAfterMinutes + 1
          : 0
      return {
        device_id: device.id,
        status: age >= config.offlineAfterMinutes ? 'offline' : 'online',
        simulated_at: new Date(simulatedAt.getTime() - age * 60_000).toISOString(),
        minutes_since_seen: round(age),
        source: 'simulated',
      }
    })
  const offlineDeviceIds = new Set(deviceStates
    .filter(({ status }) => status === 'offline')
    .map(({ device_id }) => device_id))

  const readings: SimulatedReading[] = model.sensorChannels
    .slice()
    .sort((a, b) => {
      const deviceA = devicesById.get(a.device_id)?.code ?? a.device_id
      const deviceB = devicesById.get(b.device_id)?.code ?? b.device_id
      return deviceA.localeCompare(deviceB) || a.channel_code.localeCompare(b.channel_code)
    })
    .flatMap((channel) => {
      const device = devicesById.get(channel.device_id)
      if (!device || offlineDeviceIds.has(device.id)) return []
      const depth = channel.height_reference === 'root_depth' ? channel.offset_z_m : 0
      const value = simulatedValue(channel.metric, scenario, hour, depth)
      const quality: ReadingQuality = 'good'
      return [{
        id: `sim-reading:${device.code}:${channel.channel_code}:${simulatedAtIso}`,
        device_id: device.id,
        channel_code: channel.channel_code,
        metric: channel.metric,
        value,
        unit: channel.unit,
        recorded_at: simulatedAtIso,
        received_at: simulatedAtIso,
        quality,
        source: 'simulated' as const,
      }]
    })

  const alarms: SimulatedAlarm[] = []
  const alarmedMetrics = new Set<string>()
  for (const reading of readings) {
    const severity = getSeverity(reading.value, reading.metric, config)
    const key = `${reading.device_id}:${reading.metric}`
    if (!severity || alarmedMetrics.has(key)) continue
    alarmedMetrics.add(key)
    const isTemperature = reading.metric === 'air_temperature'
    alarms.push(makeAlarm(model, simulatedAtIso, scenario, {
      deviceId: reading.device_id,
      metric: reading.metric,
      severity,
      title: isTemperature ? '冠层温度过高' : '根区土壤水分偏低',
      details: isTemperature
        ? `模拟冠层温度 ${reading.value}°C，提醒阈值 ${config.temperatureWarningC}°C。`
        : `模拟根区水分 ${reading.value}%，提醒阈值 ${config.soilMoistureWarningPercent}%。`,
      actualValue: reading.value,
      thresholdValue: thresholdFor(reading.metric, config),
    }))
  }

  for (const state of deviceStates) {
    if (state.status !== 'offline') continue
    const device = devicesById.get(state.device_id)
    alarms.push(makeAlarm(model, simulatedAtIso, scenario, {
      deviceId: state.device_id,
      metric: 'device_status',
      severity: 'warning',
      title: '设备离线',
      details: `${device?.name ?? '模拟设备'}已超过 ${config.offlineAfterMinutes} 分钟未模拟上报。`,
      actualValue: state.minutes_since_seen,
      thresholdValue: config.offlineAfterMinutes,
    }))
  }

  const actuatorStates: SimulatedActuatorState[] = model.devices
    .filter(({ device_type }) => device_type === 'actuator')
    .slice()
    .sort((a, b) => a.code.localeCompare(b.code))
    .map((device) => ({
      device_id: device.id,
      state: actuatorState(device.actuator_type, scenario),
      simulated_at: simulatedAtIso,
      source: 'simulated',
    }))

  return {
    source: 'simulated',
    scenario,
    simulatedAt: simulatedAtIso,
    readings,
    deviceStates,
    alarms,
    actuatorStates,
  }
}

export function transitionSimulatedAlarm(
  snapshot: SimulatedSnapshot,
  alarmId: string,
  action: 'acknowledge' | 'resolve',
  actor: string,
): SimulatedSnapshot {
  const alarm = snapshot.alarms.find((item) => item.id === alarmId)
  if (!alarm) throw new Error('alarm not found')
  if (!actor.trim()) throw new Error('alarm actor is required')
  if (action === 'acknowledge' && alarm.status !== 'open') {
    throw new Error('alarm must be open before acknowledgement')
  }
  if (action === 'resolve' && alarm.status !== 'acknowledged') {
    throw new Error('alarm must be acknowledged before resolution')
  }

  return {
    ...snapshot,
    alarms: snapshot.alarms.map((item) => {
      if (item.id !== alarmId) return item
      if (action === 'acknowledge') {
        return {
          ...item,
          status: 'acknowledged' as const,
          acknowledged_at: snapshot.simulatedAt,
          acknowledged_by: actor,
        }
      }
      return { ...item, status: 'resolved' as const, resolved_at: snapshot.simulatedAt }
    }),
  }
}
