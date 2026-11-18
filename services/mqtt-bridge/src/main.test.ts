import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import test from 'node:test'
import type { IClientOptions, MqttClient } from 'mqtt'
import { startBridgeRuntime, loadBridgeEnvironment } from './main.js'
import type { TelemetryRepository } from './ingest/handler.js'

const telemetryTopic = 'yc/tomato/v1/greenhouses/YC-TOMATO-01/devices/STM32-T01/telemetry'
const gatewayFilter = 'yc/tomato/v1/greenhouses/YC-TOMATO-01/gateways/+/status'
const telemetryFilter = 'yc/tomato/v1/greenhouses/YC-TOMATO-01/devices/+/telemetry'

const validEnvironment = {
  SUPABASE_URL: 'http://127.0.0.1:54321',
  SUPABASE_SERVICE_ROLE_KEY: 'server-only-key',
  MQTT_URL: 'mqtt://127.0.0.1:1883',
  MQTT_USERNAME: 'bridge',
  MQTT_PASSWORD: 'local-password',
}

class FakeMqttClient extends EventEmitter {
  options!: IClientOptions
  subscriptions: Array<{ filters: string | string[]; options: unknown }> = []
  unsubscriptions: Array<string | string[]> = []
  reconnectCount = 0
  endCount = 0

  subscribe(
    filters: string | string[],
    options: unknown,
    callback?: (error?: Error | null) => void,
  ) {
    this.subscriptions.push({ filters, options })
    callback?.(null)
    return this
  }

  unsubscribe(filters: string | string[], callback?: (error?: Error | null) => void) {
    this.unsubscriptions.push(filters)
    callback?.(null)
    return this
  }

  reconnect() {
    this.reconnectCount += 1
    this.emit('reconnect-requested')
    return this
  }

  end(_force?: boolean, _options?: unknown, callback?: () => void) {
    this.endCount += 1
    callback?.()
    return this
  }
}

function fakeRepository(overrides: Partial<TelemetryRepository> = {}): TelemetryRepository {
  return {
    async ingestTelemetry() {},
    async ingestGatewayStatus() {},
    ...overrides,
  }
}

async function startTestRuntime(repository = fakeRepository(), delays: number[] = []) {
  const client = new FakeMqttClient()
  const runtime = await startBridgeRuntime(loadBridgeEnvironment(validEnvironment), {
    repository,
    healthPort: 0,
    createMqttClient(url, options) {
      assert.equal(url, validEnvironment.MQTT_URL)
      client.options = options
      return client as unknown as MqttClient
    },
    sleep: async (duration) => {
      delays.push(duration)
    },
    logger: () => {},
  })
  return { runtime, client, delays }
}

function telemetryPayload() {
  return Buffer.from(
    JSON.stringify({
      schema_version: 1,
      message_id: 'message-1',
      recorded_at: '2026-11-13T08:30:00Z',
      measurements: [{ metric: 'air_temperature', value: 24.6, unit: '°C', quality: 'good' }],
    }),
  )
}

function invokeAck(client: FakeMqttClient, topic: string, payload: Buffer) {
  return new Promise<{ error: Error | number; code?: number }>((resolve) => {
    const customAck = client.options.customHandleAcks
    assert.ok(customAck)
    customAck(topic, payload, { qos: 1 }, (error, code) => resolve({ error, code }))
  })
}

test('accepts only loopback service endpoints and requires server credentials', () => {
  const configuration = loadBridgeEnvironment(validEnvironment)
  assert.equal(configuration.brokerUrl, validEnvironment.MQTT_URL)
  assert.equal(configuration.supabaseUrl, validEnvironment.SUPABASE_URL)

  assert.throws(
    () =>
      loadBridgeEnvironment({ ...validEnvironment, SUPABASE_URL: 'https://example.supabase.co' }),
    /local Supabase URL/,
  )
  assert.throws(
    () => loadBridgeEnvironment({ ...validEnvironment, MQTT_URL: 'mqtt://broker.example:1883' }),
    /loopback MQTT URL/,
  )
  assert.throws(
    () => loadBridgeEnvironment({ ...validEnvironment, MQTT_USERNAME: 'gateway' }),
    /bridge broker account/,
  )
  assert.throws(
    () =>
      loadBridgeEnvironment({ ...validEnvironment, MQTT_URL: 'mqtt://127.0.0.1:1883?token=local' }),
    /loopback MQTT URL/,
  )
  assert.throws(
    () => loadBridgeEnvironment({ ...validEnvironment, SUPABASE_SERVICE_ROLE_KEY: '' }),
    /required bridge environment/,
  )
})

test('connects with MQTT 5 persistent session and subscribes to only the approved QoS 1 filters', async (t) => {
  const { runtime, client } = await startTestRuntime()
  t.after(() => runtime.close())
  client.emit('connect')

  assert.equal(client.options.protocolVersion, 5)
  assert.equal(client.options.clientId, 'tomato-mqtt-bridge-v1')
  assert.equal(client.options.clean, false)
  assert.equal(client.options.properties?.sessionExpiryInterval, 86_400)
  assert.equal(client.options.username, 'bridge')
  assert.equal(client.options.password, 'local-password')
  assert.deepEqual(client.subscriptions, [
    {
      filters: [telemetryFilter, gatewayFilter],
      options: { qos: 1 },
    },
  ])
  assert.equal(runtime.healthState.snapshot().brokerConnected, true)
})

test('sends success PUBACK only after the Supabase RPC resolves', async (t) => {
  let releaseWrite!: () => void
  let enteredWrite!: () => void
  const writeStarted = new Promise<void>((resolve) => {
    enteredWrite = resolve
  })
  const write = new Promise<void>((resolve) => {
    releaseWrite = resolve
  })
  const repository = fakeRepository({
    async ingestTelemetry() {
      enteredWrite()
      await write
    },
  })
  const { runtime, client } = await startTestRuntime(repository)
  t.after(() => runtime.close())
  client.emit('connect')

  let acknowledged = false
  const ackPromise = invokeAck(client, telemetryTopic, telemetryPayload()).then((result) => {
    acknowledged = true
    return result
  })
  await writeStarted
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(acknowledged, false)

  releaseWrite()
  const ack = await ackPromise
  assert.equal(ack.error, 0)
  assert.equal(ack.code, undefined)
  assert.equal(runtime.healthState.snapshot().acceptedCount, 1)
})

test('rejects permanently malformed payloads with MQTT 5 payload-format reason code', async (t) => {
  const { runtime, client } = await startTestRuntime()
  t.after(() => runtime.close())
  client.emit('connect')

  const ack = await invokeAck(client, telemetryTopic, Buffer.from('{'))
  assert.equal(ack.error, 0x99)
  assert.equal(ack.code, undefined)
  assert.equal(runtime.healthState.snapshot().rejectedCount, 1)
  assert.equal(runtime.healthState.snapshot().lastMessageAt, null)
})

test('retries transient writes with bounded delays then ACKs the accepted message', async (t) => {
  let attempts = 0
  const delays: number[] = []
  const repository = fakeRepository({
    async ingestTelemetry() {
      attempts += 1
      if (attempts < 3) throw new Error('database unavailable')
    },
  })
  const { runtime, client } = await startTestRuntime(repository, delays)
  t.after(() => runtime.close())
  client.emit('connect')

  const ack = await invokeAck(client, telemetryTopic, telemetryPayload())
  assert.equal(ack.error, 0)
  assert.equal(ack.code, undefined)
  assert.equal(attempts, 3)
  assert.deepEqual(delays, [250, 500])
  assert.equal(runtime.healthState.snapshot().ingestDegraded, false)
  assert.equal(runtime.healthState.snapshot().acceptedCount, 1)
})

test('reconnects with the same persistent client after all five bounded retries and withholds ACK', async (t) => {
  const delays: number[] = []
  let attempts = 0
  const repository = fakeRepository({
    async ingestTelemetry() {
      attempts += 1
      throw new Error('database unavailable')
    },
  })
  const { runtime, client } = await startTestRuntime(repository, delays)
  t.after(() => runtime.close())
  client.emit('connect')
  let acknowledgementCount = 0
  const customAck = client.options.customHandleAcks!
  customAck(telemetryTopic, telemetryPayload(), { qos: 1 }, () => {
    acknowledgementCount += 1
  })
  await new Promise<void>((resolve) => client.once('reconnect-requested', resolve))

  assert.equal(attempts, 6)
  assert.deepEqual(delays, [250, 500, 1_000, 2_000, 4_000])
  assert.equal(client.reconnectCount, 1)
  assert.equal(acknowledgementCount, 0)
  assert.equal(runtime.healthState.snapshot().ingestDegraded, true)
})

test('marks broker disconnect and unsubscribes/end/closes cleanly', async () => {
  const { runtime, client } = await startTestRuntime()
  client.emit('connect')
  client.emit('close')
  assert.equal(runtime.healthState.snapshot().brokerConnected, false)

  await runtime.close()
  assert.deepEqual(client.unsubscriptions, [[telemetryFilter, gatewayFilter]])
  assert.equal(client.endCount, 1)
})
