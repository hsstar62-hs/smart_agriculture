import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createWokwiTelemetryRepository } from './supabaseIngest.js'
import type { WokwiTelemetry } from './contracts.js'

const message: WokwiTelemetry = {
  schema_version: 1,
  message_id: 'SIM-ESP32-01-1795782780-2',
  recorded_at: '2026-11-27T12:33:00Z',
  measurements: [
    { metric: 'air_temperature', value: 24.6, unit: '°C', quality: 'good' },
    { metric: 'air_humidity', value: 67.2, unit: '%', quality: 'good' },
    { metric: 'soil_moisture', value: 4.88, unit: '%', quality: 'good' },
    { metric: 'light_intensity', value: 1684.98, unit: 'lx', quality: 'good' },
  ],
}

test('calls the dedicated RPC with the parsed message and returns accepted row count', async () => {
  const calls: Array<{ name: string; args: unknown }> = []
  const client = {
    rpc: async (name: string, args: unknown) => {
      calls.push({ name, args })
      return { data: 4, error: null }
    },
  } as unknown as Pick<SupabaseClient, 'rpc'>

  const count = await createWokwiTelemetryRepository(client).ingest(message)

  assert.equal(count, 4)
  assert.deepEqual(calls, [{
    name: 'ingest_wokwi_simulated_telemetry',
    args: {
      p_message_id: message.message_id,
      p_recorded_at: message.recorded_at,
      p_measurements: message.measurements,
    },
  }])
})

test('propagates Supabase RPC failures for runtime retry handling', async () => {
  const failure = new Error('database unavailable')
  const client = {
    rpc: async () => ({ data: null, error: failure }),
  } as unknown as Pick<SupabaseClient, 'rpc'>

  await assert.rejects(createWokwiTelemetryRepository(client).ingest(message), failure)
})
