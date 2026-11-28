export const WOKWI_TOPIC =
  'wokwi-demo/yc-tomato/SIM-TOMATO-01/devices/SIM-ESP32-01/telemetry'

export const WOKWI_DEVICE_CODE = 'SIM-ESP32-01'
export const WOKWI_MAX_PAYLOAD_BYTES = 16 * 1024
export const WOKWI_TIMESTAMP_WINDOW_MS = 5 * 60 * 1000

export const WOKWI_METRICS = {
  air_temperature: '°C',
  air_humidity: '%',
  soil_moisture: '%',
  light_intensity: 'lx',
} as const

export type WokwiMetric = keyof typeof WOKWI_METRICS

export interface WokwiMeasurement {
  metric: WokwiMetric
  value: number
  unit: (typeof WOKWI_METRICS)[WokwiMetric]
  quality: 'good'
}

export interface WokwiTelemetry {
  schema_version: 1
  message_id: string
  recorded_at: string
  measurements: WokwiMeasurement[]
}
