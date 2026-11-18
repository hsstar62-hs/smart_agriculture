import { z } from 'zod'

const timestamp = z.iso.datetime({ offset: true })
const quality = z.enum(['good', 'suspect', 'invalid'])

const measurement = z
  .object({
    metric: z.enum(['air_temperature', 'air_humidity', 'soil_moisture', 'light_intensity']),
    value: z.number().finite(),
    unit: z.string(),
    quality,
  })
  .strict()
  .superRefine((item, context) => {
    const expectedUnit =
      item.metric === 'air_temperature' ? '°C' : item.metric === 'light_intensity' ? 'lx' : '%'
    if (item.unit !== expectedUnit) {
      context.addIssue({
        code: 'custom',
        path: ['unit'],
        message: 'unit does not match metric',
      })
    }
  })

export const TelemetryMessageV1 = z
  .object({
    schema_version: z.literal(1),
    message_id: z.string().trim().min(1).max(128),
    recorded_at: timestamp,
    measurements: z.array(measurement).min(1).max(4),
  })
  .strict()
  .superRefine((message, context) => {
    const metrics = new Set<string>()
    message.measurements.forEach((item, index) => {
      if (metrics.has(item.metric)) {
        context.addIssue({
          code: 'custom',
          path: ['measurements', index, 'metric'],
          message: 'metric must be unique within a batch',
        })
      }
      metrics.add(item.metric)
    })
  })

export const GatewayStatusMessageV1 = z
  .object({
    schema_version: z.literal(1),
    gateway_code: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/),
    reported_at: timestamp,
    status: z.enum(['online', 'offline', 'maintenance']),
  })
  .strict()

export type TelemetryMessage = z.infer<typeof TelemetryMessageV1>
export type GatewayStatusMessage = z.infer<typeof GatewayStatusMessageV1>
