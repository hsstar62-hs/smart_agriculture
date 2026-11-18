import { describe, expect, it } from 'vitest'
import { createSensorReading } from '../../test/factories'
import type { Metric, ReadingQuality } from './types'
import { selectLatestReadings, toTrendSeries } from './selectors'

const reading = (
  metric: Metric,
  value: number,
  recorded_at: string,
  quality: ReadingQuality = 'good',
) =>
  createSensorReading({
    metric,
    value,
    recorded_at,
    received_at: recorded_at,
    quality,
  })

const readings = [
  reading('air_temperature', 21.5, '2026-11-12T09:00:00Z'),
  reading('soil_moisture', 36, '2026-11-12T10:00:00Z'),
  reading('air_humidity', 67, '2026-11-12T09:00:00Z'),
  reading('light_intensity', 8200, '2026-11-12T09:00:00Z'),
  reading('air_temperature', 22.1, '2026-11-12T10:00:00Z'),
  reading('air_humidity', 65, '2026-11-12T10:00:00Z'),
  reading('light_intensity', 9100, '2026-11-12T10:00:00Z'),
  reading('soil_moisture', 35, '2026-11-12T09:00:00Z'),
  reading('air_temperature', 99, '2026-11-12T11:00:00Z', 'invalid'),
]

describe('dashboard selectors', () => {
  it('selects the newest valid reading for each metric', () => {
    const latest = selectLatestReadings(readings)

    expect(latest.air_temperature?.value).toBe(22.1)
    expect(latest.air_humidity?.value).toBe(65)
    expect(latest.soil_moisture?.value).toBe(36)
    expect(latest.light_intensity?.value).toBe(9100)
  })

  it('returns chart points in ascending time order and ignores invalid readings', () => {
    expect(toTrendSeries(readings, 'air_temperature')).toEqual([
      { recordedAt: '2026-11-12T09:00:00Z', value: 21.5 },
      { recordedAt: '2026-11-12T10:00:00Z', value: 22.1 },
    ])
  })

  it('returns empty results for empty input and missing metrics', () => {
    expect(selectLatestReadings([])).toEqual({})
    expect(toTrendSeries([], 'air_temperature')).toEqual([])
    expect(toTrendSeries(readings, 'soil_moisture')).toHaveLength(2)
    expect(
      toTrendSeries(
        readings.filter(({ metric }) => metric !== 'light_intensity'),
        'light_intensity',
      ),
    ).toEqual([])
  })
})
