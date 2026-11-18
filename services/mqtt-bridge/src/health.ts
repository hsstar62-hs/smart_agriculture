import { createServer, type Server } from 'node:http'

export interface MqttHealth {
  status: 'ok' | 'degraded'
  brokerConnected: boolean
  ingestDegraded: boolean
  startedAt: string
  lastMessageAt: string | null
  lastMessageDeviceCode: string | null
  acceptedCount: number
  rejectedCount: number
}

export interface HealthState {
  setBrokerConnected(connected: boolean): void
  setIngestDegraded(degraded: boolean): void
  recordAccepted(deviceCode: string): void
  recordRejected(): void
  snapshot(): MqttHealth
}

export function createHealthState(
  clock: () => string = () => new Date().toISOString(),
): HealthState {
  const startedAt = clock()
  let brokerConnected = false
  let ingestDegraded = false
  let lastMessageAt: string | null = null
  let lastMessageDeviceCode: string | null = null
  let acceptedCount = 0
  let rejectedCount = 0

  return {
    setBrokerConnected(connected) {
      brokerConnected = connected
    },
    setIngestDegraded(degraded) {
      ingestDegraded = degraded
    },
    recordAccepted(deviceCode) {
      acceptedCount += 1
      lastMessageAt = clock()
      lastMessageDeviceCode = deviceCode
    },
    recordRejected() {
      rejectedCount += 1
    },
    snapshot() {
      return {
        status: brokerConnected && !ingestDegraded ? 'ok' : 'degraded',
        brokerConnected,
        ingestDegraded,
        startedAt,
        lastMessageAt,
        lastMessageDeviceCode,
        acceptedCount,
        rejectedCount,
      }
    },
  }
}

function isLoopbackHost(host: string): boolean {
  return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]'
}

export function startHealthServer(
  state: HealthState,
  { host = '127.0.0.1', port = 1880 }: { host?: string; port?: number } = {},
): Promise<Server> {
  if (!isLoopbackHost(host)) {
    throw new Error('health server must bind to loopback')
  }
  if (!Number.isInteger(port) || port < 0 || port > 65_535) {
    throw new Error('health server port is invalid')
  }

  const server = createServer((request, response) => {
    if (request.method !== 'GET' || request.url !== '/healthz') {
      response.writeHead(404)
      response.end()
      return
    }

    response.writeHead(200, {
      'cache-control': 'no-store',
      'content-type': 'application/json; charset=utf-8',
    })
    response.end(JSON.stringify(state.snapshot()))
  })

  return new Promise((resolve, reject) => {
    const onError = (error: Error) => {
      server.off('listening', onListening)
      reject(error)
    }
    const onListening = () => {
      server.off('error', onError)
      resolve(server)
    }
    server.once('error', onError)
    server.once('listening', onListening)
    server.listen(port, host)
  })
}
