export type Metric = 'air_temperature' | 'air_humidity' | 'soil_moisture' | 'light_intensity'

export type TimeRangeHours = 6 | 24
export type ReadingQuality = 'good' | 'suspect' | 'invalid'
export type DeviceStatus = 'online' | 'offline' | 'maintenance'
export type DeviceStatusSource = 'inventory' | 'mqtt' | 'simulated'
export type AlarmSeverity = 'info' | 'warning' | 'critical'
export type AlarmStatus = 'open' | 'acknowledged' | 'resolved'
export type AlarmSource = 'rule' | 'simulated'
export type ActuatorType = 'irrigation_valve' | 'water_pump' | 'vent_drive' | 'circulation_fan'
export type GreenhouseZoneType = 'rear_aisle' | 'bed' | 'workway' | 'vent_reserve' | 'service_area'
export type PlacementStatus = 'unplaced' | 'proposed' | 'simulated' | 'field_confirmed'
export type PlacementSource = 'auto' | 'manual'

export interface Greenhouse {
  id: string
  code: string
  name: string
  province: string
  city: string
  crop: string
  area_m2: number | null
  responsible_person: string
  created_at: string
  is_demo: boolean
  total_span_m: number
  usable_width_m: number
  length_m: number
  bed_count: number
  bed_width_m: number
  bed_height_m: number
  rear_aisle_width_m: number
  inter_bed_aisle_width_m: number
  front_vent_reserve_width_m: number
  rear_wall_height_m: number
  front_eave_height_m: number
  ridge_height_m: number
  crop_canopy_height_m: number
  plant_rows_per_bed: number
  plant_row_spacing_m: number
  plant_spacing_m: number
  geometry_is_estimate: boolean
  updated_at: string
}

export interface Device {
  id: string
  greenhouse_id: string
  code: string
  name: string
  device_type: 'gateway' | 'sensor_node' | 'actuator'
  actuator_type: ActuatorType | null
  protocol: 'ethernet' | 'zigbee' | 'wifi'
  hardware_model: string
  gateway_id: string | null
  status: DeviceStatus
  status_source: DeviceStatusSource
  signal_strength_dbm: number | null
  last_seen_at: string | null
  created_at: string
}

export interface GreenhouseZone {
  id: string
  greenhouse_id: string
  code: string
  name: string
  zone_type: GreenhouseZoneType
  x_start_m: number
  y_start_m: number
  length_m: number
  width_m: number
  height_m: number
  display_order: number
  is_estimate: boolean
  created_at: string
}

export interface DevicePlacement {
  device_id: string
  greenhouse_id: string
  zone_id: string | null
  x_m: number | null
  y_m: number | null
  z_m: number | null
  height_reference: 'ground' | 'bed_surface' | 'canopy' | 'structure'
  position_source: PlacementSource
  placement_status: PlacementStatus
  location_note: string
  updated_at: string
}

export interface DeviceSensorChannel {
  id: string
  device_id: string
  channel_code: string
  metric: Metric
  unit: string
  offset_x_m: number
  offset_y_m: number
  offset_z_m: number
  height_reference: 'canopy_air' | 'canopy_top' | 'root_depth'
  created_at: string
}

export interface SensorReading {
  id: string
  device_id: string
  metric: Metric
  value: number
  unit: string
  recorded_at: string
  received_at: string
  quality: ReadingQuality
  ingest_source?: 'seed' | 'mqtt' | 'simulated'
}

export interface Alarm {
  id: string
  greenhouse_id: string
  device_id: string | null
  metric: Metric
  severity: AlarmSeverity
  title: string
  details: string
  actual_value: number
  threshold_value: number
  status: AlarmStatus
  opened_at: string
  acknowledged_at: string | null
  acknowledged_by: string | null
  resolved_at: string | null
  created_at: string
  source: AlarmSource
  deleted_at: string | null
  deleted_by: string | null
}

export type GreenhouseSummary = Pick<
  Greenhouse,
  'id' | 'code' | 'name' | 'province' | 'city' | 'crop' | 'area_m2' | 'is_demo'
>

export interface DashboardSnapshot {
  greenhouse: Greenhouse
  devices: Device[]
  readings: SensorReading[]
  alarms: Alarm[]
  fetchedAt: string
}

type Table<Row> = {
  Row: Row & Record<string, unknown>
  Insert: Partial<Row> & Record<string, unknown>
  Update: Partial<Row> & Record<string, unknown>
  Relationships: []
}

export interface Database {
  public: {
    Tables: {
      greenhouses: Table<Greenhouse>
      devices: Table<Device>
      sensor_readings: Table<SensorReading>
      alarms: Table<Alarm>
      greenhouse_zones: Table<GreenhouseZone>
      device_placements: Table<DevicePlacement>
      device_sensor_channels: Table<DeviceSensorChannel>
    }
    Views: Record<never, never>
    Functions: {
      ops_job: { Args: Record<PropertyKey, never>; Returns: string }
      ops_roster: { Args: Record<PropertyKey, never>; Returns: import('../ops/jobs').Member[] }
      assign_ops_job: { Args:{p_user:string;p_job:string;p_site:string}; Returns:undefined }
      ops_audit: { Args: Record<PropertyKey, never>; Returns: import('../ops/jobs').EventRow[] }
      ops_drill_feed: { Args:{p_site:string}; Returns:import('../ops/drills').Drill[] }
      ops_drill_action: { Args:{p_site:string;p_action:string;p_scenario:string;p_id:string|null;p_version:number;p_note:string}; Returns:undefined }
      current_user_is_operator: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      current_user_is_operator_admin: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      list_operator_applications: {
        Args: Record<PropertyKey, never>
        Returns: Array<{
          user_id: string
          email: string
          created_at: string
          status: string
          reviewed_at: string | null
        }>
      }
      review_operator_application: {
        Args: { p_user_id: string; p_decision: string }
        Returns: undefined
      }
      acknowledge_alarm: {
        Args: { p_alarm_id: string }
        Returns: undefined
      }
      resolve_alarm: {
        Args: { p_alarm_id: string }
        Returns: undefined
      }
      delete_resolved_alarm: {
        Args: { p_alarm_id: string }
        Returns: undefined
      }
      create_simulated_alarm: {
        Args: { p_greenhouse_id: string }
        Returns: string
      }
      soft_delete_simulated_alarm: {
        Args: { p_alarm_id: string }
        Returns: string
      }
      restore_simulated_alarm: {
        Args: { p_alarm_id: string }
        Returns: undefined
      }
      save_demo_greenhouse_layout: {
        Args: { p_greenhouse_id: string; p_layout: Record<string, unknown> }
        Returns: undefined
      }
      replace_demo_simulated_telemetry: {
        Args: { p_greenhouse_id: string; p_snapshot: Record<string, unknown> }
        Returns: number
      }
    }
    Enums: Record<never, never>
    CompositeTypes: Record<never, never>
  }
}
