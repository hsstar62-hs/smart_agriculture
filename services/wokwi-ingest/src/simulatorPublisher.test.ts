import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { test } from 'node:test'
import type { IClientOptions, MqttClient } from 'mqtt'
import { WOKWI_DEVICE_CODE, WOKWI_METRICS, WOKWI_TOPIC } from './contracts.js'
import { parseWokwiTelemetry } from './ingest.js'
import {
  createSimulatedTelemetry,
  loadSimulatorPublisherConfig,
  startSimulatorPublisher,
} from './simulatorPublisher.js'

const enabledEnvironment = { WOKWI_SIMULATOR_PUBLISHER_ENABLED: 'true' }
const dayMs = 24 * 60 * 60 * 1_000
const chinaOffsetMs = 8 * 60 * 60 * 1_000

function atChinaTime(hour: number, minute = 0): Date {
  return new Date(Date.UTC(2026, 5, 1, hour - 8, minute))
}

test('creates a deterministic receiver-valid message with the four metrics in contract order', () => {
  const now = new Date('2026-06-01T04:00:00.000Z')
  const first = createSimulatedTelemetry(now)
  const second = createSimulatedTelemetry(now)

  assert.deepEqual(first, second)
  assert.deepEqual(first.measurements.map(({ metric, unit }) => [metric, unit]), [
    ['air_temperature', '°C'],
    ['air_humidity', '%'],
    ['soil_moisture', '%'],
    ['light_intensity', 'lx'],
  ])
  assert.equal(first.message_id.startsWith(`${WOKWI_DEVICE_CODE}-${Math.floor(now.getTime() / 1_000)}-`), true)
  assert.deepEqual(parseWokwiTelemetry(WOKWI_TOPIC, Buffer.from(JSON.stringify(first)), now), {
    accepted: true,
    message: first,
  })
})

test('keeps all greenhouse measurements within their bounded 24-hour profiles', () => {
  const values = new Map<keyof typeof WOKWI_METRICS, number[]>()
  for (let offset = 0; offset < dayMs; offset += 10 * 60 * 1_000) {
    const message = createSimulatedTelemetry(new Date(Date.UTC(2026, 5, 1) + offset))
    for (const reading of message.measurements) {
      const series = values.get(reading.metric) ?? []
      series.push(reading.value)
      values.set(reading.metric, series)
    }
  }

  const range = (metric: keyof typeof WOKWI_METRICS) => {
    const samples = values.get(metric) ?? []
    return { min: Math.min(...samples), max: Math.max(...samples) }
  }
  assert.ok(range('air_temperature').min >= 17.5)
  assert.ok(range('air_temperature').max <= 25)
  assert.ok(range('air_humidity').min >= 63)
  assert.ok(range('air_humidity').max <= 77)
  assert.ok(range('soil_moisture').min >= 34)
  assert.ok(range('soil_moisture').max <= 42)
  assert.ok(range('light_intensity').min >= 0)
  assert.ok(range('light_intensity').max <= 28_000)
})

test('models warmer daylight, cooler tomato nights, and higher nighttime humidity', () => {
  const measurement = (hour: number, metric: keyof typeof WOKWI_METRICS) =>
    createSimulatedTelemetry(atChinaTime(hour)).measurements.find((reading) => reading.metric === metric)!

  const nightTemperature = measurement(3, 'air_temperature').value
  const dayTemperature = measurement(15, 'air_temperature').value
  const nightHumidity = measurement(3, 'air_humidity').value
  const dayHumidity = measurement(15, 'air_humidity').value

  assert.ok(nightTemperature >= 17.5 && nightTemperature <= 18.5)
  assert.ok(dayTemperature >= 24 && dayTemperature <= 25)
  assert.ok(nightHumidity > dayHumidity)
  assert.ok(nightHumidity <= 77)
})

test('keeps each 10-second sample smooth across midnight and daylight boundaries', () => {
  for (const [hour, minute] of [[0, 0], [6, 0], [18, 0]] as const) {
    const before = createSimulatedTelemetry(new Date(atChinaTime(hour, minute).getTime() - 10_000))
    const after = createSimulatedTelemetry(new Date(atChinaTime(hour, minute).getTime() + 10_000))
    const beforeByMetric = new Map(before.measurements.map((reading) => [reading.metric, reading.value]))
    const deltas = after.measurements.map((reading) => Math.abs(reading.value - (beforeByMetric.get(reading.metric) ?? 0)))

    assert.ok(deltas[0]! <= 0.2, `temperature changed ${deltas[0]} °C near ${hour}:00`)
    assert.ok(deltas[1]! <= 0.2, `humidity changed ${deltas[1]}% near ${hour}:00`)
    assert.ok(deltas[2]! <= 0.03, `soil moisture changed ${deltas[2]}% near ${hour}:00`)
    assert.ok(deltas[3]! <= 100, `light changed ${deltas[3]} lx near ${hour}:00`)
  }
})

test('rejects invalid timestamps before generating telemetry', () => {
  assert.throws(() => createSimulatedTelemetry(new Date(Number.NaN)), RangeError)
})

test('requires the exact explicit publisher opt-in', () => {
  assert.throws(() => loadSimulatorPublisherConfig({}), /WOKWI_SIMULATOR_PUBLISHER_ENABLED=true/)
  assert.throws(
    () => loadSimulatorPublisherConfig({ WOKWI_SIMULATOR_PUBLISHER_ENABLED: 'false' }),
    /WOKWI_SIMULATOR_PUBLISHER_ENABLED=true/,
  )
  assert.deepEqual(loadSimulatorPublisherConfig(enabledEnvironment), { intervalMs: 10_000 })
})

class FakePublisherClient extends EventEmitter {
  connected = false
  publications: Array<{ topic: string; payload: string; options: unknown }> = []
  ended = false

  publish(topic: string, payload: string, options: unknown): this {
    this.publications.push({ topic, payload, options })
    return this
  }

  end(_force?: boolean, _options?: unknown, callback?: () => void): this {
    this.ended = true
    callback?.()
    return this
  }
}

test('publishes only the current sample to the fixed topic and clears its timer on close', async () => {
  const client = new FakePublisherClient()
  let brokerUrl = ''
  let options: IClientOptions | undefined
  let tick: (() => void) | undefined
  let intervalMs = 0
  let clearedTimer: unknown
  let now = new Date('2026-06-01T04:00:00.000Z')
  const runtime = startSimulatorPublisher(loadSimulatorPublisherConfig(enabledEnvironment), {
    createMqttClient: (url, clientOptions) => {
      brokerUrl = url
      options = clientOptions
      return client as unknown as MqttClient
    },
    now: () => now,
    setInterval: (callback, milliseconds) => {
      tick = callback
      intervalMs = milliseconds
      return 42 as unknown as ReturnType<typeof setInterval>
    },
    clearInterval: (handle) => { clearedTimer = handle },
  })

  assert.equal(brokerUrl, 'mqtt://broker.hivemq.com:1883')
  assert.equal(options?.queueQoSZero, false)
  assert.equal(intervalMs, 10_000)
  tick?.()
  assert.equal(client.publications.length, 0)

  now = new Date('2026-06-01T04:00:10.000Z')
  client.connected = true
  client.emit('connect')
  tick?.()
  assert.equal(client.publications.length, 1)
  assert.equal(client.publications[0]?.topic, WOKWI_TOPIC)
  assert.deepEqual(client.publications[0]?.options, { qos: 0, retain: false })
  const published = JSON.parse(client.publications[0]?.payload ?? '{}') as { recorded_at: string }
  assert.equal(published.recorded_at, '2026-06-01T04:00:10Z')

  client.connected = false
  client.emit('offline')
  now = new Date('2026-06-01T04:00:20.000Z')
  tick?.()
  assert.equal(client.publications.length, 1)

  await runtime.close()
  assert.equal(clearedTimer, 42)
  assert.equal(client.ended, true)
})
