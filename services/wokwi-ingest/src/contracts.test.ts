import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseWokwiTelemetry, WOKWI_TOPIC } from './ingest.js'

const now = new Date('2026-11-27T12:33:00.000Z')
const payload = {
  schema_version: 1,
  message_id: 'SIM-ESP32-01-1795782780-2',
  recorded_at: '2026-11-27T12:33:00Z',
  measurements: [
    { metric: 'air_temperature', value: 24.6, unit: '°C', quality: 'good' },
    { metric: 'air_humidity', value: 67.2, unit: '%', quality: 'good' },
    { metric: 'soil_moisture', value: 4.88, unit: '%', quality: 'good' },
    { metric: 'light_intensity', value: 1684.98, unit: 'lx', quality: 'good' },
  ],
}

function encode(value: unknown): Buffer {
  return Buffer.from(JSON.stringify(value))
}

test('accepts the exact Wokwi topic and firmware envelope', () => {
  const parsed = parseWokwiTelemetry(WOKWI_TOPIC, encode(payload), now)

  assert.equal(parsed.accepted, true)
  if (parsed.accepted) {
    assert.equal(parsed.message.message_id, payload.message_id)
    assert.equal(parsed.message.measurements.length, 4)
  }
})

test('rejects alternate topics and malformed JSON', () => {
  assert.equal(parseWokwiTelemetry(`${WOKWI_TOPIC}/other`, encode(payload), now).accepted, false)
  assert.equal(parseWokwiTelemetry(WOKWI_TOPIC, Buffer.from('{broken'), now).accepted, false)
})

test('rejects an oversized payload', () => {
  assert.equal(parseWokwiTelemetry(WOKWI_TOPIC, Buffer.alloc(16 * 1024 + 1), now).accepted, false)
})

test('rejects another simulator identity and a message ID timestamp mismatch', () => {
  assert.equal(
    parseWokwiTelemetry(WOKWI_TOPIC, encode({ ...payload, message_id: 'SIM-ESP32-02-1795782780-2' }), now).accepted,
    false,
  )
  assert.equal(
    parseWokwiTelemetry(WOKWI_TOPIC, encode({ ...payload, message_id: 'SIM-ESP32-01-1795782781-2' }), now).accepted,
    false,
  )
})

test('rejects unknown, duplicate, missing, and extra metrics', () => {
  const [temperature, humidity, soil, light] = payload.measurements

  for (const measurements of [
    [{ ...temperature, metric: 'unknown_metric' }, humidity, soil, light],
    [temperature, humidity, soil],
    [temperature, humidity, soil, light, { ...light }],
    [temperature, humidity, soil, { ...light, metric: 'soil_moisture' }],
  ]) {
    assert.equal(parseWokwiTelemetry(WOKWI_TOPIC, encode({ ...payload, measurements }), now).accepted, false)
  }
})

test('rejects invalid units and non-finite measurement values', () => {
  const invalidUnit = payload.measurements.map((item) =>
    item.metric === 'air_temperature' ? { ...item, unit: '%' } : item,
  )
  assert.equal(parseWokwiTelemetry(WOKWI_TOPIC, encode({ ...payload, measurements: invalidUnit }), now).accepted, false)

  const nonFinite = Buffer.from(
    JSON.stringify(payload).replace('"value":24.6', '"value":1e999'),
  )
  assert.equal(parseWokwiTelemetry(WOKWI_TOPIC, nonFinite, now).accepted, false)

  const outsideSensorRange = payload.measurements.map((item) =>
    item.metric === 'light_intensity' ? { ...item, value: 50_001 } : item,
  )
  assert.equal(
    parseWokwiTelemetry(WOKWI_TOPIC, encode({ ...payload, measurements: outsideSensorRange }), now).accepted,
    false,
  )
})

test('rejects timestamps outside the five-minute acceptance window', () => {
  const oldMessage = {
    ...payload,
    message_id: 'SIM-ESP32-01-1795782420-3',
    recorded_at: '2026-11-27T12:27:00Z',
  }
  const futureMessage = {
    ...payload,
    message_id: 'SIM-ESP32-01-1795783140-4',
    recorded_at: '2026-11-27T12:39:00Z',
  }

  assert.equal(parseWokwiTelemetry(WOKWI_TOPIC, encode(oldMessage), now).accepted, false)
  assert.equal(parseWokwiTelemetry(WOKWI_TOPIC, encode(futureMessage), now).accepted, false)
})

test('rejects non-UTC and unexpected envelope fields', () => {
  assert.equal(
    parseWokwiTelemetry(WOKWI_TOPIC, encode({ ...payload, recorded_at: '2026-11-27T12:33:00+08:00' }), now).accepted,
    false,
  )
  assert.equal(parseWokwiTelemetry(WOKWI_TOPIC, encode({ ...payload, extra: true }), now).accepted, false)
  assert.equal(
    parseWokwiTelemetry(WOKWI_TOPIC, encode({
      ...payload,
      message_id: 'SIM-ESP32-01-1772496000-3',
      recorded_at: '2026-02-31T00:00:00Z',
    }), new Date('2026-03-03T00:00:00Z')).accepted,
    false,
  )
})
