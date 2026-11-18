import assert from 'node:assert/strict'
import test from 'node:test'
import { parseTopic } from './topics.js'

test('parses versioned telemetry and gateway status topics', () => {
  assert.deepEqual(
    parseTopic('yc/tomato/v1/greenhouses/YC-TOMATO-01/devices/STM32-T01/telemetry'),
    { kind: 'telemetry', greenhouseCode: 'YC-TOMATO-01', deviceCode: 'STM32-T01' },
  )
  assert.deepEqual(parseTopic('yc/tomato/v1/greenhouses/YC-TOMATO-01/gateways/GW-01/status'), {
    kind: 'gatewayStatus',
    greenhouseCode: 'YC-TOMATO-01',
    gatewayCode: 'GW-01',
  })
})

test('rejects topics outside the exact versioned contract', () => {
  const invalidTopics = [
    'other/tomato/v1/greenhouses/YC-TOMATO-01/devices/STM32-T01/telemetry',
    'yc/tomato/v2/greenhouses/YC-TOMATO-01/devices/STM32-T01/telemetry',
    'yc/tomato/v1/greenhouses/YC-TOMATO-01/devices/STM32-T01',
    'yc/tomato/v1/greenhouses/YC-TOMATO-01/devices/STM32-T01/telemetry/extra',
    'yc/tomato/v1/greenhouses//devices/STM32-T01/telemetry',
    'yc/tomato/v1/greenhouses/YC-TOMATO-01/devices//telemetry',
    'yc/tomato/v1/greenhouses/YC-TOMATO-01/unknown/GW-01/status',
    'yc/tomato/v1/greenhouses/YC-TOMATO-01/gateways/GW-01/unknown',
  ]

  for (const topic of invalidTopics) {
    assert.equal(parseTopic(topic), null, `expected ${topic} to be rejected`)
  }
})
