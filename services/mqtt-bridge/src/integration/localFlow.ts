export interface LocalBridgeConfig {
  brokerUrl: string
  mqttUsername: string
  mqttPassword: string
  supabaseUrl: string
  supabaseServiceRoleKey: string
}

export interface LocalPublisherConfig {
  brokerUrl: string
  mqttUsername: string
  mqttPassword: string
}

export interface LocalIntegrationConfig {
  bridge: LocalBridgeConfig
  publisher: LocalPublisherConfig
  healthUrl: string
  diagnostic: string
}

function assertLoopbackUrl(value: string, protocol: string, message: string): URL {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new Error(message)
  }

  if (
    url.protocol !== protocol ||
    !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
    url.username !== '' ||
    url.password !== '' ||
    url.search !== '' ||
    url.hash !== '' ||
    (url.pathname !== '' && url.pathname !== '/')
  ) {
    throw new Error(message)
  }
  return url
}

export function createLocalIntegrationConfig(
  environment: Record<string, string | undefined>,
): LocalIntegrationConfig {
  if (environment.MQTT_ALLOW_TEST_WRITE !== 'true') {
    throw new Error('set MQTT_ALLOW_TEST_WRITE=true to allow local integration writes')
  }

  const supabaseUrl = environment.SUPABASE_URL?.trim() ?? ''
  const supabaseServiceRoleKey = environment.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? ''
  const brokerUrl = environment.MQTT_URL?.trim() || 'mqtt://127.0.0.1:1883'
  const bridgeUsername = environment.MQTT_USERNAME?.trim() ?? ''
  const bridgePassword = environment.MQTT_PASSWORD ?? ''
  const gatewayUsername = environment.MQTT_GATEWAY_USERNAME?.trim() ?? ''
  const gatewayPassword = environment.MQTT_GATEWAY_PASSWORD ?? ''

  assertLoopbackUrl(supabaseUrl, 'http:', 'local Supabase URL must use loopback HTTP')
  assertLoopbackUrl(brokerUrl, 'mqtt:', 'loopback MQTT URL must use the mqtt protocol')

  if (!supabaseServiceRoleKey || !bridgeUsername || !bridgePassword) {
    throw new Error('required bridge environment is incomplete')
  }
  if (!gatewayUsername || !gatewayPassword) {
    throw new Error('required gateway environment is incomplete')
  }
  if (bridgeUsername === gatewayUsername) {
    throw new Error('bridge and gateway must use different MQTT accounts')
  }
  if (bridgeUsername !== 'bridge' || gatewayUsername !== 'gateway') {
    throw new Error('MQTT usernames must match the local broker ACL accounts')
  }

  const bridge = {
    brokerUrl,
    mqttUsername: bridgeUsername,
    mqttPassword: bridgePassword,
    supabaseUrl,
    supabaseServiceRoleKey,
  }
  const publisher = {
    brokerUrl,
    mqttUsername: gatewayUsername,
    mqttPassword: gatewayPassword,
  }

  return {
    bridge,
    publisher,
    healthUrl: 'http://127.0.0.1:1880/healthz',
    diagnostic: `Local integration target validated: Supabase ${new URL(supabaseUrl).host}, MQTT ${new URL(brokerUrl).host}; credentials redacted.`,
  }
}
