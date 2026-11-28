import type { SupabaseClient } from '@supabase/supabase-js'
import type { WokwiTelemetry } from './contracts.js'

export interface WokwiTelemetryRepository {
  ingest(message: WokwiTelemetry): Promise<number>
}

export function createWokwiTelemetryRepository(
  client: Pick<SupabaseClient, 'rpc'>,
): WokwiTelemetryRepository {
  return {
    async ingest(message) {
      const { data, error } = await client.rpc('ingest_wokwi_simulated_telemetry', {
        p_message_id: message.message_id,
        p_recorded_at: message.recorded_at,
        p_measurements: message.measurements,
      })

      if (error) throw error
      if (typeof data !== 'number' || data !== 4) {
        throw new Error('Wokwi ingestion RPC returned an unexpected row count')
      }
      return data
    },
  }
}
