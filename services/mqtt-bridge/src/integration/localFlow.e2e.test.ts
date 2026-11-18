import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { createClient } from '@supabase/supabase-js'
import { connect, type MqttClient } from 'mqtt'
import { createSampleMessages, publishSampleMessages } from '../../scripts/publish-sample.js'
import { createLocalIntegrationConfig } from './localFlow.js'

const enabled = process.env.MQTT_RUN_LOCAL_E2E === 'true'

interface LocalHealth {
  brokerConnected: boolean
  ingestDegraded: boolean
  acceptedCount: number
  rejectedCount: number
  lastMessageDeviceCode: string | null
}

function wait(duration: number) {
  return new Promise((resolve) => setTimeout(resolve, duration))
}

async function health(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(1_000) })
  assert.equal(response.ok, true)
  const value = (await response.json()) as LocalHealth
  assert.equal(typeof value.brokerConnected, 'boolean')
  assert.equal(typeof value.ingestDegraded, 'boolean')
  assert.equal(Number.isSafeInteger(value.acceptedCount), true)
  assert.equal(Number.isSafeInteger(value.rejectedCount), true)
  return value
}

async function waitForHealth(
  url: string,
  predicate: (value: LocalHealth) => boolean,
  timeoutMs = 5_000,
) {
  const deadline = Date.now() + timeoutMs
  let latest: LocalHealth | undefined
  while (Date.now() < deadline) {
    try {
      latest = await health(url)
      if (predicate(latest)) return latest
    } catch {
      // The bridge can be between the database write and its next status poll.
    }
    await wait(100)
  }
  assert.fail(
    `bridge health did not reach the expected state; latest=${JSON.stringify(latest ?? null)}`,
  )
}

function openGatewayClient(
  brokerUrl: string,
  username: string,
  password: string,
): Promise<MqttClient> {
  return new Promise((resolve, reject) => {
    const client = connect(brokerUrl, {
      protocolVersion: 5,
      clean: true,
      reconnectPeriod: 0,
      connectTimeout: 5_000,
      username,
      password,
    })
    const fail = (error: Error) => {
      client.end(true)
      reject(error)
    }
    client.once('error', fail)
    client.once('connect', () => {
      client.off('error', fail)
      client.on('error', () => {})
      resolve(client)
    })
  })
}

function publish(client: MqttClient, topic: string, payload: Buffer): Promise<void> {
  return new Promise((resolve, reject) => {
    client.publish(topic, payload, { qos: 1, retain: false }, (error) => {
      error ? reject(error) : resolve()
    })
  })
}

test(
  'local MQTT messages reach only the guarded local Supabase ingestion RPCs',
  { skip: !enabled },
  async () => {
    const configuration = createLocalIntegrationConfig(process.env)
    const supabase = createClient(
      configuration.bridge.supabaseUrl,
      configuration.bridge.supabaseServiceRoleKey,
      { auth: { autoRefreshToken: false, persistSession: false } },
    ) as any

    const deviceResult = await supabase
      .from('devices')
      .select('id, last_seen_at')
      .eq('code', 'STM32-T01')
      .single()
    assert.equal(deviceResult.error, null)

    const before = await health(configuration.healthUrl)
    assert.equal(before.brokerConnected, true)
    assert.equal(before.ingestDegraded, false)

    const recordedAt = new Date(Date.now() + 2_000).toISOString()
    const messages = createSampleMessages(new Date(recordedAt), randomUUID())
    await publishSampleMessages(configuration.publisher, { messages })
    await publishSampleMessages(configuration.publisher, { messages })

    const accepted = await waitForHealth(
      configuration.healthUrl,
      (state) => state.acceptedCount >= before.acceptedCount + 4,
    )
    assert.equal(accepted.lastMessageDeviceCode, 'GW-01')

    const readings = await supabase
      .from('sensor_readings')
      .select('metric, ingest_source, recorded_at')
      .eq('device_id', deviceResult.data.id)
      .eq('recorded_at', recordedAt)
    assert.equal(readings.error, null)
    assert.deepEqual(readings.data.map((row: { metric: string }) => row.metric).sort(), [
      'air_humidity',
      'air_temperature',
    ])
    assert.ok(readings.data.every((row: { ingest_source: string }) => row.ingest_source === 'mqtt'))

    const nodeAfter = await supabase
      .from('devices')
      .select('last_seen_at, status')
      .eq('id', deviceResult.data.id)
      .single()
    assert.equal(nodeAfter.error, null)
    assert.equal(nodeAfter.data.status, 'online')
    assert.ok(Date.parse(nodeAfter.data.last_seen_at) >= Date.parse(recordedAt))

    const gatewayAfter = await supabase
      .from('devices')
      .select('status, last_seen_at')
      .eq('code', 'GW-01')
      .single()
    assert.equal(gatewayAfter.error, null)
    assert.equal(gatewayAfter.data.status, 'online')
    assert.ok(Date.parse(gatewayAfter.data.last_seen_at) >= Date.parse(recordedAt))

    const client = await openGatewayClient(
      configuration.publisher.brokerUrl,
      configuration.publisher.mqttUsername,
      configuration.publisher.mqttPassword,
    )
    try {
      const invalidPayloads = [
        {
          topic: 'yc/tomato/v1/greenhouses/YC-TOMATO-01/devices/STM32-T404/telemetry',
          payload: Buffer.from(
            JSON.stringify({
              ...messages.telemetry.payload,
              message_id: `unknown-${randomUUID()}`,
              recorded_at: new Date().toISOString(),
            }),
          ),
        },
        {
          topic: messages.telemetry.topic,
          payload: Buffer.from('{invalid json'),
        },
      ]
      for (const packet of invalidPayloads) {
        try {
          await publish(client, packet.topic, packet.payload)
        } catch {
          // MQTT 5 may surface the bridge's negative PUBACK as a publish error.
        }
      }
    } finally {
      await new Promise<void>((resolve) => client.end(false, {}, () => resolve()))
    }

    const rejected = await waitForHealth(
      configuration.healthUrl,
      (state) => state.rejectedCount >= before.rejectedCount + 2,
    )
    assert.ok(rejected.acceptedCount >= before.acceptedCount + 4)
  },
)
