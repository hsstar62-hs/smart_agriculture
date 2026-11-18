import assert from 'node:assert/strict'
import test from 'node:test'
import { GatewayStatusMessageV1, TelemetryMessageV1 } from './schemas.js'

test('accepts a valid version 1 telemetry batch', () => {
  const result = TelemetryMessageV1.safeParse({
    schema_version: 1,
    message_id: 'GW-01-2026-11-12T08:30:00Z-001',
    recorded_at: '2026-11-12T08:30:00Z',
    measurements: [
      { metric: 'air_temperature', value: 24.6, unit: '°C', quality: 'good' },
      { metric: 'air_humidity', value: 67.2, unit: '%', quality: 'good' },
    ],
  })

  assert.equal(result.success, true)
})

test('accepts only approved metric, unit and quality combinations', () => {
  const measurements = [
    { metric: 'air_temperature', value: -10, unit: '°C', quality: 'suspect' },
    { metric: 'air_humidity', value: 90, unit: '%', quality: 'invalid' },
    { metric: 'soil_moisture', value: 40, unit: '%', quality: 'good' },
    { metric: 'light_intensity', value: 1200, unit: 'lx', quality: 'good' },
  ]
  const result = TelemetryMessageV1.safeParse({
    schema_version: 1,
    message_id: 'message-1',
    recorded_at: '2026-11-12T08:30:00+08:00',
    measurements,
  })

  assert.equal(result.success, true)
})

test('rejects malformed, duplicate, oversized and identity-spoofing telemetry', () => {
  const valid = {
    schema_version: 1,
    message_id: 'message-1',
    recorded_at: '2026-11-12T08:30:00Z',
    measurements: [{ metric: 'air_temperature', value: 24.6, unit: '°C', quality: 'good' }],
  }
  const invalidPayloads = [
    { ...valid, schema_version: 2 },
    { ...valid, message_id: '' },
    { ...valid, recorded_at: '2026-11-12T08:30:00' },
    { ...valid, recorded_at: '2026-13-12T08:30:00Z' },
    { ...valid, measurements: [] },
    { ...valid, measurements: Array(5).fill(valid.measurements[0]) },
    { ...valid, measurements: [{ ...valid.measurements[0], value: Number.NaN }] },
    { ...valid, measurements: [{ ...valid.measurements[0], value: Number.POSITIVE_INFINITY }] },
    { ...valid, measurements: [{ ...valid.measurements[0], unit: '%' }] },
    { ...valid, measurements: [{ ...valid.measurements[0], quality: 'excellent' }] },
    { ...valid, measurements: [valid.measurements[0], valid.measurements[0]] },
    { ...valid, device_code: 'SPOOFED-NODE' },
    { ...valid, measurements: [{ ...valid.measurements[0], device_code: 'SPOOFED-NODE' }] },
    { ...valid, measurements: [{ ...valid.measurements[0], password: 'secret' }] },
  ]

  for (const payload of invalidPayloads) {
    assert.equal(TelemetryMessageV1.safeParse(payload).success, false)
  }
})

test('validates gateway status messages strictly', () => {
  assert.equal(
    GatewayStatusMessageV1.safeParse({
      schema_version: 1,
      gateway_code: 'GW-01',
      reported_at: '2026-11-12T08:30:00Z',
      status: 'online',
    }).success,
    true,
  )
  assert.equal(
    GatewayStatusMessageV1.safeParse({
      schema_version: 1,
      gateway_code: 'GW-01',
      reported_at: '2026-11-12T08:30:00',
      status: 'online',
    }).success,
    false,
  )
  assert.equal(
    GatewayStatusMessageV1.safeParse({
      schema_version: 1,
      gateway_code: 'GW-01',
      reported_at: '2026-11-12T08:30:00Z',
      status: 'unknown',
    }).success,
    false,
  )
  assert.equal(
    GatewayStatusMessageV1.safeParse({
      schema_version: 1,
      gateway_code: 'GW-01',
      reported_at: '2026-11-12T08:30:00Z',
      status: 'online',
      token: 'not-allowed',
    }).success,
    false,
  )
})
