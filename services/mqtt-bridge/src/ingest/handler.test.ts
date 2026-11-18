import assert from 'node:assert/strict'
import test from 'node:test'
import { handleMqttMessage } from './handler.js'

const telemetryTopic = 'yc/tomato/v1/greenhouses/YC-TOMATO-01/devices/STM32-T01/telemetry'
const gatewayTopic = 'yc/tomato/v1/greenhouses/YC-TOMATO-01/gateways/GW-01/status'

function telemetry(overrides: Record<string, unknown> = {}) {
  return Buffer.from(
    JSON.stringify({
      schema_version: 1,
      message_id: 'message-1',
      recorded_at: '2026-11-13T08:30:00Z',
      measurements: [{ metric: 'air_temperature', value: 24.6, unit: '°C', quality: 'good' }],
      ...overrides,
    }),
  )
}

test('dispatches valid telemetry using greenhouse and device identity from the topic', async () => {
  const calls: unknown[][] = []
  const repository = {
    async ingestTelemetry(...args: unknown[]) {
      calls.push(args)
    },
    async ingestGatewayStatus() {
      assert.fail('gateway RPC must not be called')
    },
  }

  const result = await handleMqttMessage(telemetryTopic, telemetry(), repository)

  assert.deepEqual(result, { accepted: true, deviceCode: 'STM32-T01' })
  assert.deepEqual(calls, [
    [
      'YC-TOMATO-01',
      'STM32-T01',
      '2026-11-13T08:30:00Z',
      [{ metric: 'air_temperature', value: 24.6, unit: '°C', quality: 'good' }],
    ],
  ])
})

test('dispatches gateway state using topic identity and only after matching schema validation', async () => {
  const calls: unknown[][] = []
  const repository = {
    async ingestTelemetry() {
      assert.fail('telemetry RPC must not be called')
    },
    async ingestGatewayStatus(...args: unknown[]) {
      calls.push(args)
    },
  }
  const payload = Buffer.from(
    JSON.stringify({
      schema_version: 1,
      gateway_code: 'GW-01',
      reported_at: '2026-11-13T08:30:00Z',
      status: 'online',
    }),
  )

  const result = await handleMqttMessage(gatewayTopic, payload, repository)

  assert.deepEqual(result, { accepted: true, deviceCode: 'GW-01' })
  assert.deepEqual(calls, [['YC-TOMATO-01', 'GW-01', '2026-11-13T08:30:00Z', 'online']])
})

test('rejects malformed input atomically without dispatching repository calls', async () => {
  let calls = 0
  const repository = {
    async ingestTelemetry() {
      calls += 1
    },
    async ingestGatewayStatus() {
      calls += 1
    },
  }
  const invalid = [
    [
      'unknown topic',
      'yc/other/v1/greenhouses/YC-TOMATO-01/devices/STM32-T01/telemetry',
      telemetry(),
    ],
    ['invalid JSON', telemetryTopic, Buffer.from('{')],
    ['oversized payload', telemetryTopic, Buffer.alloc(16_385, 32)],
    ['wrong schema version', telemetryTopic, telemetry({ schema_version: 2 })],
    ['spoofed device identity', telemetryTopic, telemetry({ device_code: 'STM32-T02' })],
    ['invalid metric batch', telemetryTopic, telemetry({ measurements: [] })],
    [
      'gateway identity mismatch',
      gatewayTopic,
      Buffer.from(
        JSON.stringify({
          schema_version: 1,
          gateway_code: 'GW-02',
          reported_at: '2026-11-13T08:30:00Z',
          status: 'online',
        }),
      ),
    ],
  ] as const

  for (const [label, topic, payload] of invalid) {
    const result = await handleMqttMessage(topic, payload, repository)
    assert.equal(result.accepted, false, label)
    assert.ok(result.reason)
  }
  assert.equal(calls, 0)
})

test('returns a bounded retryable outcome when the database is unavailable', async () => {
  const repository = {
    async ingestTelemetry() {
      throw new Error('secret database details')
    },
    async ingestGatewayStatus() {
      throw new Error('secret database details')
    },
  }

  const result = await handleMqttMessage(telemetryTopic, telemetry(), repository)

  assert.deepEqual(result, {
    accepted: false,
    deviceCode: 'STM32-T01',
    reason: 'database write failed',
    retryable: true,
  })
  assert.doesNotMatch(JSON.stringify(result), /secret database details/)
})

test('does not retry database validation and constraint errors', async () => {
  for (const code of ['P0001', '22023', '23505']) {
    const repository = {
      async ingestTelemetry() {
        throw Object.assign(new Error('private database detail'), { code })
      },
      async ingestGatewayStatus() {
        throw Object.assign(new Error('private database detail'), { code })
      },
    }

    const result = await handleMqttMessage(telemetryTopic, telemetry(), repository)

    assert.deepEqual(
      result,
      {
        accepted: false,
        deviceCode: 'STM32-T01',
        reason: 'database rejected message',
        retryable: false,
      },
      `SQLSTATE ${code} is permanent`,
    )
    assert.doesNotMatch(JSON.stringify(result), /private database detail/)
  }
})
