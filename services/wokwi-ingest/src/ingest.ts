import { z } from 'zod'
import {
  WOKWI_DEVICE_CODE,
  WOKWI_MAX_PAYLOAD_BYTES,
  WOKWI_METRICS,
  WOKWI_TIMESTAMP_WINDOW_MS,
  WOKWI_TOPIC,
  type WokwiTelemetry,
} from './contracts.js'

const metricNames = Object.keys(WOKWI_METRICS) as [keyof typeof WOKWI_METRICS, ...Array<keyof typeof WOKWI_METRICS>]

const MeasurementSchema = z.object({
  metric: z.enum(metricNames),
  value: z.number().finite(),
  unit: z.string(),
  quality: z.literal('good'),
}).strict().refine(({ metric, value }) => {
  if (metric === 'air_temperature') return value >= -40 && value <= 80
  if (metric === 'light_intensity') return value >= 0 && value <= 50_000
  return value >= 0 && value <= 100
})

const EnvelopeSchema = z.object({
  schema_version: z.literal(1),
  message_id: z.string().regex(/^SIM-ESP32-01-[0-9]{10,12}-[1-9][0-9]*$/),
  recorded_at: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/),
  measurements: z.array(MeasurementSchema).length(4),
}).strict()

export type ParseWokwiTelemetryResult =
  | { accepted: true; message: WokwiTelemetry }
  | { accepted: false; reason: string }

function reject(reason: string): ParseWokwiTelemetryResult {
  return { accepted: false, reason }
}

export function parseWokwiTelemetry(
  topic: string,
  payload: Buffer,
  now = new Date(),
): ParseWokwiTelemetryResult {
  if (topic !== WOKWI_TOPIC) return reject('topic-mismatch')
  if (payload.byteLength === 0 || payload.byteLength > WOKWI_MAX_PAYLOAD_BYTES) {
    return reject('payload-size-invalid')
  }

  let decoded: unknown
  try {
    decoded = JSON.parse(payload.toString('utf8')) as unknown
  } catch {
    return reject('malformed-json')
  }

  const parsed = EnvelopeSchema.safeParse(decoded)
  if (!parsed.success) return reject('invalid-envelope')

  const recordedAtMs = Date.parse(parsed.data.recorded_at)
  const idParts = parsed.data.message_id.match(/^SIM-ESP32-01-([0-9]{10,12})-([1-9][0-9]*)$/)
  if (!idParts || !Number.isFinite(recordedAtMs) || recordedAtMs % 1000 !== 0) {
    return reject('invalid-message-time')
  }
  if (new Date(recordedAtMs).toISOString().replace('.000Z', 'Z') !== parsed.data.recorded_at) {
    return reject('invalid-message-time')
  }
  if (Number(idParts[1]) !== recordedAtMs / 1000) return reject('message-id-time-mismatch')
  if (!Number.isFinite(now.getTime()) || Math.abs(recordedAtMs - now.getTime()) > WOKWI_TIMESTAMP_WINDOW_MS) {
    return reject('timestamp-outside-window')
  }

  const seen = new Set<string>()
  for (const measurement of parsed.data.measurements) {
    if (seen.has(measurement.metric)) return reject('duplicate-metric')
    seen.add(measurement.metric)
    if (measurement.unit !== WOKWI_METRICS[measurement.metric]) return reject('invalid-measurement')
  }
  if (seen.size !== Object.keys(WOKWI_METRICS).length) return reject('metric-set-incomplete')

  return { accepted: true, message: parsed.data as WokwiTelemetry }
}

export { WOKWI_DEVICE_CODE, WOKWI_TOPIC }
