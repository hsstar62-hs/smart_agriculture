import { createClient } from '@supabase/supabase-js'
import { connect, type IClientOptions, type MqttClient } from 'mqtt'
import { createHealthState, startHealthServer, type HealthState } from './health.js'
import { handleMqttMessage, type TelemetryRepository } from './ingest/handler.js'
import { createTelemetryRepository } from './ingest/supabaseIngest.js'

const SUBSCRIPTIONS = [
  'yc/tomato/v1/greenhouses/YC-TOMATO-01/devices/+/telemetry',
  'yc/tomato/v1/greenhouses/YC-TOMATO-01/gateways/+/status',
] as const

const RETRY_DELAYS = [250, 500, 1_000, 2_000, 4_000] as const
const PAYLOAD_FORMAT_INVALID = 0x99
const NOT_AUTHORIZED = 0x87

export interface BridgeEnvironment {
  brokerUrl: string
  mqttUsername: string
  mqttPassword: string
  supabaseUrl: string
  supabaseServiceRoleKey: string
}

function isLoopback(hostname: string): boolean {
  return (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '[::1]' ||
    hostname === '::1'
  )
}

function parseLocalUrl(value: string, allowedProtocols: string[], errorMessage: string): URL {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new Error(errorMessage)
  }
  if (
    !allowedProtocols.includes(url.protocol) ||
    !isLoopback(url.hostname) ||
    url.username !== '' ||
    url.password !== '' ||
    (url.pathname !== '' && url.pathname !== '/') ||
    url.search !== '' ||
    url.hash !== ''
  ) {
    throw new Error(errorMessage)
  }
  return url
}

export function loadBridgeEnvironment(
  environment: Record<string, string | undefined>,
): BridgeEnvironment {
  const supabaseUrl = environment.SUPABASE_URL?.trim() ?? ''
  const supabaseServiceRoleKey = environment.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? ''
  const mqttUsername = environment.MQTT_USERNAME?.trim() ?? ''
  const mqttPassword = environment.MQTT_PASSWORD ?? ''
  const brokerUrl = environment.MQTT_URL?.trim() || 'mqtt://127.0.0.1:1883'

  if (!supabaseUrl || !supabaseServiceRoleKey || !mqttUsername || !mqttPassword) {
    throw new Error('required bridge environment is incomplete')
  }
  if (mqttUsername !== 'bridge') {
    throw new Error('MQTT bridge must use the bridge broker account')
  }
  if (mqttUsername !== 'bridge') {
    throw new Error('MQTT bridge must use the bridge broker account')
  }
  parseLocalUrl(supabaseUrl, ['http:'], 'local Supabase URL must use loopback HTTP')
  parseLocalUrl(brokerUrl, ['mqtt:'], 'loopback MQTT URL must use the mqtt protocol')

  return {
    brokerUrl,
    mqttUsername,
    mqttPassword,
    supabaseUrl,
    supabaseServiceRoleKey,
  }
}

export interface BridgeRuntimeOptions {
  repository: TelemetryRepository
  createMqttClient?: (url: string, options: IClientOptions) => MqttClient
  healthState?: HealthState
  healthHost?: string
  healthPort?: number
  sleep?: (duration: number) => Promise<void>
  logger?: (event: string, details?: Record<string, string | number | null>) => void
}

export interface BridgeRuntime {
  client: MqttClient
  healthState: HealthState
  close(): Promise<void>
}

type AckCallback = Parameters<NonNullable<IClientOptions['customHandleAcks']>>[3]

function createAckHandler(
  repository: TelemetryRepository,
  state: HealthState,
  client: () => MqttClient,
  sleep: (duration: number) => Promise<void>,
  logger: (event: string, details?: Record<string, string | number | null>) => void,
): NonNullable<IClientOptions['customHandleAcks']> {
  let queue = Promise.resolve()

  const processMessage = async (topic: string, payload: Buffer, callback: AckCallback) => {
    let result = await handleMqttMessage(topic, payload, repository)

    if (result.retryable) {
      state.setIngestDegraded(true)
      for (const delay of RETRY_DELAYS) {
        await sleep(delay)
        result = await handleMqttMessage(topic, payload, repository)
        if (result.accepted || !result.retryable) break
      }

      if (result.retryable) {
        logger('ingest_retry_exhausted', {
          deviceCode: result.deviceCode,
          timestamp: new Date().toISOString(),
        })
        client().reconnect()
        return
      }
      state.setIngestDegraded(false)
    }

    if (result.accepted && result.deviceCode) {
      state.recordAccepted(result.deviceCode)
      logger('message_accepted', {
        deviceCode: result.deviceCode,
        timestamp: state.snapshot().lastMessageAt,
      })
      callback(0)
      return
    }

    state.recordRejected()
    logger('message_rejected', {
      deviceCode: result.deviceCode,
      reason: result.reason ?? 'invalid message',
      timestamp: new Date().toISOString(),
    })
    callback(result.reason === 'unknown topic' ? NOT_AUTHORIZED : PAYLOAD_FORMAT_INVALID)
  }

  return (topic, payload, _packet, callback) => {
    queue = queue
      .then(() => processMessage(topic, payload, callback))
      .catch(() => {
        logger('message_processing_failed', { timestamp: new Date().toISOString() })
        client().reconnect()
      })
  }
}

export async function startBridgeRuntime(
  environment: BridgeEnvironment,
  options: BridgeRuntimeOptions,
): Promise<BridgeRuntime> {
  const healthState = options.healthState ?? createHealthState()
  const logger =
    options.logger ??
    ((event, details) => {
      console.info(JSON.stringify({ event, ...details }))
    })
  const sleep =
    options.sleep ?? ((duration) => new Promise<void>((resolve) => setTimeout(resolve, duration)))
  const healthServer = await startHealthServer(healthState, {
    host: options.healthHost ?? '127.0.0.1',
    port: options.healthPort ?? 1880,
  })

  let client: MqttClient
  const clientOptions: IClientOptions = {
    protocolVersion: 5,
    clientId: 'tomato-mqtt-bridge-v1',
    clean: false,
    keepalive: 30,
    reconnectPeriod: 1_000,
    connectTimeout: 10_000,
    resubscribe: false,
    queueQoSZero: false,
    username: environment.mqttUsername,
    password: environment.mqttPassword,
    properties: { sessionExpiryInterval: 86_400 },
    customHandleAcks: createAckHandler(
      options.repository,
      healthState,
      () => client,
      sleep,
      logger,
    ),
  }

  try {
    client = (options.createMqttClient ?? connect)(environment.brokerUrl, clientOptions)
  } catch {
    await new Promise<void>((resolve) => healthServer.close(() => resolve()))
    throw new Error('MQTT bridge could not start')
  }

  client.on('connect', () => {
    client.subscribe([...SUBSCRIPTIONS], { qos: 1 }, (error) => {
      if (error) {
        healthState.setBrokerConnected(false)
        logger('broker_subscription_failed', { timestamp: new Date().toISOString() })
        return
      }
      healthState.setBrokerConnected(true)
      logger('broker_subscribed', { timestamp: new Date().toISOString() })
    })
  })

  client.on('offline', () => healthState.setBrokerConnected(false))
  client.on('close', () => healthState.setBrokerConnected(false))
  client.on('end', () => healthState.setBrokerConnected(false))
  client.on('error', () => {
    healthState.setBrokerConnected(false)
    logger('broker_error', { timestamp: new Date().toISOString() })
  })
  client.on('reconnect', () => logger('broker_reconnect', { timestamp: new Date().toISOString() }))

  let closed = false
  return {
    client,
    healthState,
    async close() {
      if (closed) return
      closed = true
      healthState.setBrokerConnected(false)
      await new Promise<void>((resolve) => {
        client.unsubscribe([...SUBSCRIPTIONS], () => resolve())
      })
      await new Promise<void>((resolve) => {
        client.end(false, {}, () => resolve())
      })
      await new Promise<void>((resolve, reject) => {
        healthServer.close((error) => (error ? reject(error) : resolve()))
      })
      logger('bridge_stopped', { timestamp: new Date().toISOString() })
    },
  }
}

async function main() {
  const environment = loadBridgeEnvironment(process.env)
  const supabase = createClient(environment.supabaseUrl, environment.supabaseServiceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const runtime = await startBridgeRuntime(environment, {
    repository: createTelemetryRepository(supabase as never),
  })

  const shutdown = () => {
    void runtime
      .close()
      .then(() => process.exit(0))
      .catch(() => process.exit(1))
  }
  process.once('SIGINT', shutdown)
  process.once('SIGTERM', shutdown)
}

if (process.argv[1]?.endsWith('/dist/src/main.js')) {
  void main().catch(() => {
    console.error('MQTT bridge startup failed; verify local configuration.')
    process.exitCode = 1
  })
}
