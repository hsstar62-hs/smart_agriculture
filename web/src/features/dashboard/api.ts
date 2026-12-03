import { supabase } from '../../lib/supabase/client'
import type {
  Alarm,
  DashboardSnapshot,
  Device,
  Greenhouse,
  GreenhouseSummary,
  Metric,
  SensorReading,
} from './types'

function unwrap<T>(result: { data: T | null; error: Error | null }): T {
  if (result.error) throw result.error
  return result.data as T
}

const snapshotCacheTtlMs = 30_000
const snapshotCache = new Map<
  string,
  { expiresAt: number; includesReadings: boolean; includesAlarms: boolean; snapshot: DashboardSnapshot }
>()
const snapshotRequests = new Map<
  string,
  { includesReadings: boolean; includesAlarms: boolean; promise: Promise<DashboardSnapshot> }
>()
let snapshotCacheRevision = 0

function snapshotCacheKey(greenhouseId: string, sinceIso: string): string {
  const rangeWindow = Math.round((Date.now() - Date.parse(sinceIso)) / (5 * 60_000))
  return `${greenhouseId}:${rangeWindow}`
}

export function invalidateDashboardCache(): void {
  snapshotCacheRevision += 1
  snapshotCache.clear()
  snapshotRequests.clear()
}

export async function listGreenhouses(): Promise<GreenhouseSummary[]> {
  const result = await supabase
    .from('greenhouses')
    .select('id,code,name,province,city,crop,area_m2,is_demo')
    .order('name', { ascending: true })

  return unwrap<GreenhouseSummary[]>(result) ?? []
}

export interface DashboardLoadOptions {
  signal?: AbortSignal
  includeReadings?: boolean
  includeAlarms?: boolean
  forceRefresh?: boolean
}

export interface TrendLoadOptions {
  signal?: AbortSignal
  untilIso?: string
}

const trendPageSize = 1000
const trendPageConcurrency = 3

export async function loadTrendReadings(
  deviceIds: string[],
  metric: Metric,
  sinceIso: string,
  options: TrendLoadOptions = {},
): Promise<SensorReading[]> {
  if (deviceIds.length === 0) return []
  const untilIso = options.untilIso ?? new Date().toISOString()

  const fetchPage = async (from: number, includeCount: boolean) => {
    const query = supabase
      .from('sensor_readings')
      .select('*', includeCount ? { count: 'exact' } : undefined)
      .in('device_id', deviceIds)
      .eq('metric', metric)
      .gte('recorded_at', sinceIso)
      .lte('recorded_at', untilIso)
      .order('recorded_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + trendPageSize - 1)
    const result = await (options.signal ? query.abortSignal(options.signal) : query)
    if (result.error) throw result.error
    return {
      readings: (result.data as SensorReading[] | null) ?? [],
      count: result.count,
    }
  }

  const firstPage = await fetchPage(0, true)
  const readings = [...firstPage.readings]
  let nextOffset = trendPageSize

  if (typeof firstPage.count === 'number') {
    while (nextOffset < firstPage.count) {
      const offsets = Array.from(
        { length: Math.min(trendPageConcurrency, Math.ceil((firstPage.count - nextOffset) / trendPageSize)) },
        (_, index) => nextOffset + index * trendPageSize,
      )
      const pages = await Promise.all(offsets.map((offset) => fetchPage(offset, false)))
      readings.push(...pages.flatMap(({ readings: page }) => page))
      nextOffset += offsets.length * trendPageSize
    }
    return readings
  }

  let pageLength = firstPage.readings.length
  while (pageLength === trendPageSize) {
    const page = await fetchPage(nextOffset, false)
    readings.push(...page.readings)
    pageLength = page.readings.length
    nextOffset += trendPageSize
  }

  return readings
}

export function loadDashboard(
  greenhouseId: string,
  sinceIso: string,
  options: DashboardLoadOptions = {},
): Promise<DashboardSnapshot> {
  const cacheKey = snapshotCacheKey(greenhouseId, sinceIso)
  const cached = snapshotCache.get(cacheKey)
  const needsReadings = options.includeReadings !== false
  const needsAlarms = options.includeAlarms !== false
  if (
    !options.forceRefresh &&
    cached &&
    cached.expiresAt > Date.now() &&
    (!needsReadings || cached.includesReadings) &&
    (!needsAlarms || cached.includesAlarms)
  ) {
    return Promise.resolve(cached.snapshot)
  }

  const pending = snapshotRequests.get(cacheKey)
  if (
    !options.forceRefresh &&
    pending &&
    (!needsReadings || pending.includesReadings) &&
    (!needsAlarms || pending.includesAlarms)
  ) {
    return pending.promise
  }

  const cacheRevisionAtStart = snapshotCacheRevision
  const request = fetchDashboardSnapshot(greenhouseId, sinceIso, options)
    .then((snapshot) => {
      if (
        snapshotCacheRevision === cacheRevisionAtStart &&
        snapshotRequests.get(cacheKey)?.promise === request
      ) {
        snapshotCache.set(cacheKey, {
          expiresAt: Date.now() + snapshotCacheTtlMs,
          includesReadings: needsReadings,
          includesAlarms: needsAlarms,
          snapshot,
        })
      }
      return snapshot
    })
    .finally(() => {
      if (snapshotRequests.get(cacheKey)?.promise === request) snapshotRequests.delete(cacheKey)
    })
  snapshotRequests.set(cacheKey, {
    includesReadings: needsReadings,
    includesAlarms: needsAlarms,
    promise: request,
  })
  return request
}

async function fetchDashboardSnapshot(
  greenhouseId: string,
  sinceIso: string,
  options: DashboardLoadOptions,
): Promise<DashboardSnapshot> {
  const greenhouseQuery = supabase
    .from('greenhouses')
    .select('*')
    .eq('id', greenhouseId)
  const devicesQuery = supabase.from('devices').select('*').eq('greenhouse_id', greenhouseId)
  const alarmsQuery = options.includeAlarms === false
    ? null
    : supabase
        .from('alarms')
        .select('*')
        .eq('greenhouse_id', greenhouseId)
        .order('opened_at', { ascending: false })
        .limit(100)

  const [greenhouseResult, devicesResult, alarmsResult] = await Promise.all([
    (options.signal ? greenhouseQuery.abortSignal(options.signal) : greenhouseQuery).single(),
    options.signal ? devicesQuery.abortSignal(options.signal) : devicesQuery,
    alarmsQuery
      ? options.signal
        ? alarmsQuery.abortSignal(options.signal)
        : alarmsQuery
      : Promise.resolve({ data: [], error: null }),
  ])

  const greenhouse = unwrap<Greenhouse>(greenhouseResult)
  if (!greenhouse) throw new Error('未找到温室')

  const devices = unwrap<Device[]>(devicesResult) ?? []
  const alarms = unwrap<Alarm[]>(alarmsResult) ?? []
  let readings: SensorReading[] = []

  if (options.includeReadings !== false && devices.length > 0) {
    const readingsQuery = supabase
      .from('sensor_readings')
      .select('*')
      .in(
        'device_id',
        devices.map((device) => device.id),
      )
      .gte('recorded_at', sinceIso)
      .order('recorded_at', { ascending: false })
      .limit(500)
    const readingsResult = await (options.signal
      ? readingsQuery.abortSignal(options.signal)
      : readingsQuery)

    readings = unwrap<SensorReading[]>(readingsResult) ?? []
  }

  const snapshot: DashboardSnapshot = {
    greenhouse,
    devices,
    readings,
    alarms,
    fetchedAt: new Date().toISOString(),
  }
  return snapshot
}

async function runAlarmAction(
  rpcName: 'acknowledge_alarm' | 'resolve_alarm' | 'delete_resolved_alarm',
  alarmId: string,
): Promise<void> {
  const { error } = await supabase.rpc(rpcName, { p_alarm_id: alarmId })
  if (error) throw error
  invalidateDashboardCache()
}

interface AlarmPageFilters {
  page: number
  status?: Alarm['status']
  severity?: Alarm['severity']
}

export async function loadAlarmPage(
  greenhouseId: string,
  filters: AlarmPageFilters,
): Promise<{ rows: Alarm[]; total: number }> {
  const page = Math.max(1, Math.floor(filters.page))
  let query = supabase
    .from('alarms')
    .select('*', { count: 'exact' })
    .eq('greenhouse_id', greenhouseId)
    .is('deleted_at', null)

  if (filters.status) query = query.eq('status', filters.status)
  if (filters.severity) query = query.eq('severity', filters.severity)

  const { data, count, error } = await query
    .order('opened_at', { ascending: false })
    .range((page - 1) * 7, page * 7 - 1)

  if (error) throw error
  return { rows: (data as Alarm[] | null) ?? [], total: count ?? 0 }
}

export async function createSimulatedAlarm(greenhouseId: string): Promise<string> {
  const { data, error } = await supabase.rpc('create_simulated_alarm', {
    p_greenhouse_id: greenhouseId,
  })
  if (error) throw error
  invalidateDashboardCache()
  return data
}

export async function isCurrentUserOperatorAdmin(): Promise<boolean> {
  const { data, error } = await supabase.rpc('current_user_is_operator_admin')
  if (error) throw error
  return data === true
}

export async function softDeleteSimulatedAlarm(alarmId: string): Promise<string> {
  const { data, error } = await supabase.rpc('soft_delete_simulated_alarm', {
    p_alarm_id: alarmId,
  })
  if (error) throw error
  invalidateDashboardCache()
  return data
}

export async function restoreSimulatedAlarm(alarmId: string): Promise<void> {
  const { error } = await supabase.rpc('restore_simulated_alarm', { p_alarm_id: alarmId })
  if (error) throw error
  invalidateDashboardCache()
}

export function acknowledgeAlarm(alarmId: string): Promise<void> {
  return runAlarmAction('acknowledge_alarm', alarmId)
}

export function resolveAlarm(alarmId: string): Promise<void> {
  return runAlarmAction('resolve_alarm', alarmId)
}

export function deleteResolvedAlarm(alarmId: string): Promise<void> {
  return runAlarmAction('delete_resolved_alarm', alarmId)
}
