import type { Metric, SensorReading } from './types'

export interface TrendPoint {
  recordedAt: string
  value: number
  sampleCount: number
  min: number
  max: number
}

export function selectLatestReadings(
  readings: SensorReading[],
): Partial<Record<Metric, SensorReading>> {
  return readings.reduce<Partial<Record<Metric, SensorReading>>>((latest, reading) => {
    if (reading.quality === 'invalid') return latest

    const current = latest[reading.metric]
    if (!current || Date.parse(reading.recorded_at) > Date.parse(current.recorded_at)) {
      latest[reading.metric] = reading
    }

    return latest
  }, {})
}

export function toTrendSeries(
  readings: SensorReading[],
  metric: Metric,
  aggregationMinutes = 0,
): TrendPoint[] {
  const validReadings = readings
    .filter((reading) => reading.metric === metric && reading.quality !== 'invalid')
    .sort((a, b) => Date.parse(a.recorded_at) - Date.parse(b.recorded_at))

  if (aggregationMinutes <= 0) {
    return validReadings.map(({ recorded_at, value }) => ({
      recordedAt: recorded_at,
      value,
      sampleCount: 1,
      min: value,
      max: value,
    }))
  }

  const bucketWidthMs = aggregationMinutes * 60_000
  const buckets = new Map<number, number[]>()
  for (const reading of validReadings) {
    const bucketStart = Math.floor(Date.parse(reading.recorded_at) / bucketWidthMs) * bucketWidthMs
    const bucket = buckets.get(bucketStart) ?? []
    bucket.push(reading.value)
    buckets.set(bucketStart, bucket)
  }

  return [...buckets.entries()].map(([bucketStart, values]) => {
    const sortedValues = values.toSorted((a, b) => a - b)
    const middle = Math.floor(sortedValues.length / 2)
    const median =
      sortedValues.length % 2 === 0
        ? (sortedValues[middle - 1]! + sortedValues[middle]!) / 2
        : sortedValues[middle]!

    return {
      recordedAt: new Date(bucketStart).toISOString(),
      value: median,
      sampleCount: values.length,
      min: sortedValues[0]!,
      max: sortedValues.at(-1)!,
    }
  })
}

export function mergeTrendReadings(
  current: SensorReading[],
  updates: SensorReading[],
  sinceIso: string,
): SensorReading[] {
  const sinceTimestamp = Date.parse(sinceIso)
  const readingsById = new Map<string, SensorReading>()
  for (const reading of [...current, ...updates]) {
    if (Date.parse(reading.recorded_at) >= sinceTimestamp) readingsById.set(reading.id, reading)
  }
  return [...readingsById.values()].sort(
    (a, b) => Date.parse(a.recorded_at) - Date.parse(b.recorded_at) || a.id.localeCompare(b.id),
  )
}
