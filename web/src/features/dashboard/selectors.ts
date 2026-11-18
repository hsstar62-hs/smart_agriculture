import type { Metric, SensorReading } from './types'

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
): Array<{ recordedAt: string; value: number }> {
  return readings
    .filter((reading) => reading.metric === metric && reading.quality !== 'invalid')
    .sort((a, b) => Date.parse(a.recorded_at) - Date.parse(b.recorded_at))
    .map(({ recorded_at, value }) => ({
      recordedAt: recorded_at,
      value,
    }))
}
