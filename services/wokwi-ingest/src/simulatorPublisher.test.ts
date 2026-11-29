import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { test } from 'node:test'
import type { IClientOptions, MqttClient } from 'mqtt'
import { WOKWI_TOPIC } from './contracts.js'
import { parseWokwiTelemetry } from './ingest.js'
import {
  createSimulatedTelemetry,
  loadSimulatorPublisherConfig,
  startSimulatorPublisher,
} from './simulatorPublisher.js'

class FakeMqttClient extends EventEmitter {
  connected = false
  ended = false
  published: Array<{ topic: string; payload: Buffer; options: unknown }> = []
  endCount = 0

  publish(topic: string, payload: Buffer, options: unknown, callback?: (error?: Error | null) => void): this {
    this.published.push({ topic, payload, options })
    callback?.(null)
    return this
  }

  end(_force?: boolean, _options?: unknown, callback?: () => void): this {
    this.endCount += 1
    this.ended = true
    callback?.()
    return this
  }
}

test('creates deterministic bounded telemetry that matches the Wokwi receiver contract', () => {
  const now = new Date('2026-11-28T14:16:00.789Z')
  const message = createSimulatedTelemetry(now)
  const repeated = createSimulatedTelemetry(now)

  assert.deepEqual(message, repeated)
  assert.equal(message.recorded_at, '2026-11-28T14:16:00Z')
  assert.match(message.message_id, /^SIM-ESP32-01-1795875360-[1-9][0-9]*$/)
  assert.deepEqual(message.measurements.map(({ metric, unit }) => [metric, unit]), [
    ['air_temperature', '°C'],
    ['air_humidity', '%'],
    ['soil_moisture', '%'],
    ['light_intensity', 'lx'],
  ])
  for (const measurement of message.measurements) assert.ok(Number.isFinite(measurement.value))
  assert.ok(message.measurements[0]!.value >= -40 && message.measurements[0]!.value <= 80)
  assert.ok(message.measurements[1]!.value >= 0 && message.measurements[1]!.value <= 100)
  assert.ok(message.measurements[2]!.value >= 0 && message.measurements[2]!.value <= 100)
  assert.ok(message.measurements[3]!.value >= 0 && message.measurements[3]!.value <= 50_000)
  assert.deepEqual(
    parseWokwiTelemetry(WOKWI_TOPIC, Buffer.from(JSON.stringify(message)), now),
    { accepted: true, message },
  )
})

test('adds deterministic temperature and soil-moisture excursions only in their scheduled windows', () => {
  const normal = createSimulatedTelemetry(new Date(1_800_000_090_000))
  const soilExcursion = createSimulatedTelemetry(new Date(1_800_000_005_000))
  const temperatureExcursion = createSimulatedTelemetry(new Date(1_800_000_305_000))
  const at = (message: ReturnType<typeof createSimulatedTelemetry>, metric: string) =>
    message.measurements.find((measurement) => measurement.metric === metric)!.value

  assert.ok(at(normal, 'air_temperature') < 32)
  assert.ok(at(normal, 'soil_moisture') > 35)
  assert.equal(at(soilExcursion, 'soil_moisture'), 23)
  assert.equal(at(temperatureExcursion, 'air_temperature'), 36.8)
  assert.deepEqual(soilExcursion, createSimulatedTelemetry(new Date(1_800_000_005_000)))
  assert.deepEqual(temperatureExcursion, createSimulatedTelemetry(new Date(1_800_000_305_000)))

  for (const message of [normal, soilExcursion, temperatureExcursion]) {
    assert.ok(at(message, 'air_temperature') >= -40 && at(message, 'air_temperature') <= 80)
    assert.ok(at(message, 'air_humidity') >= 0 && at(message, 'air_humidity') <= 100)
    assert.ok(at(message, 'soil_moisture') >= 0 && at(message, 'soil_moisture') <= 100)
    assert.ok(at(message, 'light_intensity') >= 0 && at(message, 'light_intensity') <= 50_000)
    assert.deepEqual(
      parseWokwiTelemetry(WOKWI_TOPIC, Buffer.from(JSON.stringify(message)), new Date(message.recorded_at)),
      { accepted: true, message },
    )
  }
})

test('requires an explicit enable flag before publisher configuration is returned', () => {
  assert.throws(() => loadSimulatorPublisherConfig({}), /publisher is disabled/)
  assert.throws(
    () => loadSimulatorPublisherConfig({ WOKWI_SIMULATOR_PUBLISHER_ENABLED: 'false' }),
    /publisher is disabled/,
  )
  assert.deepEqual(
    loadSimulatorPublisherConfig({ WOKWI_SIMULATOR_PUBLISHER_ENABLED: 'true' }),
    { intervalMs: 10_000 },
  )
})

test('publishes only to the fixed topic without retain and clears its interval on close', async () => {
  const client = new FakeMqttClient()
  let brokerUrl = ''
  let clientOptions: IClientOptions | undefined
  let timerCallback: (() => void) | undefined
  let timerDelay = 0
  let clearedTimer: unknown
  let currentTime = new Date('2026-11-28T14:16:00.789Z')
  const runtime = startSimulatorPublisher({ intervalMs: 10_000 }, {
    now: () => currentTime,
    createMqttClient: (url, options) => {
      brokerUrl = url
      clientOptions = options
      return client as unknown as MqttClient
    },
    setInterval: ((callback: () => void, delay: number) => {
      timerCallback = callback
      timerDelay = delay
      return 17 as unknown as ReturnType<typeof setInterval>
    }) as typeof setInterval,
    clearInterval: ((timer: unknown) => { clearedTimer = timer }) as typeof clearInterval,
    logger: () => undefined,
  })

  assert.equal(brokerUrl, 'mqtt://broker.hivemq.com:1883')
  assert.equal(clientOptions?.clientId?.toString().startsWith('tomato-ecs-simulator-'), true)
  assert.equal(clientOptions?.reconnectPeriod, 1_000)
  assert.equal(timerDelay, 10_000)
  assert.equal(client.published.length, 0)

  client.connected = true
  client.emit('connect')
  currentTime = new Date('2026-11-28T14:16:10.789Z')
  timerCallback?.()
  assert.equal(client.published.length, 2)
  for (const published of client.published) {
    assert.equal(published.topic, WOKWI_TOPIC)
    assert.deepEqual(published.options, { qos: 0, retain: false })
    const parsed = parseWokwiTelemetry(WOKWI_TOPIC, published.payload, new Date('2026-11-28T14:16:10.789Z'))
    assert.equal(parsed.accepted, true)
  }

  client.connected = false
  client.emit('offline')
  timerCallback?.()
  assert.equal(client.published.length, 2)

  await runtime.close()
  assert.equal(client.ended, true)
  assert.equal(client.endCount, 1)
  assert.equal(clearedTimer, 17)
})
