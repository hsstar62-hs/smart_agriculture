import { GatewayStatusMessageV1, TelemetryMessageV1 } from '../contracts/schemas.js'
import { parseTopic } from '../contracts/topics.js'
import type { GatewayStatusMessage, TelemetryMessage } from '../contracts/schemas.js'

const MAX_PAYLOAD_BYTES = 16_384

export interface TelemetryRepository {
  ingestTelemetry(
    greenhouseCode: string,
    deviceCode: string,
    recordedAt: string,
    measurements: TelemetryMessage['measurements'],
  ): Promise<void>
  ingestGatewayStatus(
    greenhouseCode: string,
    gatewayCode: string,
    reportedAt: string,
    status: GatewayStatusMessage['status'],
  ): Promise<void>
}

export interface MessageResult {
  accepted: boolean
  deviceCode: string | null
  reason?: string
  retryable?: boolean
}

function rejected(reason: string, deviceCode: string | null = null): MessageResult {
  return { accepted: false, deviceCode, reason }
}

function isPermanentRepositoryError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null || !('code' in error)) return false
  const code = (error as { code?: unknown }).code
  return typeof code === 'string' && (code === 'P0001' || /^(22|23)/.test(code))
}

function repositoryFailure(error: unknown, deviceCode: string): MessageResult {
  if (isPermanentRepositoryError(error)) {
    return { ...rejected('database rejected message', deviceCode), retryable: false }
  }
  return { ...rejected('database write failed', deviceCode), retryable: true }
}

export async function handleMqttMessage(
  topic: string,
  payload: Buffer,
  repository: TelemetryRepository,
): Promise<MessageResult> {
  const parsedTopic = parseTopic(topic)
  if (!parsedTopic) return rejected('unknown topic')

  const deviceCode =
    parsedTopic.kind === 'telemetry' ? parsedTopic.deviceCode : parsedTopic.gatewayCode

  if (payload.byteLength > MAX_PAYLOAD_BYTES) {
    return rejected('payload too large', deviceCode)
  }

  let body: unknown
  try {
    body = JSON.parse(payload.toString('utf8'))
  } catch {
    return rejected('invalid JSON', deviceCode)
  }

  if (parsedTopic.kind === 'telemetry') {
    const result = TelemetryMessageV1.safeParse(body)
    if (!result.success) return rejected('invalid telemetry payload', deviceCode)

    try {
      await repository.ingestTelemetry(
        parsedTopic.greenhouseCode,
        parsedTopic.deviceCode,
        result.data.recorded_at,
        result.data.measurements,
      )
      return { accepted: true, deviceCode }
    } catch (error) {
      return repositoryFailure(error, deviceCode)
    }
  }

  const result = GatewayStatusMessageV1.safeParse(body)
  if (!result.success || result.data.gateway_code !== parsedTopic.gatewayCode) {
    return rejected('invalid gateway status payload', deviceCode)
  }

  try {
    await repository.ingestGatewayStatus(
      parsedTopic.greenhouseCode,
      parsedTopic.gatewayCode,
      result.data.reported_at,
      result.data.status,
    )
    return { accepted: true, deviceCode }
  } catch (error) {
    return repositoryFailure(error, deviceCode)
  }
}
