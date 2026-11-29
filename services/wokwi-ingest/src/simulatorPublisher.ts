import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { connect, type IClientOptions, type MqttClient } from 'mqtt'
import { WOKWI_DEVICE_CODE, WOKWI_TOPIC, type WokwiTelemetry } from './contracts.js'

const MQTT_BROKER_URL = 'mqtt://broker.hivemq.com:1883'
const PUBLISH_INTERVAL_MS = 10_000
const ANOMALY_CYCLE_SECONDS = 300
const ANOMALY_WINDOW_SECONDS = 60

export interface SimulatorPublisherConfig {
  intervalMs: typeof PUBLISH_INTERVAL_MS
}

export interface SimulatorPublisherRuntime {
  client: MqttClient
  close(): Promise<void>
}

type TimerHandle = ReturnType<typeof setInterval>

export interface SimulatorPublisherOptions {
  createMqttClient?: (url: string, options: IClientOptions) => MqttClient
  now?: () => Date
  setInterval?: typeof setInterval
  clearInterval?: typeof clearInterval
  logger?: (event: string, details?: Record<string, string | number | null>) => void
}

function roundToTwo(value: number): number {
  return Math.round(value * 100) / 100
}

export function createSimulatedTelemetry(now: Date): WokwiTelemetry {
  const timestamp = now.getTime()
  if (!Number.isFinite(timestamp)) throw new Error('simulator clock is invalid')

  const epochSeconds = Math.floor(timestamp / 1_000)
  const recordedDate = new Date(epochSeconds * 1_000)
  const localHour = (recordedDate.getUTCHours() + 8) % 24
    + recordedDate.getUTCMinutes() / 60
  const dailyPhase = (2 * Math.PI * (localHour - 14)) / 24
  const daylightPhase = (Math.PI * (localHour - 6)) / 12
  const lightWave = Math.max(0, Math.sin(daylightPhase))
  const anomalyCycle = Math.floor(epochSeconds / ANOMALY_CYCLE_SECONDS)
  const anomalyPhase = epochSeconds - anomalyCycle * ANOMALY_CYCLE_SECONDS
  const anomaly = anomalyPhase < ANOMALY_WINDOW_SECONDS
    ? anomalyCycle % 2 === 0 ? 'soil_moisture' : 'air_temperature'
    : null

  const airTemperature = anomaly === 'air_temperature'
    ? 36.8
    : 23.5 + 3.2 * Math.sin(dailyPhase) + 0.6 * Math.sin(epochSeconds / 90)
  const airHumidity = 66 - 4.5 * Math.sin(dailyPhase) + 2.2 * Math.cos(epochSeconds / 180)
  const soilMoisture = anomaly === 'soil_moisture'
    ? 23
    : 42 + 1.4 * Math.sin(epochSeconds / 600) + 0.4 * Math.cos(epochSeconds / 120)
  const lightIntensity = 500 + 27_000 * lightWave + 180 * Math.sin(epochSeconds / 180)

  return {
    schema_version: 1,
    message_id: `${WOKWI_DEVICE_CODE}-${epochSeconds}-${Math.max(1, Math.floor(epochSeconds / 10) + 1)}`,
    recorded_at: recordedDate.toISOString().replace('.000Z', 'Z'),
    measurements: [
      { metric: 'air_temperature', value: roundToTwo(airTemperature), unit: '°C', quality: 'good' },
      { metric: 'air_humidity', value: roundToTwo(airHumidity), unit: '%', quality: 'good' },
      { metric: 'soil_moisture', value: roundToTwo(soilMoisture), unit: '%', quality: 'good' },
      { metric: 'light_intensity', value: roundToTwo(lightIntensity), unit: 'lx', quality: 'good' },
    ],
  }
}

export function loadSimulatorPublisherConfig(
  environment: Record<string, string | undefined>,
): SimulatorPublisherConfig {
  if (environment.WOKWI_SIMULATOR_PUBLISHER_ENABLED !== 'true') {
    throw new Error('Wokwi simulator publisher is disabled; explicit enable flag is required')
  }
  return { intervalMs: PUBLISH_INTERVAL_MS }
}

function defaultLogger(event: string, details?: Record<string, string | number | null>): void {
  console.info(JSON.stringify({ event, ...details }))
}

export function startSimulatorPublisher(
  config: SimulatorPublisherConfig,
  options: SimulatorPublisherOptions = {},
): SimulatorPublisherRuntime {
  const logger = options.logger ?? defaultLogger
  const now = options.now ?? (() => new Date())
  const schedule = options.setInterval ?? setInterval
  const cancel = options.clearInterval ?? clearInterval
  const createMqttClient = options.createMqttClient ?? connect
  const clientOptions: IClientOptions = {
    protocolVersion: 4,
    clientId: `tomato-ecs-simulator-${randomUUID()}`,
    clean: true,
    keepalive: 30,
    reconnectPeriod: 1_000,
    connectTimeout: 10_000,
    queueQoSZero: false,
  }
  const client = createMqttClient(MQTT_BROKER_URL, clientOptions)
  let connected = false
  let closing = false
  let lastPublishAt: number | undefined
  let closePromise: Promise<void> | undefined

  const publish = () => {
    if (closing || !connected) return

    const messageTime = now()
    const messageTimestamp = Math.floor(messageTime.getTime() / 1_000) * 1_000
    if (!Number.isFinite(messageTimestamp)) {
      logger('simulator_clock_invalid', { timestamp: new Date().toISOString() })
      return
    }
    if (lastPublishAt !== undefined && messageTimestamp - lastPublishAt < config.intervalMs) return

    const message = createSimulatedTelemetry(new Date(messageTimestamp))
    lastPublishAt = messageTimestamp
    client.publish(WOKWI_TOPIC, Buffer.from(JSON.stringify(message)), { qos: 0, retain: false }, (error) => {
      if (error) {
        logger('simulator_publish_failed', { timestamp: new Date().toISOString() })
        return
      }
      logger('simulator_message_published', {
        deviceCode: WOKWI_DEVICE_CODE,
        readings: message.measurements.length,
        timestamp: message.recorded_at,
      })
    })
  }

  client.on('connect', () => {
    connected = true
    logger('simulator_broker_connected', { timestamp: new Date().toISOString() })
    publish()
  })
  client.on('offline', () => {
    connected = false
    logger('simulator_broker_offline', { timestamp: new Date().toISOString() })
  })
  client.on('close', () => { connected = false })
  client.on('error', () => {
    logger('simulator_broker_error', { timestamp: new Date().toISOString() })
  })
  client.on('reconnect', () => {
    logger('simulator_broker_reconnect', { timestamp: new Date().toISOString() })
  })

  const timer: TimerHandle = schedule(publish, config.intervalMs)

  return {
    client,
    close() {
      if (!closePromise) {
        closing = true
        cancel(timer)
        closePromise = new Promise<void>((resolve) => {
          client.end(true, {}, (error) => {
            if (error) logger('simulator_shutdown_error', { timestamp: new Date().toISOString() })
            resolve()
          })
        })
      }
      return closePromise
    },
  }
}

export function main(): void {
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
  try {
    main()
  } catch {
    console.error('Wokwi simulator publisher did not start; explicit enable flag is required.')
    process.exitCode = 1
  }
}
