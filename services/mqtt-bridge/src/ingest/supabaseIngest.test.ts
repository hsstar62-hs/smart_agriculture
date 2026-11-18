import assert from 'node:assert/strict'
import test from 'node:test'
import { createTelemetryRepository } from './supabaseIngest.js'

test('uses only the restricted telemetry ingestion RPC', async () => {
  const calls: unknown[][] = []
  const client = {
    async rpc(...args: unknown[]) {
      calls.push(args)
      return { data: 2, error: null }
    },
    from() {
      assert.fail('direct table access is forbidden')
    },
  }
  const repository = createTelemetryRepository(client as never)

  await repository.ingestTelemetry('YC-TOMATO-01', 'STM32-T01', '2026-11-13T08:30:00Z', [
    { metric: 'air_temperature', value: 24.6, unit: '°C', quality: 'good' },
  ])

  assert.deepEqual(calls, [
    [
      'ingest_telemetry',
      {
        p_greenhouse_code: 'YC-TOMATO-01',
        p_device_code: 'STM32-T01',
        p_recorded_at: '2026-11-13T08:30:00Z',
        p_measurements: [{ metric: 'air_temperature', value: 24.6, unit: '°C', quality: 'good' }],
      },
    ],
  ])
})

test('uses only the restricted gateway status ingestion RPC', async () => {
  const calls: unknown[][] = []
  const client = {
    async rpc(...args: unknown[]) {
      calls.push(args)
      return { data: null, error: null }
    },
    from() {
      assert.fail('direct table access is forbidden')
    },
  }
  const repository = createTelemetryRepository(client as never)

  await repository.ingestGatewayStatus('YC-TOMATO-01', 'GW-01', '2026-11-13T08:30:00Z', 'online')

  assert.deepEqual(calls, [
    [
      'ingest_gateway_status',
      {
        p_greenhouse_code: 'YC-TOMATO-01',
        p_gateway_code: 'GW-01',
        p_reported_at: '2026-11-13T08:30:00Z',
        p_status: 'online',
      },
    ],
  ])
})

test('propagates Supabase RPC errors without exposing raw response in handler output', async () => {
  const databaseError = new Error('database RPC failed')
  const client = {
    async rpc() {
      return { data: null, error: databaseError }
    },
    from() {
      assert.fail('direct table access is forbidden')
    },
  }
  const repository = createTelemetryRepository(client as never)

  await assert.rejects(
    repository.ingestTelemetry('YC-TOMATO-01', 'STM32-T01', '2026-11-13T08:30:00Z', []),
    databaseError,
  )
})
