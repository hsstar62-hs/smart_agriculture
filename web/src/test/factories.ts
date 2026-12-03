import type {
  Alarm,
  DashboardSnapshot,
  Device,
  Greenhouse,
  GreenhouseSummary,
  SensorReading,
} from '../features/dashboard/types'

const metricUnits: Record<SensorReading['metric'], string> = {
  air_temperature: '°C',
  air_humidity: '%',
  soil_moisture: '%',
  light_intensity: 'lx',
}

export function createSensorReading(overrides: Partial<SensorReading> = {}): SensorReading {
  const metric = overrides.metric ?? 'air_temperature'

  return {
    id: 'reading-0001',
    device_id: 'device-0001',
    metric,
    value: 22,
    unit: metricUnits[metric],
    recorded_at: '2026-11-12T09:00:00Z',
    received_at: '2026-11-12T09:02:00Z',
    quality: 'good',
    ...overrides,
  }
}

export function createGreenhouse(overrides: Partial<Greenhouse> = {}): Greenhouse {
  return {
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
    ...overrides,
  }
}

export function createGreenhouseSummary(
  overrides: Partial<GreenhouseSummary> = {},
): GreenhouseSummary {
  const greenhouse = createGreenhouse(overrides)
  return {
    id: greenhouse.id,
    code: greenhouse.code,
    name: greenhouse.name,
    province: greenhouse.province,
    city: greenhouse.city,
    crop: greenhouse.crop,
    area_m2: greenhouse.area_m2,
    is_demo: greenhouse.is_demo,
    ...overrides,
  }
}

export function createDevice(overrides: Partial<Device> = {}): Device {
  return {
    id: 'device-1',
    greenhouse_id: 'greenhouse-1',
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
    ...overrides,
  }
}

export function createAlarm(overrides: Partial<Alarm> = {}): Alarm {
  return {
    id: 'alarm-1',
    greenhouse_id: 'greenhouse-1',
    device_id: 'device-1',
    metric: 'soil_moisture',
    severity: 'warning',
    title: '土壤湿度偏低',
    details: '演示告警：土壤湿度低于设定阈值。',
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
    ...overrides,
  }
}

export function createDashboardSnapshot(
  overrides: Partial<DashboardSnapshot> = {},
): DashboardSnapshot {
  const greenhouse = overrides.greenhouse ?? createGreenhouse()
  const device = createDevice({ greenhouse_id: greenhouse.id })

  return {
    greenhouse,
    devices: [device],
    readings: [createSensorReading({ device_id: device.id })],
    alarms: [createAlarm({ greenhouse_id: greenhouse.id, device_id: device.id })],
    fetchedAt: '2026-11-12T10:01:00Z',
    ...overrides,
  }
}
