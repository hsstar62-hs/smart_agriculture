import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { connect, type IClientOptions, type MqttClient } from 'mqtt'
import {
  WOKWI_DEVICE_CODE,
  WOKWI_METRICS,
  WOKWI_TOPIC,
  type WokwiTelemetry,
} from './contracts.js'

const MQTT_BROKER_URL = 'mqtt://broker.hivemq.com:1883'
const DAY_MS = 24 * 60 * 60 * 1_000
const CHINA_OFFSET_MS = 8 * 60 * 60 * 1_000
const SUNRISE_MS = 6 * 60 * 60 * 1_000
const DAYLIGHT_MS = 12 * 60 * 60 * 1_000
const PUBLISH_INTERVAL_MS = 10_000
const CLOSE_TIMEOUT_MS = 3_000

export interface SimulatorPublisherConfig {
  intervalMs: typeof PUBLISH_INTERVAL_MS
}

export interface SimulatorPublisherOptions {
  createMqttClient?: (url: string, options: IClientOptions) => MqttClient
  now?: () => Date
  setInterval?: (callback: () => void, milliseconds: number) => NodeJS.Timeout
  clearInterval?: (handle: NodeJS.Timeout) => void
  logger?: (event: string) => void
}

export interface SimulatorPublisherRuntime {
  client: MqttClient
  close(): Promise<void>
}

function round(value: number): number {
  return Math.round(value * 100) / 100
}

function localSecondsOfDay(timestampMs: number): number {
  return ((timestampMs + CHINA_OFFSET_MS) % DAY_MS + DAY_MS) % DAY_MS
}

function smoothDrift(timestampMs: number, periodMs: number, amplitude: number): number {
  return Math.sin((2 * Math.PI * timestampMs) / periodMs) * amplitude
}

export function createSimulatedTelemetry(now: Date): WokwiTelemetry {
  const timestampMs = now.getTime()
  if (!Number.isFinite(timestampMs)) throw new RangeError('simulator timestamp must be valid')

  const recordedAtMs = Math.floor(timestampMs / 1_000) * 1_000
  const localPhase = localSecondsOfDay(recordedAtMs) / DAY_MS
  const temperatureCurve = Math.cos(2 * Math.PI * (localPhase - 15 / 24))
  const shortDrift = smoothDrift(timestampMs, 2 * 60 * 60 * 1_000, 0.1)
  const longDrift = smoothDrift(timestampMs, 7 * 60 * 60 * 1_000, 0.05)
  const airTemperature = 21.4 + 3.2 * temperatureCurve + shortDrift + longDrift
  const airHumidity = 70 - 6.2 * temperatureCurve - shortDrift * 2 + longDrift
  const soilMoisture = 38 + 3.4 * Math.cos(2 * Math.PI * (localPhase - 18 / 24)) + longDrift * 0.4

  const daylightPhase = (localSecondsOfDay(recordedAtMs) - SUNRISE_MS) / DAYLIGHT_MS
  const daylight = daylightPhase > 0 && daylightPhase < 1
    ? Math.sin(Math.PI * daylightPhase) ** 2
    : 0
  const lightIntensity = 28_000 * daylight
  const seconds = Math.floor(recordedAtMs / 1_000)
  const sequence = Math.floor(recordedAtMs / PUBLISH_INTERVAL_MS) + 1

  return {
    schema_version: 1,
    message_id: `${WOKWI_DEVICE_CODE}-${seconds}-${sequence}`,
    recorded_at: new Date(recordedAtMs).toISOString().replace('.000Z', 'Z'),
    measurements: [
      { metric: 'air_temperature', value: round(airTemperature), unit: WOKWI_METRICS.air_temperature, quality: 'good' },
      { metric: 'air_humidity', value: round(airHumidity), unit: WOKWI_METRICS.air_humidity, quality: 'good' },
      { metric: 'soil_moisture', value: round(soilMoisture), unit: WOKWI_METRICS.soil_moisture, quality: 'good' },
      { metric: 'light_intensity', value: round(lightIntensity), unit: WOKWI_METRICS.light_intensity, quality: 'good' },
    ],
  }
}

export function loadSimulatorPublisherConfig(
  environment: Record<string, string | undefined>,
): SimulatorPublisherConfig {
  if (environment.WOKWI_SIMULATOR_PUBLISHER_ENABLED?.trim() !== 'true') {
    throw new Error('WOKWI_SIMULATOR_PUBLISHER_ENABLED=true is required to start the simulated publisher')
  }
  return { intervalMs: PUBLISH_INTERVAL_MS }
}

export function startSimulatorPublisher(
  config: SimulatorPublisherConfig,
  options: SimulatorPublisherOptions = {},
): SimulatorPublisherRuntime {
  const createMqttClient = options.createMqttClient ?? connect
  const now = options.now ?? (() => new Date())
  const schedule = options.setInterval ?? setInterval
  const cancel = options.clearInterval ?? clearInterval
  const logger = options.logger ?? ((event) => console.info(JSON.stringify({ event })))
  const client = createMqttClient(MQTT_BROKER_URL, {
    clientId: `tomato-wokwi-simulator-${randomUUID()}`,
    clean: true,
    keepalive: 30,
    reconnectPeriod: 1_000,
    connectTimeout: 10_000,
    resubscribe: false,
    queueQoSZero: false,
  })

  let connected = false
  let closing = false
  let closePromise: Promise<void> | undefined
  client.on('connect', () => {
    connected = true
    logger('publisher_connected')
  })
  client.on('close', () => { connected = false })
  client.on('offline', () => { connected = false })
  client.on('error', () => logger('publisher_broker_error'))

  const timer = schedule(() => {
    if (closing || !connected || !client.connected) return
    const message = createSimulatedTelemetry(now())
    client.publish(WOKWI_TOPIC, JSON.stringify(message), { qos: 0, retain: false })
  }, config.intervalMs)

  return {
    client,
    close() {
      if (!closePromise) {
        closing = true
        cancel(timer)
        closePromise = new Promise<void>((resolve) => {
          let settled = false
          const finish = () => {
            if (settled) return
            settled = true
            clearTimeout(timeout)
            resolve()
          }
          const timeout = setTimeout(finish, CLOSE_TIMEOUT_MS)
          timeout.unref()
          client.end(false, {}, finish)
        })
      }
      return closePromise
    },
  }
}

export async function main(): Promise<void> {
  const config = loadSimulatorPublisherConfig(process.env)
  const runtime = startSimulatorPublisher(config)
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
    console.error('Wokwi simulator publisher could not start; check its opt-in configuration.')
    process.exitCode = 1
  })
}
