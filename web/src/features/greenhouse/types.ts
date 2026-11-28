import type {
  Alarm,
  Device,
  DevicePlacement,
  DeviceSensorChannel,
  Greenhouse,
  GreenhouseZone,
  Metric,
  SensorReading,
} from '../dashboard/types'

export type GreenhouseModel = {
  greenhouse: Greenhouse
  zones: GreenhouseZone[]
  devices: Device[]
  sensorChannels: DeviceSensorChannel[]
  placements: DevicePlacementRecord[]
}

export type DevicePlacementRecord = DevicePlacement & { zone_code: string | null }

export type GreenhouseGeometryInput = Pick<
  Greenhouse,
  | 'total_span_m'
  | 'usable_width_m'
  | 'length_m'
  | 'bed_count'
  | 'bed_width_m'
  | 'bed_height_m'
  | 'rear_aisle_width_m'
  | 'inter_bed_aisle_width_m'
  | 'front_vent_reserve_width_m'
  | 'rear_wall_height_m'
  | 'front_eave_height_m'
  | 'ridge_height_m'
  | 'crop_canopy_height_m'
  | 'plant_rows_per_bed'
  | 'plant_row_spacing_m'
  | 'plant_spacing_m'
  | 'geometry_is_estimate'
>

export type GreenhouseZoneInput = Omit<GreenhouseZone, 'id' | 'greenhouse_id' | 'created_at'>

export type DevicePlacementInput = Omit<
  DevicePlacement,
  'greenhouse_id' | 'zone_id' | 'updated_at'
> & { zone_code: string | null }

export type GreenhouseLayoutInput = {
  geometry: GreenhouseGeometryInput
  zones: GreenhouseZoneInput[]
  placements: DevicePlacementInput[]
}

export type LayoutIssue = {
  field: string
  code: string
  message: string
}

export type SimulationScenario =
  | 'normal'
  | 'high_temperature'
  | 'low_soil_moisture'
  | 'device_offline'

export type SimulationConfig = {
  offlineAfterMinutes: number
  temperatureWarningC: number
  temperatureCriticalC: number
  soilMoistureWarningPercent: number
  soilMoistureCriticalPercent: number
}

export type SimulationConfigIssue = {
  field: keyof SimulationConfig
  code: string
  message: string
}

export type SimulatedActuatorState = {
  device_id: string
  state: 'off' | 'on' | 'auto'
  simulated_at: string
  source: 'simulated'
}

export type SimulatedReading = Omit<SensorReading, 'ingest_source'> & {
  channel_code: string
  source: 'simulated'
}

export type SimulatedDeviceState = {
  device_id: string
  status: 'online' | 'offline'
  simulated_at: string
  minutes_since_seen: number
  source: 'simulated'
}

export type SimulatedAlarm = Omit<Alarm, 'metric'> & {
  metric: Metric | 'device_status'
  source: 'simulated'
}

export type SimulatedSnapshot = {
  source: 'simulated'
  scenario: SimulationScenario
  simulatedAt: string
  readings: SimulatedReading[]
  deviceStates: SimulatedDeviceState[]
  alarms: SimulatedAlarm[]
  actuatorStates: SimulatedActuatorState[]
}
