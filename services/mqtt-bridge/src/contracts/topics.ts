const codePattern = '[A-Za-z0-9][A-Za-z0-9_-]{0,63}'
const topicPattern = new RegExp(
  `^yc/tomato/v1/greenhouses/(${codePattern})/(?:devices/(${codePattern})/telemetry|gateways/(${codePattern})/status)$`,
)

export type ParsedTopic =
  | { kind: 'telemetry'; greenhouseCode: string; deviceCode: string }
  | { kind: 'gatewayStatus'; greenhouseCode: string; gatewayCode: string }

export function parseTopic(topic: string): ParsedTopic | null {
  const match = topicPattern.exec(topic)
  if (!match) return null

  const [, greenhouseCode, deviceCode, gatewayCode] = match
  if (deviceCode) {
    return { kind: 'telemetry', greenhouseCode, deviceCode }
  }
  if (gatewayCode) {
    return { kind: 'gatewayStatus', greenhouseCode, gatewayCode }
  }
  return null
}
