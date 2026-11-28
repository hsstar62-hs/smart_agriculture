import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'
import { connect, type IClientOptions, type MqttClient } from 'mqtt'
import { WOKWI_MAX_PAYLOAD_BYTES, WOKWI_TOPIC } from './contracts.js'
import { parseWokwiTelemetry } from './ingest.js'
import { createWokwiTelemetryRepository, type WokwiTelemetryRepository } from './supabaseIngest.js'

const MQTT_BROKER_URL = 'mqtt://broker.hivemq.com:1883'
const RETRY_DELAYS_MS = [250, 500, 1_000, 2_000, 4_000] as const
const CLOSE_TIMEOUT_MS = 3_000
const MAX_PENDING_MESSAGES = 10

export interface WokwiIngestEnvironment {
  profile: 'cloud' | 'local'
  supabaseUrl: string
  supabaseServiceRoleKey: string
}

function isLoopback(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]' || hostname === '::1'
}

function parseSupabaseUrl(value: string, profile: 'cloud' | 'local'): URL {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new Error(`${profile} Supabase URL is invalid`)
  }

  const commonInvalid = url.username !== '' || url.password !== '' ||
    (url.pathname !== '' && url.pathname !== '/') || url.search !== '' || url.hash !== ''
  const validLocal = profile === 'local' && url.protocol === 'http:' && isLoopback(url.hostname)
  const validCloud = profile === 'cloud' && url.protocol === 'https:' && !isLoopback(url.hostname)
  if (commonInvalid || !(validLocal || validCloud)) {
    throw new Error(profile === 'local'
      ? 'local Supabase URL must use loopback HTTP'
      : 'cloud Supabase URL must use HTTPS')
  }
  return url
}

export function loadWokwiIngestEnvironment(
  environment: Record<string, string | undefined>,
): WokwiIngestEnvironment {
  const profile = environment.WOKWI_INGEST_PROFILE?.trim() ?? ''
  const supabaseUrl = environment.SUPABASE_URL?.trim() ?? ''
  const supabaseServiceRoleKey = environment.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? ''

  if ((profile !== 'cloud' && profile !== 'local') || !supabaseUrl || !supabaseServiceRoleKey) {
    throw new Error('required Wokwi ingestion environment is incomplete')
  }

  parseSupabaseUrl(supabaseUrl, profile)
  return { profile, supabaseUrl, supabaseServiceRoleKey }
}

export interface WokwiIngestRuntimeOptions {
  repository: WokwiTelemetryRepository
  createMqttClient?: (url: string, options: IClientOptions) => MqttClient
  sleep?: (durationMs: number) => Promise<void>
  logger?: (event: string, details?: Record<string, string | number | null>) => void
}

export interface WokwiIngestRuntime {
  client: MqttClient
  stats(): { accepted: number; rejected: number }
  close(): Promise<void>
}

function defaultLogger(event: string, details?: Record<string, string | number | null>): void {
  console.info(JSON.stringify({ event, ...details }))
}

export function startWokwiIngestRuntime(
  environment: WokwiIngestEnvironment,
  options: WokwiIngestRuntimeOptions,
): WokwiIngestRuntime {
  const logger = options.logger ?? defaultLogger
  const sleep = options.sleep ?? ((durationMs) => new Promise<void>((resolve) => setTimeout(resolve, durationMs)))
  const createMqttClient = options.createMqttClient ?? connect
  const clientOptions: IClientOptions = {
    clientId: `tomato-wokwi-ingest-${randomUUID()}`,
    clean: true,
    keepalive: 30,
    reconnectPeriod: 1_000,
    connectTimeout: 10_000,
    resubscribe: false,
    queueQoSZero: false,
  }
  const client = createMqttClient(MQTT_BROKER_URL, clientOptions)
  let accepted = 0
  let rejected = 0
  let closing = false
  let queue = Promise.resolve()
  let pendingMessages = 0
  let closePromise: Promise<void> | undefined

  const processMessage = async (topic: string, payload: Buffer): Promise<void> => {
    const parsed = parseWokwiTelemetry(topic, payload)
    if (!parsed.accepted) {
      rejected += 1
      logger('message_rejected', { reason: parsed.reason, timestamp: new Date().toISOString() })
      return
    }

    for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt += 1) {
      try {
        const rows = await options.repository.ingest(parsed.message)
        accepted += 1
        logger('message_accepted', {
          deviceCode: 'SIM-ESP32-01',
          readings: rows,
          timestamp: new Date().toISOString(),
        })
        return
      } catch {
        const delay = RETRY_DELAYS_MS[attempt]
        if (delay === undefined) {
          rejected += 1
          logger('ingest_retry_exhausted', {
            deviceCode: 'SIM-ESP32-01',
            attempts: RETRY_DELAYS_MS.length + 1,
            timestamp: new Date().toISOString(),
          })
          client.reconnect()
          return
        }
        logger('ingest_retry', {
          attempt: attempt + 1,
          deviceCode: 'SIM-ESP32-01',
          timestamp: new Date().toISOString(),
        })
        await sleep(delay)
      }
    }
  }

  client.on('connect', () => {
    if (closing) return
    client.subscribe(WOKWI_TOPIC, { qos: 0 }, (error) => {
      if (error) {
        logger('broker_subscription_failed', { timestamp: new Date().toISOString() })
        client.reconnect()
        return
      }
      logger('broker_subscribed', { timestamp: new Date().toISOString() })
    })
  })
  client.on('message', (topic, payload) => {
    if (closing) return
    if (payload.byteLength === 0 || payload.byteLength > WOKWI_MAX_PAYLOAD_BYTES) {
      rejected += 1
      logger('message_rejected', {
        reason: 'payload-size-invalid',
        timestamp: new Date().toISOString(),
      })
      return
    }
    if (pendingMessages >= MAX_PENDING_MESSAGES) {
      rejected += 1
      logger('message_dropped_queue_full', {
        limit: MAX_PENDING_MESSAGES,
        timestamp: new Date().toISOString(),
      })
      return
    }
    pendingMessages += 1
    queue = queue
      .then(() => processMessage(topic, payload))
      .catch(() => {
        rejected += 1
        logger('message_processing_failed', { timestamp: new Date().toISOString() })
        client.reconnect()
      })
      .finally(() => {
        pendingMessages -= 1
      })
  })
  client.on('error', () => logger('broker_error', { timestamp: new Date().toISOString() }))
  client.on('reconnect', () => logger('broker_reconnect', { timestamp: new Date().toISOString() }))

  const closeClient = (): Promise<void> => new Promise((resolve) => {
    let settled = false
    const finish = () => {
      if (settled) return
      settled = true
      clearTimeout(timeout)
      resolve()
    }
    const timeout = setTimeout(finish, CLOSE_TIMEOUT_MS)
    timeout.unref()

    client.unsubscribe(WOKWI_TOPIC, () => {
      client.end(false, {}, finish)
    })
  })

  return {
    client,
    stats: () => ({ accepted, rejected }),
    close() {
      if (!closePromise) {
        closing = true
        closePromise = closeClient()
      }
      return closePromise
    },
  }
}

export async function main(): Promise<void> {
  const environment = loadWokwiIngestEnvironment(process.env)
  const supabase = createClient(environment.supabaseUrl, environment.supabaseServiceRoleKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  })
  const runtime = startWokwiIngestRuntime(environment, {
    repository: createWokwiTelemetryRepository(supabase),
  })
  let stopping = false
  const stop = () => {
    if (stopping) return
    stopping = true
    void runtime.close().finally(() => { process.exitCode = 0 })
  }
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch(() => {
    console.error('Wokwi ingest could not start; check local configuration.')
    process.exitCode = 1
  })
}
