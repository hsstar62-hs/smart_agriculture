import assert from 'node:assert/strict'
import test from 'node:test'
import { createLocalIntegrationConfig } from './localFlow.js'

const validEnvironment = {
  MQTT_ALLOW_TEST_WRITE: 'true',
  SUPABASE_URL: 'http://127.0.0.1:54321',
  SUPABASE_SERVICE_ROLE_KEY: 'local-service-key',
  MQTT_URL: 'mqtt://127.0.0.1:1883',
  MQTT_USERNAME: 'bridge',
  MQTT_PASSWORD: 'local-bridge-password',
  MQTT_GATEWAY_USERNAME: 'gateway',
  MQTT_GATEWAY_PASSWORD: 'local-gateway-password',
}

test('refuses integration writes unless explicitly enabled', () => {
  assert.throws(
    () => createLocalIntegrationConfig({ ...validEnvironment, MQTT_ALLOW_TEST_WRITE: undefined }),
    /MQTT_ALLOW_TEST_WRITE=true/,
  )
})

test('rejects hosted Supabase and non-loopback MQTT targets before returning secrets', () => {
  assert.throws(
    () =>
      createLocalIntegrationConfig({
        ...validEnvironment,
        SUPABASE_URL: 'https://example.supabase.co',
      }),
    /local Supabase URL/,
  )
  assert.throws(
    () => createLocalIntegrationConfig({ ...validEnvironment, MQTT_URL: 'mqtt://lan-host:1883' }),
    /loopback MQTT URL/,
  )
  assert.throws(
    () =>
      createLocalIntegrationConfig({ ...validEnvironment, SUPABASE_SERVICE_ROLE_KEY: undefined }),
    /required bridge environment/,
  )
  assert.throws(
    () => createLocalIntegrationConfig({ ...validEnvironment, MQTT_GATEWAY_USERNAME: undefined }),
    /required gateway environment/,
  )
  assert.throws(
    () => createLocalIntegrationConfig({ ...validEnvironment, MQTT_GATEWAY_USERNAME: 'bridge' }),
    /different MQTT accounts/,
  )
  assert.throws(
    () =>
      createLocalIntegrationConfig({
        ...validEnvironment,
        MQTT_URL: 'mqtt://127.0.0.1:1883?token=local',
      }),
    /loopback MQTT URL/,
  )
})

test('returns separate local bridge and publisher configs without exposing credentials in diagnostics', () => {
  const configuration = createLocalIntegrationConfig(validEnvironment)

  assert.equal(configuration.bridge.supabaseUrl, validEnvironment.SUPABASE_URL)
  assert.equal(configuration.bridge.brokerUrl, validEnvironment.MQTT_URL)
  assert.equal(configuration.bridge.mqttUsername, 'bridge')
  assert.equal(configuration.publisher.mqttUsername, 'gateway')
  assert.match(configuration.diagnostic, /credentials redacted/)
  assert.doesNotMatch(
    configuration.diagnostic,
    /local-service-key|local-bridge-password|local-gateway-password/,
  )
})
