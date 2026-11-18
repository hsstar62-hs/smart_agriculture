import assert from 'node:assert/strict'
import test from 'node:test'
import { GatewayStatusMessageV1, TelemetryMessageV1 } from '../src/contracts/schemas.js'
import {
  createLocalPublishConfig,
  createSampleMessages,
  publishSampleMessages,
} from './publish-sample.js'

const validEnvironment = {
  MQTT_ALLOW_TEST_WRITE: 'true',
  SUPABASE_URL: 'http://127.0.0.1:54321',
  MQTT_URL: 'mqtt://127.0.0.1:1883',
  MQTT_GATEWAY_USERNAME: 'gateway',
  MQTT_GATEWAY_PASSWORD: 'local-publisher-password',
}

test('refuses remote targets and requires explicit test-write confirmation', () => {
  assert.throws(
    () => createLocalPublishConfig({ ...validEnvironment, MQTT_ALLOW_TEST_WRITE: undefined }),
    /MQTT_ALLOW_TEST_WRITE=true/,
  )
  assert.throws(
    () =>
      createLocalPublishConfig({
        ...validEnvironment,
        SUPABASE_URL: 'https://example.supabase.co',
      }),
    /loopback Supabase URL/,
  )
  assert.throws(
    () => createLocalPublishConfig({ ...validEnvironment, MQTT_URL: 'mqtt://broker.example:1883' }),
    /loopback MQTT URL/,
  )
  assert.throws(
    () => createLocalPublishConfig({ ...validEnvironment, MQTT_GATEWAY_USERNAME: 'bridge' }),
    /gateway MQTT account/,
  )
})

test('creates unique schema-valid sample telemetry and gateway status messages', () => {
  const first = createSampleMessages(new Date('2026-11-13T08:30:00.000Z'), 'sample-id-1')
  const second = createSampleMessages(new Date('2026-11-13T08:31:00.000Z'), 'sample-id-2')

  assert.equal(
    first.telemetry.topic,
    'yc/tomato/v1/greenhouses/YC-TOMATO-01/devices/STM32-T01/telemetry',
  )
  assert.equal(
    first.gatewayStatus.topic,
    'yc/tomato/v1/greenhouses/YC-TOMATO-01/gateways/GW-01/status',
  )
  assert.equal(TelemetryMessageV1.safeParse(first.telemetry.payload).success, true)
  assert.equal(GatewayStatusMessageV1.safeParse(first.gatewayStatus.payload).success, true)
  assert.notEqual(first.telemetry.payload.message_id, second.telemetry.payload.message_id)
  assert.notEqual(first.telemetry.payload.recorded_at, second.telemetry.payload.recorded_at)
})

test('publishes only approved sample topics with QoS 1 and always closes the client', async () => {
  const config = createLocalPublishConfig(validEnvironment)
  const calls: Array<{ topic: string; payload: Buffer; qos: number; retain: boolean }> = []
  let endCount = 0
  const messages = createSampleMessages(new Date('2026-11-13T08:30:00.000Z'), 'sample-id-3')
  await publishSampleMessages(config, {
    createClient() {
      return {
        async connect() {},
        async publish(topic, payload, options) {
          calls.push({ topic, payload, qos: options.qos, retain: options.retain })
        },
        async end() {
          endCount += 1
        },
      }
    },
    messages,
    logger: (line) => assert.doesNotMatch(line, /local-publisher-password|service_role/i),
  })

  assert.deepEqual(
    calls.map(({ topic }) => topic),
    [messages.telemetry.topic, messages.gatewayStatus.topic],
  )
  assert.ok(calls.every(({ qos, retain }) => qos === 1 && retain === false))
  assert.equal(endCount, 1)
})

test('closes the publisher client when a publish fails', async () => {
  const config = createLocalPublishConfig(validEnvironment)
  let endCount = 0

  await assert.rejects(
    publishSampleMessages(config, {
      createClient() {
        return {
          async connect() {},
          async publish() {
            throw new Error('private publish details')
          },
          async end() {
            endCount += 1
          },
        }
      },
      logger: () => {},
    }),
  )
  assert.equal(endCount, 1)
})
