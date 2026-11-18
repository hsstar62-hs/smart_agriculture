import type { SupabaseClient } from '@supabase/supabase-js'
import type { GatewayStatusMessage, TelemetryMessage } from '../contracts/schemas.js'
import type { TelemetryRepository } from './handler.js'

export function createTelemetryRepository(
  client: Pick<SupabaseClient, 'rpc'>,
): TelemetryRepository {
  return {
    async ingestTelemetry(greenhouseCode, deviceCode, recordedAt, measurements) {
      const { error } = await client.rpc('ingest_telemetry', {
        p_greenhouse_code: greenhouseCode,
        p_device_code: deviceCode,
        p_recorded_at: recordedAt,
        p_measurements: measurements as TelemetryMessage['measurements'],
      })
      if (error) throw error
    },
    async ingestGatewayStatus(greenhouseCode, gatewayCode, reportedAt, status) {
      const { error } = await client.rpc('ingest_gateway_status', {
        p_greenhouse_code: greenhouseCode,
        p_gateway_code: gatewayCode,
        p_reported_at: reportedAt,
        p_status: status as GatewayStatusMessage['status'],
      })
      if (error) throw error
    },
  }
}
