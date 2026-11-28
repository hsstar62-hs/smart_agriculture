import { describe, expect, it } from 'vitest'
import { createDevice, createGreenhouse } from '../../test/factories'
import type { DeviceSensorChannel } from '../dashboard/types'
import type { GreenhouseModel, SimulationConfig } from './types'
import { buildSimulationSnapshot, DEFAULT_SIMULATION_CONFIG, transitionSimulatedAlarm, validateSimulationConfig } from './simulation'

const simulatedAt = new Date('2026-11-19T08:00:00.000Z')
const config: SimulationConfig = {
  offlineAfterMinutes: 15,
  temperatureWarningC: 32,
  temperatureCriticalC: 36,
  soilMoistureWarningPercent: 35,
  soilMoistureCriticalPercent: 25,
}

const greenhouse = createGreenhouse()
const climateNode = createDevice({
  id: 'climate-west',
  code: 'SIM-AIR-W',
  name: '西段冠层环境模拟节点',
  greenhouse_id: greenhouse.id,
})
const rootNode = createDevice({
  id: 'root-bed-1',
  code: 'SIM-ROOT-B01-W',
  name: '栽培垄 1 西侧根区模拟节点',
  greenhouse_id: greenhouse.id,
})
const actuator = createDevice({
  id: 'valve-bed-1',
  code: 'SIM-VALVE-B01',
  name: '栽培垄 1 灌溉阀模拟设备',
  device_type: 'actuator',
  actuator_type: 'irrigation_valve',
  greenhouse_id: greenhouse.id,
})

const channels: DeviceSensorChannel[] = [
  {
    id: 'channel-temp', device_id: climateNode.id, channel_code: 'air-temperature',
    metric: 'air_temperature', unit: '°C', offset_x_m: 0, offset_y_m: 0, offset_z_m: 0,
    height_reference: 'canopy_air', created_at: simulatedAt.toISOString(),
  },
  {
    id: 'channel-humidity', device_id: climateNode.id, channel_code: 'air-humidity',
    metric: 'air_humidity', unit: '%', offset_x_m: 0, offset_y_m: 0, offset_z_m: 0,
    height_reference: 'canopy_air', created_at: simulatedAt.toISOString(),
  },
  {
    id: 'channel-light', device_id: climateNode.id, channel_code: 'canopy-light',
    metric: 'light_intensity', unit: 'lx', offset_x_m: 0, offset_y_m: 0, offset_z_m: 0,
    height_reference: 'canopy_top', created_at: simulatedAt.toISOString(),
  },
  {
    id: 'channel-root-shallow', device_id: rootNode.id, channel_code: 'root-shallow',
    metric: 'soil_moisture', unit: '%', offset_x_m: 0, offset_y_m: 0, offset_z_m: -0.05,
    height_reference: 'root_depth', created_at: simulatedAt.toISOString(),
  },
  {
    id: 'channel-root-deep', device_id: rootNode.id, channel_code: 'root-deep',
    metric: 'soil_moisture', unit: '%', offset_x_m: 0, offset_y_m: 0, offset_z_m: -0.15,
    height_reference: 'root_depth', created_at: simulatedAt.toISOString(),
  },
]

const model: GreenhouseModel = {
  greenhouse,
  zones: [],
  devices: [climateNode, rootNode, actuator],
  sensorChannels: channels,
  placements: [],
}

describe('buildSimulationSnapshot', () => {
  it('returns identical values and stable identifiers for the same fixed simulation input', () => {
    const first = buildSimulationSnapshot(model, 'normal', simulatedAt, config)
    const second = buildSimulationSnapshot(model, 'normal', simulatedAt, config)

    expect(second).toEqual(first)
    expect(first.source).toBe('simulated')
    expect(new Set(first.readings.map(({ id }) => id)).size).toBe(first.readings.length)
    expect(new Set(first.alarms.map(({ id }) => id)).size).toBe(first.alarms.length)
  })

  it('produces threshold alarms for high-temperature and low-soil scenarios', () => {
    const hot = buildSimulationSnapshot(model, 'high_temperature', simulatedAt, config)
    const dry = buildSimulationSnapshot(model, 'low_soil_moisture', simulatedAt, config)

    expect(hot.readings.find(({ metric }) => metric === 'air_temperature')?.value).toBeGreaterThanOrEqual(36)
    expect(hot.alarms).toContainEqual(expect.objectContaining({
      metric: 'air_temperature', severity: 'critical', source: 'simulated',
    }))
    expect(dry.readings.filter(({ metric }) => metric === 'soil_moisture').every(({ value }) => value <= 25)).toBe(true)
    expect(dry.alarms).toContainEqual(expect.objectContaining({
      metric: 'soil_moisture', severity: 'critical', source: 'simulated',
    }))
  })

  it('marks a deterministic sensor offline and creates an in-memory offline alarm', () => {
    const result = buildSimulationSnapshot(model, 'device_offline', simulatedAt, config)
    const offline = result.deviceStates.filter(({ status }) => status === 'offline')

    expect(offline).toHaveLength(1)
    expect(offline[0]).toMatchObject({ source: 'simulated', simulated_at: expect.any(String) })
    expect(result.readings.some(({ device_id }) => device_id === offline[0].device_id)).toBe(false)
    expect(result.alarms).toContainEqual(expect.objectContaining({
      device_id: offline[0].device_id,
      metric: 'device_status',
      title: '设备离线',
      source: 'simulated',
    }))
  })

  it('applies the offline timeout immediately before, at, and after its boundary', () => {
    const deviceId = climateNode.id
    const before = buildSimulationSnapshot(model, 'normal', simulatedAt, config, { [deviceId]: 14.999 })
    const at = buildSimulationSnapshot(model, 'normal', simulatedAt, config, { [deviceId]: 15 })
    const after = buildSimulationSnapshot(model, 'normal', simulatedAt, config, { [deviceId]: 15.001 })

    expect(before.deviceStates.find(({ device_id }) => device_id === deviceId)?.status).toBe('online')
    expect(at.deviceStates.find(({ device_id }) => device_id === deviceId)?.status).toBe('offline')
    expect(after.deviceStates.find(({ device_id }) => device_id === deviceId)?.status).toBe('offline')
  })

  it('shows only simulated actuator states and never mutates the stored device model', () => {
    const before = structuredClone(model.devices)
    const result = buildSimulationSnapshot(model, 'low_soil_moisture', simulatedAt, config)

    expect(result.actuatorStates).toEqual([expect.objectContaining({
      device_id: actuator.id,
      state: 'on',
      source: 'simulated',
    })])
    expect(model.devices).toEqual(before)
  })
})

describe('validateSimulationConfig', () => {
  it('accepts the labeled demo configuration and rejects invalid threshold order', () => {
    expect(validateSimulationConfig(DEFAULT_SIMULATION_CONFIG)).toEqual([])
    expect(validateSimulationConfig({ ...config, temperatureCriticalC: 30, soilMoistureCriticalPercent: 40 }))
      .toEqual(expect.arrayContaining([
        expect.objectContaining({ field: 'temperatureCriticalC', code: 'threshold_order' }),
        expect.objectContaining({ field: 'soilMoistureCriticalPercent', code: 'threshold_order' }),
      ]))
  })
})

describe('transitionSimulatedAlarm', () => {
  it('enforces open → acknowledged → resolved transitions in memory', () => {
    const initial = buildSimulationSnapshot(model, 'high_temperature', simulatedAt, config)
    const alarm = initial.alarms[0]
    const acknowledged = transitionSimulatedAlarm(initial, alarm.id, 'acknowledge', '郝帅')
    const resolved = transitionSimulatedAlarm(acknowledged, alarm.id, 'resolve', '郝帅')

    expect(initial.alarms[0].status).toBe('open')
    expect(acknowledged.alarms[0]).toMatchObject({ status: 'acknowledged', acknowledged_by: '郝帅' })
    expect(resolved.alarms[0].status).toBe('resolved')
  })

  it('rejects skipping acknowledgement and leaves the input snapshot unchanged', () => {
    const initial = buildSimulationSnapshot(model, 'high_temperature', simulatedAt, config)
    const before = structuredClone(initial)

    expect(() => transitionSimulatedAlarm(initial, initial.alarms[0].id, 'resolve', '郝帅')).toThrow(
      'alarm must be acknowledged before resolution',
    )
    expect(initial).toEqual(before)
  })
})
