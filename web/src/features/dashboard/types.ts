export type Metric = 'air_temperature' | 'air_humidity' | 'soil_moisture' | 'light_intensity'

export type TimeRangeHours = 6 | 24
export type ReadingQuality = 'good' | 'suspect' | 'invalid'
export type DeviceStatus = 'online' | 'offline' | 'maintenance'
export type AlarmSeverity = 'info' | 'warning' | 'critical'
export type AlarmStatus = 'open' | 'acknowledged' | 'resolved'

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
}

export interface Device {
  id: string
  greenhouse_id: string
  code: string
  name: string
  device_type: 'gateway' | 'sensor_node'
  protocol: 'ethernet' | 'zigbee'
  hardware_model: string
  gateway_id: string | null
  status: DeviceStatus
  signal_strength_dbm: number | null
  last_seen_at: string | null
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
  ingest_source?: 'seed' | 'mqtt'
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
    }
    Views: Record<never, never>
    Functions: {
      acknowledge_alarm: {
        Args: { p_alarm_id: string }
        Returns: undefined
      }
      resolve_alarm: {
        Args: { p_alarm_id: string }
        Returns: undefined
      }
    }
    Enums: Record<never, never>
    CompositeTypes: Record<never, never>
  }
}
