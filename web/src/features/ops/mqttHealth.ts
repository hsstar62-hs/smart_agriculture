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

export type MqttDisplayState =
  'connected' | 'waiting' | 'stale' | 'disconnected' | 'ingest_retrying' | 'unknown'

export const mqttDisplayStateDetails = {
  connected: { label: 'Broker在线', tone: 'success' },
  waiting: { label: '等待首条遥测', tone: 'neutral' },
  stale: { label: '数据陈旧', tone: 'warning' },
  disconnected: { label: '未连接', tone: 'danger' },
  ingest_retrying: { label: '入库重试中', tone: 'warning' },
  unknown: { label: '未知/未连接', tone: 'neutral' },
} as const

export function getMqttDisplayState(health: MqttHealth | null, now = Date.now()): MqttDisplayState {
  if (!health) return 'unknown'
  if (health.ingestDegraded) return 'ingest_retrying'
  if (!health.brokerConnected) return 'disconnected'
  if (!health.lastMessageAt) return 'waiting'
  if (now - Date.parse(health.lastMessageAt) > 2 * 60 * 60 * 1000) {
    return 'stale'
  }
  return 'connected'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isTimestamp(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /(?:Z|[+-]\d{2}:\d{2})$/i.test(value) &&
    Number.isFinite(Date.parse(value))
  )
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

export function parseMqttHealth(value: unknown): MqttHealth {
  if (!isRecord(value)) throw new Error('MQTT 健康接口数据格式无效')
  if (value.status !== 'ok' && value.status !== 'degraded') {
    throw new Error('MQTT 健康接口状态无效')
  }
  if (typeof value.brokerConnected !== 'boolean' || typeof value.ingestDegraded !== 'boolean') {
    throw new Error('MQTT 健康接口连接状态无效')
  }
  if (!isTimestamp(value.startedAt)) throw new Error('MQTT 健康接口运行时间无效')
  if (value.lastMessageAt !== null && !isTimestamp(value.lastMessageAt)) {
    throw new Error('MQTT 健康接口消息时间无效')
  }
  if (
    value.lastMessageDeviceCode !== null &&
    (typeof value.lastMessageDeviceCode !== 'string' || value.lastMessageDeviceCode.length === 0)
  ) {
    throw new Error('MQTT 健康接口设备编号无效')
  }
  if (!isCount(value.acceptedCount) || !isCount(value.rejectedCount)) {
    throw new Error('MQTT 健康接口计数无效')
  }

  return {
    status: value.status,
    brokerConnected: value.brokerConnected,
    ingestDegraded: value.ingestDegraded,
    startedAt: value.startedAt,
    lastMessageAt: value.lastMessageAt,
    lastMessageDeviceCode: value.lastMessageDeviceCode,
    acceptedCount: value.acceptedCount,
    rejectedCount: value.rejectedCount,
  }
}

export async function loadMqttHealth(fetcher: typeof fetch = fetch): Promise<MqttHealth> {
  let response: Response
  try {
    response = await fetcher('/api/mqtt/healthz', {
      signal: AbortSignal.timeout(3000),
    })
  } catch {
    throw new Error('MQTT 健康接口不可用')
  }

  if (!response.ok) {
    throw new Error(`MQTT 健康接口返回 HTTP ${response.status}`)
  }

  let body: unknown
  try {
    body = await response.json()
  } catch {
    throw new Error('MQTT 健康接口无法解析')
  }
  return parseMqttHealth(body)
}
