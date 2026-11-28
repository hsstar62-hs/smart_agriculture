import type { Device, DeviceSensorChannel, Greenhouse } from '../dashboard/types'
import { deriveDefaultDevicePlacements, deriveDefaultZones } from '../greenhouse/layout'
import type { GreenhouseModel } from '../greenhouse/types'

const greenhouse: Greenhouse = {
  id: 'preview-greenhouse-01',
  code: 'YC-TOMATO-01',
  name: '运城番茄示范温室',
  province: '山西省',
  city: '运城市',
  crop: '番茄',
  area_m2: 656,
  responsible_person: '郝帅',
  created_at: '2026-11-25T00:00:00+08:00',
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
  updated_at: '2026-11-25T00:00:00+08:00',
}

const devices: Device[] = [
  {
    id: 'preview-gateway-01', greenhouse_id: greenhouse.id, code: 'GW-01', name: '温室边缘网关',
    device_type: 'gateway', actuator_type: null, protocol: 'ethernet', hardware_model: 'ZigBee / 4G 网关',
    gateway_id: null, status: 'online', status_source: 'simulated', signal_strength_dbm: null,
    last_seen_at: '2026-11-25T10:42:08+08:00', created_at: '2026-11-01T00:00:00+08:00',
  },
  {
    id: 'preview-air-east', greenhouse_id: greenhouse.id, code: 'STM-AIR-E', name: '东侧空气温湿度节点',
    device_type: 'sensor_node', actuator_type: null, protocol: 'zigbee', hardware_model: 'STM32 + SHT30',
    gateway_id: 'preview-gateway-01', status: 'online', status_source: 'simulated', signal_strength_dbm: -64,
    last_seen_at: '2026-11-25T10:42:03+08:00', created_at: '2026-11-01T00:00:00+08:00',
  },
  {
    id: 'preview-root-03', greenhouse_id: greenhouse.id, code: 'STM-ROOT-03', name: '栽培垄 03 根区节点',
    device_type: 'sensor_node', actuator_type: null, protocol: 'zigbee', hardware_model: 'STM32 + 土壤探头',
    gateway_id: 'preview-gateway-01', status: 'online', status_source: 'simulated', signal_strength_dbm: -61,
    last_seen_at: '2026-11-25T10:41:59+08:00', created_at: '2026-11-01T00:00:00+08:00',
  },
  {
    id: 'preview-fan-02', greenhouse_id: greenhouse.id, code: 'SIM-FAN-02', name: '循环风机 2 号',
    device_type: 'actuator', actuator_type: 'circulation_fan', protocol: 'zigbee', hardware_model: '模拟风机控制器',
    gateway_id: 'preview-gateway-01', status: 'offline', status_source: 'simulated', signal_strength_dbm: null,
    last_seen_at: '2026-11-25T10:21:17+08:00', created_at: '2026-11-01T00:00:00+08:00',
  },
]

const sensorChannels: DeviceSensorChannel[] = [
  {
    id: 'preview-air-temperature', device_id: 'preview-air-east', channel_code: 'air-temperature',
    metric: 'air_temperature', unit: '°C', offset_x_m: 0, offset_y_m: 0, offset_z_m: 0,
    height_reference: 'canopy_air', created_at: '2026-11-25T00:00:00+08:00',
  },
  {
    id: 'preview-air-humidity', device_id: 'preview-air-east', channel_code: 'air-humidity',
    metric: 'air_humidity', unit: '%', offset_x_m: 0, offset_y_m: 0, offset_z_m: 0,
    height_reference: 'canopy_air', created_at: '2026-11-25T00:00:00+08:00',
  },
  {
    id: 'preview-canopy-light', device_id: 'preview-air-east', channel_code: 'canopy-light',
    metric: 'light_intensity', unit: 'lx', offset_x_m: 0, offset_y_m: 0, offset_z_m: 0,
    height_reference: 'canopy_top', created_at: '2026-11-25T00:00:00+08:00',
  },
  {
    id: 'preview-root-moisture', device_id: 'preview-root-03', channel_code: 'root-moisture',
    metric: 'soil_moisture', unit: '%', offset_x_m: 0, offset_y_m: 0, offset_z_m: -0.08,
    height_reference: 'root_depth', created_at: '2026-11-25T00:00:00+08:00',
  },
]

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
} as const

const zoneInputs = deriveDefaultZones(geometry)
const zones = zoneInputs.map((zone, index) => ({
  ...zone,
  id: `preview-zone-${index + 1}`,
  greenhouse_id: greenhouse.id,
  created_at: greenhouse.created_at,
}))
const placementInputs = deriveDefaultDevicePlacements(
  { geometry, zones: zoneInputs, placements: [] },
  devices,
  sensorChannels,
  [],
)

export const greenhousePreviewModel: GreenhouseModel = {
  greenhouse,
  zones,
  devices,
  sensorChannels,
  placements: placementInputs.map((placement) => ({
    ...placement,
    greenhouse_id: greenhouse.id,
    zone_id: zones.find(({ code }) => code === placement.zone_code)?.id ?? null,
    updated_at: greenhouse.updated_at,
  })),
}

export const previewSceneLayers = {
  shell: true,
  cultivation: true,
  sensors: true,
  network: true,
  actuators: true,
} as const
