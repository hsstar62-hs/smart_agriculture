import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { test } from 'node:test'
import type { IClientOptions, MqttClient } from 'mqtt'
import type { WokwiTelemetry } from './contracts.js'
import { WOKWI_MAX_PAYLOAD_BYTES, WOKWI_TOPIC } from './contracts.js'
import type { WokwiTelemetryRepository } from './supabaseIngest.js'
import {
  loadWokwiIngestEnvironment,
  startWokwiIngestRuntime,
} from './main.js'

const baseEnvironment = {
  WOKWI_INGEST_PROFILE: 'cloud',
  SUPABASE_URL: 'https://ebsxgelffzaykdizmnnt.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'do-not-log-this-service-role-key',
}

const recordedAt = new Date(Math.floor(Date.now() / 1_000) * 1_000)
const validPayload = Buffer.from(JSON.stringify({
  schema_version: 1,
  message_id: `SIM-ESP32-01-${Math.floor(recordedAt.getTime() / 1_000)}-2`,
  recorded_at: recordedAt.toISOString().replace('.000Z', 'Z'),
  measurements: [
    { metric: 'air_temperature', value: 24.6, unit: '°C', quality: 'good' },
    { metric: 'air_humidity', value: 67.2, unit: '%', quality: 'good' },
    { metric: 'soil_moisture', value: 4.88, unit: '%', quality: 'good' },
    { metric: 'light_intensity', value: 1684.98, unit: 'lx', quality: 'good' },
  ],
}))

class FakeMqttClient extends EventEmitter {
  subscriptions: Array<{ topic: string; options: unknown }> = []
  unsubscriptions: string[] = []
  ended = false
  reconnectCount = 0

  subscribe(topic: string, options: unknown, callback?: (error?: Error | null) => void): this {
    this.subscriptions.push({ topic, options })
    callback?.(null)
    return this
  }

  unsubscribe(topic: string, callback?: (error?: Error | null) => void): this {
    this.unsubscriptions.push(topic)
    callback?.(null)
    return this
  }

  end(_force?: boolean, _options?: unknown, callback?: () => void): this {
    this.ended = true
    callback?.()
    return this
  }

  reconnect(): this {
    this.reconnectCount += 1
    return this
  }
}

function createFakeRuntime(repository: WokwiTelemetryRepository, options: {
  sleep?: (duration: number) => Promise<void>
  logger?: (event: string, details?: Record<string, string | number | null>) => void
} = {}) {
  const client = new FakeMqttClient()
  let url = ''
  let clientOptions: IClientOptions | undefined
  const runtime = startWokwiIngestRuntime(loadWokwiIngestEnvironment(baseEnvironment), {
    repository,
    createMqttClient: (nextUrl, nextOptions) => {
      url = nextUrl
      clientOptions = nextOptions
      return client as unknown as MqttClient
    },
    sleep: options.sleep ?? (async () => undefined),
    logger: options.logger ?? (() => undefined),
  })
  return { client, runtime, getUrl: () => url, getClientOptions: () => clientOptions }
}

async function flushMessageQueue(): Promise<void> {
  await new Promise<void>((resolve) => setImmediate(resolve))
}

test('requires a complete profile and service-role configuration', () => {
  assert.throws(() => loadWokwiIngestEnvironment({}), /required Wokwi ingestion environment/)
  assert.throws(
    () => loadWokwiIngestEnvironment({ ...baseEnvironment, SUPABASE_SERVICE_ROLE_KEY: ' ' }),
    /required Wokwi ingestion environment/,
  )
})

test('requires HTTPS for cloud and loopback HTTP for local Supabase profiles', () => {
  assert.throws(
    () => loadWokwiIngestEnvironment({ ...baseEnvironment, SUPABASE_URL: 'http://project.supabase.co' }),
    /cloud Supabase URL must use HTTPS/,
  )
  assert.throws(
    () => loadWokwiIngestEnvironment({
      ...baseEnvironment,
      WOKWI_INGEST_PROFILE: 'local',
      SUPABASE_URL: 'http://192.168.1.10:54321',
    }),
    /local Supabase URL must use loopback HTTP/,
  )
  assert.equal(loadWokwiIngestEnvironment({
    ...baseEnvironment,
    WOKWI_INGEST_PROFILE: 'local',
    SUPABASE_URL: 'http://127.0.0.1:54321',
  }).profile, 'local')
})

test('subscribes only to the fixed Wokwi topic at QoS 0', async () => {
  const { client, runtime, getUrl, getClientOptions } = createFakeRuntime({ ingest: async () => 4 })
  const running = await runtime

  assert.equal(getUrl(), 'mqtt://broker.hivemq.com:1883')
  assert.equal(getClientOptions()?.username, undefined)
  client.emit('connect')
  assert.deepEqual(client.subscriptions, [{ topic: WOKWI_TOPIC, options: { qos: 0 } }])
  await running.close()
})

test('counts rejected messages and logs no payload or service-role key', async () => {
  const logLines: string[] = []
  const { client, runtime } = createFakeRuntime({ ingest: async () => 4 }, {
    logger: (event, details) => logLines.push(JSON.stringify({ event, ...details })),
  })
  const running = await runtime
  client.emit('connect')
  client.emit('message', WOKWI_TOPIC, Buffer.from('secret simulated payload'))
  await flushMessageQueue()

  assert.deepEqual(running.stats(), { accepted: 0, rejected: 1 })
  assert.ok(logLines.some((line) => line.includes('message_rejected')))
  assert.ok(logLines.every((line) => !line.includes('secret simulated payload')))
  assert.ok(logLines.every((line) => !line.includes('do-not-log-this-service-role-key')))
  await running.close()
})

test('retries transient Supabase failures with bounded backoff and accepts the batch', async () => {
  let attempts = 0
  const delays: number[] = []
  const repository: WokwiTelemetryRepository = {
    async ingest(_message: WokwiTelemetry) {
      attempts += 1
      if (attempts < 3) throw new Error('temporary unavailable')
      return 4
    },
  }
  const { client, runtime } = createFakeRuntime(repository, {
    sleep: async (duration) => { delays.push(duration) },
  })
  const running = await runtime
  client.emit('connect')
  client.emit('message', WOKWI_TOPIC, validPayload)
  await flushMessageQueue()

  assert.equal(attempts, 3)
  assert.deepEqual(delays, [250, 500])
  assert.deepEqual(running.stats(), { accepted: 1, rejected: 0 })
  await running.close()
})

test('reconnects after bounded ingestion retries are exhausted', async () => {
  const repository: WokwiTelemetryRepository = {
    async ingest() { throw new Error('offline') },
  }
  const { client, runtime } = createFakeRuntime(repository)
  const running = await runtime
  client.emit('connect')
  client.emit('message', WOKWI_TOPIC, validPayload)
  await flushMessageQueue()

  assert.deepEqual(running.stats(), { accepted: 0, rejected: 1 })
  assert.equal(client.reconnectCount, 1)
  await running.close()
})

test('bounds pending MQTT messages and counts overflow drops', async () => {
  let releaseFirst: (() => void) | undefined
  let markFirstStarted: (() => void) | undefined
  const firstStarted = new Promise<void>((resolve) => { markFirstStarted = resolve })
  let calls = 0
  const repository: WokwiTelemetryRepository = {
    async ingest() {
      calls += 1
      if (calls === 1) {
        markFirstStarted?.()
        await new Promise<void>((resolve) => { releaseFirst = resolve })
      }
      return 4
    },
  }
  const { client, runtime } = createFakeRuntime(repository)
  const running = await runtime
  client.emit('connect')
  for (let index = 0; index < 12; index += 1) client.emit('message', WOKWI_TOPIC, validPayload)
  await firstStarted

  assert.deepEqual(running.stats(), { accepted: 0, rejected: 2 })
  releaseFirst?.()
  for (let index = 0; index < 12; index += 1) await flushMessageQueue()
  assert.deepEqual(running.stats(), { accepted: 10, rejected: 2 })
  await running.close()
})

test('rejects oversized MQTT payloads before they consume pending queue capacity', async () => {
  let releaseFirst: (() => void) | undefined
  let markFirstStarted: (() => void) | undefined
  const firstStarted = new Promise<void>((resolve) => { markFirstStarted = resolve })
  let calls = 0
  const repository: WokwiTelemetryRepository = {
    async ingest() {
      calls += 1
      if (calls === 1) {
        markFirstStarted?.()
        await new Promise<void>((resolve) => { releaseFirst = resolve })
      }
      return 4
    },
  }
  const { client, runtime } = createFakeRuntime(repository)
  const running = await runtime
  client.emit('connect')
  client.emit('message', WOKWI_TOPIC, validPayload)
  await firstStarted

  const oversizedPayload = Buffer.alloc(WOKWI_MAX_PAYLOAD_BYTES + 1)
  for (let index = 0; index < 11; index += 1) {
    client.emit('message', WOKWI_TOPIC, oversizedPayload)
  }
  assert.deepEqual(running.stats(), { accepted: 0, rejected: 11 })

  client.emit('message', WOKWI_TOPIC, validPayload)
  releaseFirst?.()
  for (let index = 0; index < 12; index += 1) await flushMessageQueue()

  assert.deepEqual(running.stats(), { accepted: 2, rejected: 11 })
  assert.equal(calls, 2)
  await running.close()
})

test('unsubscribes and closes MQTT cleanly', async () => {
  const { client, runtime } = createFakeRuntime({ ingest: async () => 4 })
  const running = await runtime
  await running.close()

  assert.deepEqual(client.unsubscriptions, [WOKWI_TOPIC])
  assert.equal(client.ended, true)
})
