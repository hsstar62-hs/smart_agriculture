import { randomUUID } from 'node:crypto'
import { connect, type MqttClient } from 'mqtt'

const TELEMETRY_TOPIC = 'yc/tomato/v1/greenhouses/YC-TOMATO-01/devices/STM32-T01/telemetry'
const GATEWAY_STATUS_TOPIC = 'yc/tomato/v1/greenhouses/YC-TOMATO-01/gateways/GW-01/status'

export interface LocalPublishConfig {
  brokerUrl: string
  mqttUsername: string
  mqttPassword: string
}

export interface SampleMessages {
  telemetry: { topic: string; payload: Record<string, unknown> }
  gatewayStatus: { topic: string; payload: Record<string, unknown> }
}

interface SamplePublisherClient {
  connect(): Promise<void>
  publish(topic: string, payload: Buffer, options: { qos: 1; retain: false }): Promise<void>
  end(): Promise<void>
}

function loopbackUrl(value: string, protocol: string, label: string): URL {
  let parsed: URL
  try {
    parsed = new URL(value)
  } catch {
    throw new Error(`${label} must be a loopback URL`)
  }
  if (
    parsed.protocol !== protocol ||
    !['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname) ||
    parsed.username !== '' ||
    parsed.password !== ''
  ) {
    throw new Error(`${label} must be a loopback URL`)
  }
  return parsed
}

export function createLocalPublishConfig(
  environment: Record<string, string | undefined>,
): LocalPublishConfig {
  if (environment.MQTT_ALLOW_TEST_WRITE !== 'true') {
    throw new Error('set MQTT_ALLOW_TEST_WRITE=true to allow local sample publishing')
  }

  const supabaseUrl = environment.SUPABASE_URL?.trim() ?? ''
  const brokerUrl = environment.MQTT_URL?.trim() || 'mqtt://127.0.0.1:1883'
  const mqttUsername = environment.MQTT_GATEWAY_USERNAME?.trim() ?? ''
  const mqttPassword = environment.MQTT_GATEWAY_PASSWORD ?? ''

  loopbackUrl(supabaseUrl, 'http:', 'loopback Supabase URL')
  loopbackUrl(brokerUrl, 'mqtt:', 'loopback MQTT URL')
  if (!mqttUsername || !mqttPassword) {
    throw new Error('local MQTT publisher credentials are incomplete')
  }
  if (mqttUsername !== 'gateway') {
    throw new Error('sample publisher must use the gateway MQTT account')
  }

  return { brokerUrl, mqttUsername, mqttPassword }
}

export function createSampleMessages(
  now = new Date(),
  messageId: string = randomUUID(),
): SampleMessages {
  const recordedAt = now.toISOString()
  return {
    telemetry: {
      topic: TELEMETRY_TOPIC,
      payload: {
        schema_version: 1,
        message_id: `GW-01-${recordedAt}-${messageId}`,
        recorded_at: recordedAt,
        measurements: [
          { metric: 'air_temperature', value: 24.6, unit: '°C', quality: 'good' },
          { metric: 'air_humidity', value: 67.2, unit: '%', quality: 'good' },
        ],
      },
    },
    gatewayStatus: {
      topic: GATEWAY_STATUS_TOPIC,
      payload: {
        schema_version: 1,
        gateway_code: 'GW-01',
        reported_at: recordedAt,
        status: 'online',
      },
    },
  }
}

function mqttClient(config: LocalPublishConfig): SamplePublisherClient {
  const client = connect(config.brokerUrl, {
    protocolVersion: 5,
    clean: true,
    reconnectPeriod: 0,
    connectTimeout: 5_000,
    username: config.mqttUsername,
    password: config.mqttPassword,
  })
  let connected = false

  return {
    connect: () =>
      new Promise<void>((resolve, reject) => {
        if (connected) {
          resolve()
          return
        }
        client.once('connect', () => {
          connected = true
          resolve()
        })
        client.once('error', reject)
      }),
    publish: (topic, payload, options) =>
      new Promise<void>((resolve, reject) => {
        client.publish(topic, payload, options, (error) => (error ? reject(error) : resolve()))
      }),
    end: () => endClient(client),
  }
}

function endClient(client: MqttClient): Promise<void> {
  return new Promise((resolve) => client.end(false, {}, () => resolve()))
}

export async function publishSampleMessages(
  config: LocalPublishConfig,
  options: {
    createClient?: (config: LocalPublishConfig) => SamplePublisherClient
    messages?: SampleMessages
    logger?: (message: string) => void
  } = {},
): Promise<SampleMessages> {
  const createClient = options.createClient ?? mqttClient
  const messages = options.messages ?? createSampleMessages()
  const logger = options.logger ?? (() => {})
  const client = createClient(config)

  try {
    await client.connect()
    for (const message of [messages.telemetry, messages.gatewayStatus]) {
      await client.publish(message.topic, Buffer.from(JSON.stringify(message.payload)), {
        qos: 1,
        retain: false,
      })
    }
    logger('Published local MQTT sample telemetry and gateway status.')
    return messages
  } finally {
    await client.end()
  }
}

async function main() {
  const config = createLocalPublishConfig(process.env)
  await publishSampleMessages(config, {
    logger: (message) => console.info(message),
  })
}

if (
  process.argv[1]?.endsWith('/publish-sample.ts') ||
  process.argv[1]?.endsWith('/publish-sample.js')
) {
  void main().catch(() => {
    console.error('Local MQTT sample publish failed; verify local bridge settings.')
    process.exitCode = 1
  })
}
