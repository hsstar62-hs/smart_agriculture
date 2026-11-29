import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createWokwiTelemetryRepository } from './supabaseIngest.js'
import type { WokwiTelemetry, WokwiMetric } from './contracts.js'

const DEMO_GREENHOUSE_ID = 'demo-greenhouse-id'
const SIMULATOR_DEVICE_ID = 'sim-esp32-id'
const ALARM_MARKER = '模拟 MQTT / Wokwi：'

type FakeDevice = {
  id: string
  code: string
  greenhouse_id: string
  status: string
  status_source: string
  last_seen_at: string | null
}

type FakeAlarm = {
  id: string
  greenhouse_id: string
  device_id: string
  metric: WokwiMetric
  severity: string
  title: string
  details: string
  actual_value: number
  threshold_value: number
  status: 'open' | 'acknowledged' | 'resolved'
  opened_at: string
  acknowledged_at: string | null
  acknowledged_by: string | null
  resolved_at: string | null
  created_at: string
}

type FakeDatabase = {
  greenhouse: { id: string; code: string; is_demo: boolean } | null
  devices: FakeDevice[]
  alarms: FakeAlarm[]
  queries: Array<{ table: string; operation: string; filters: Array<[string, string, unknown]> }>
  failOn?: string
  rpcError?: Error
}

const recordedAt = '2026-11-27T12:33:00Z'

function messageWith(values: Partial<Record<WokwiMetric, number>> = {}): WokwiTelemetry {
  const epochSeconds = Math.floor(Date.parse(recordedAt) / 1000)
  return {
    schema_version: 1,
    message_id: `SIM-ESP32-01-${epochSeconds}-2`,
    recorded_at: recordedAt,
    measurements: [
      { metric: 'air_temperature', value: values.air_temperature ?? 24.6, unit: '°C', quality: 'good' },
      { metric: 'air_humidity', value: values.air_humidity ?? 67.2, unit: '%', quality: 'good' },
      { metric: 'soil_moisture', value: values.soil_moisture ?? 42, unit: '%', quality: 'good' },
      { metric: 'light_intensity', value: values.light_intensity ?? 1684.98, unit: 'lx', quality: 'good' },
    ],
  }
}

function activeTemperatureAlarm(): FakeAlarm {
  return {
    id: 'simulated-alarm-1',
    greenhouse_id: DEMO_GREENHOUSE_ID,
    device_id: SIMULATOR_DEVICE_ID,
    metric: 'air_temperature',
    severity: 'critical',
    title: '模拟告警 · 冠层温度过高',
    details: `${ALARM_MARKER}空气温度 36.8°C 越过演示预警值 32°C。`,
    actual_value: 36.8,
    threshold_value: 32,
    status: 'open',
    opened_at: recordedAt,
    acknowledged_at: null,
    acknowledged_by: null,
    resolved_at: null,
    created_at: recordedAt,
  }
}

class FakeQueryBuilder {
  private operation = 'select'
  private values: Record<string, unknown> | null = null
  private filters: Array<[string, string, unknown]> = []

  constructor(private readonly table: string, private readonly database: FakeDatabase) {}

  select(_columns: string): this { this.operation = 'select'; return this }
  update(values: Record<string, unknown>): this { this.operation = 'update'; this.values = values; return this }
  insert(values: Record<string, unknown>): this { this.operation = 'insert'; this.values = values; return this }
  eq(field: string, value: unknown): this { this.filters.push(['eq', field, value]); return this }
  like(field: string, value: unknown): this { this.filters.push(['like', field, value]); return this }
  in(field: string, value: unknown): this { this.filters.push(['in', field, value]); return this }

  maybeSingle(): Promise<{ data: unknown; error: Error | null }> {
    return this.execute(true)
  }

  then<TResult1 = { data: unknown; error: Error | null }, TResult2 = never>(
    onfulfilled?: ((value: { data: unknown; error: Error | null }) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected)
  }

  private async execute(single = false): Promise<{ data: unknown; error: Error | null }> {
    this.database.queries.push({ table: this.table, operation: this.operation, filters: this.filters })
    if (this.database.failOn === `${this.table}.${this.operation}`) {
      return { data: null, error: new Error(`${this.table} ${this.operation} failed`) }
    }

    if (this.table === 'greenhouses' && this.operation === 'select') {
      const matches = this.filters.every(([op, field, value]) => op === 'eq' && this.database.greenhouse?.[field as 'id' | 'code' | 'is_demo'] === value)
      return { data: single ? (matches ? this.database.greenhouse : null) : (matches ? [this.database.greenhouse] : []), error: null }
    }

    if (this.table === 'devices' && this.operation === 'select') {
      const greenhouseId = this.filters.find(([, field]) => field === 'greenhouse_id')?.[2]
      return { data: this.database.devices.filter((device) => device.greenhouse_id === greenhouseId), error: null }
    }

    if (this.table === 'devices' && this.operation === 'update') {
      const greenhouseId = this.filters.find(([, field]) => field === 'greenhouse_id')?.[2]
      for (const device of this.database.devices) {
        if (device.greenhouse_id === greenhouseId) Object.assign(device, this.values)
      }
      return { data: null, error: null }
    }

    if (this.table === 'alarms' && this.operation === 'select') {
      const greenhouseId = this.filters.find(([, field]) => field === 'greenhouse_id')?.[2]
      const marker = this.filters.find(([, field]) => field === 'details')?.[2]
      const statuses = this.filters.find(([, field]) => field === 'status')?.[2] as string[] | undefined
      const matches = this.database.alarms.filter((alarm) => alarm.greenhouse_id === greenhouseId
        && typeof marker === 'string' && alarm.details.startsWith(marker.replace(/%$/, ''))
        && statuses?.includes(alarm.status))
      return { data: matches, error: null }
    }

    if (this.table === 'alarms' && this.operation === 'insert') {
      const values = this.values as Omit<FakeAlarm, 'id' | 'created_at' | 'status' | 'acknowledged_at' | 'acknowledged_by' | 'resolved_at'>
      this.database.alarms.push({
        ...values,
        id: `alarm-${this.database.alarms.length + 1}`,
        status: 'open',
        acknowledged_at: null,
        acknowledged_by: null,
        resolved_at: null,
        created_at: values.opened_at,
      })
      return { data: null, error: null }
    }

    if (this.table === 'alarms' && this.operation === 'update') {
      const alarmId = this.filters.find(([, field]) => field === 'id')?.[2]
      const alarm = this.database.alarms.find((item) => item.id === alarmId)
      if (alarm) Object.assign(alarm, this.values)
      return { data: null, error: null }
    }

    return { data: null, error: null }
  }
}

function fakeSupabase(options: Partial<FakeDatabase> = {}) {
  const database: FakeDatabase = {
    greenhouse: { id: DEMO_GREENHOUSE_ID, code: 'YC-TOMATO-01', is_demo: true },
    devices: [
      { id: SIMULATOR_DEVICE_ID, code: 'SIM-ESP32-01', greenhouse_id: DEMO_GREENHOUSE_ID, status: 'offline', status_source: 'inventory', last_seen_at: null },
      { id: 'sensor-2', code: 'SIM-ROOT-02', greenhouse_id: DEMO_GREENHOUSE_ID, status: 'offline', status_source: 'inventory', last_seen_at: null },
      { id: 'unrelated-device', code: 'OTHER-01', greenhouse_id: 'other-greenhouse', status: 'offline', status_source: 'inventory', last_seen_at: null },
    ],
    alarms: [],
    queries: [],
    ...options,
  }
  const client = {
    rpc: async () => database.rpcError
      ? { data: null, error: database.rpcError }
      : { data: 4, error: null },
    from: (table: string) => new FakeQueryBuilder(table, database),
  }
  return { client: client as unknown as Pick<SupabaseClient, 'rpc' | 'from'>, database }
}

test('ingests telemetry and marks only devices in the registered demo greenhouse simulated-online', async () => {
  const { client, database } = fakeSupabase()
  const count = await createWokwiTelemetryRepository(client, {
    now: () => new Date('2026-11-27T12:33:01Z'),
  }).ingest(messageWith())

  assert.equal(count, 4)
  assert.deepEqual(database.devices.map(({ status, status_source }) => [status, status_source]), [
    ['online', 'simulated'],
    ['online', 'simulated'],
    ['offline', 'inventory'],
  ])
  const greenhouseLookup = database.queries.find(({ table }) => table === 'greenhouses')
  assert.deepEqual(greenhouseLookup?.filters, [
    ['eq', 'code', 'YC-TOMATO-01'],
    ['eq', 'is_demo', true],
  ])
  assert.equal(database.alarms.length, 0)
})

test('creates one explicitly simulated threshold alarm and updates it on replay', async () => {
  const { client, database } = fakeSupabase()
  const repository = createWokwiTelemetryRepository(client, {
    now: () => new Date('2026-11-27T12:33:01Z'),
  })
  const hotReading = messageWith({ air_temperature: 37.2 })

  await repository.ingest(hotReading)
  await repository.ingest(hotReading)

  assert.equal(database.alarms.length, 1)
  assert.equal(database.alarms[0]?.metric, 'air_temperature')
  assert.equal(database.alarms[0]?.severity, 'critical')
  assert.match(database.alarms[0]?.title ?? '', /模拟告警/)
  assert.match(database.alarms[0]?.details ?? '', /^模拟 MQTT \/ Wokwi：/)
  assert.equal(database.alarms[0]?.actual_value, 37.2)
})

test('keeps simulated alarms pending after readings recover until an operator resolves them', async () => {
  const simulated = activeTemperatureAlarm()
  const acknowledged = {
    ...activeTemperatureAlarm(),
    id: 'simulated-alarm-acknowledged',
    status: 'acknowledged' as const,
    acknowledged_at: recordedAt,
    acknowledged_by: '值守员',
  }
  const unrelated = { ...activeTemperatureAlarm(), id: 'real-alarm', details: '实测设备温度超过阈值。' }
  const { client, database } = fakeSupabase({ alarms: [simulated, acknowledged, unrelated] })
  await createWokwiTelemetryRepository(client, {
    now: () => new Date('2026-11-27T12:34:00Z'),
  }).ingest(messageWith({ air_temperature: 24 }))

  assert.equal(database.alarms.find(({ id }) => id === simulated.id)?.status, 'open')
  assert.equal(database.alarms.find(({ id }) => id === simulated.id)?.resolved_at, null)
  assert.equal(database.alarms.find(({ id }) => id === acknowledged.id)?.status, 'acknowledged')
  assert.equal(database.alarms.find(({ id }) => id === acknowledged.id)?.resolved_at, null)
  assert.equal(database.alarms.find(({ id }) => id === unrelated.id)?.status, 'open')
  assert.equal(database.queries.some(({ table, operation }) => table === 'alarms' && operation === 'update'), false)
  assert.equal(database.queries.find(({ table, operation }) => table === 'alarms' && operation === 'select')?.filters.some(
    ([op, field, value]) => op === 'like' && field === 'details' && value === `${ALARM_MARKER}%`,
  ), true)
})

test('propagates failures from the existing telemetry RPC and status writes', async () => {
  const rpcFailure = new Error('database unavailable')
  const failedRpc = fakeSupabase({ rpcError: rpcFailure })
  await assert.rejects(createWokwiTelemetryRepository(failedRpc.client).ingest(messageWith()), rpcFailure)

  const failedStatusWrite = fakeSupabase({ failOn: 'devices.update' })
  await assert.rejects(
    createWokwiTelemetryRepository(failedStatusWrite.client).ingest(messageWith()),
    /devices update failed/,
  )
})

test('propagates simulated alarm insert failures for the receiver retry path', async () => {
  const { client } = fakeSupabase({ failOn: 'alarms.insert' })
  await assert.rejects(
    createWokwiTelemetryRepository(client).ingest(messageWith({ soil_moisture: 23 })),
    /alarms insert failed/,
  )
})
