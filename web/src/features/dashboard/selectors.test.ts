import { describe, expect, it } from 'vitest'
import { createSensorReading } from '../../test/factories'
import type { Metric, ReadingQuality } from './types'
import { mergeTrendReadings, selectLatestReadings, toTrendSeries } from './selectors'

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
      {
        recordedAt: '2026-11-12T09:00:00Z',
        value: 21.5,
        sampleCount: 1,
        min: 21.5,
        max: 21.5,
      },
      {
        recordedAt: '2026-11-12T10:00:00Z',
        value: 22.1,
        sampleCount: 1,
        min: 22.1,
        max: 22.1,
      },
    ])
  })

  it('coalesces valid readings with the same exact timestamp into a median point', () => {
    expect(
      toTrendSeries(
        [
          reading('air_temperature', 22, '2026-11-12T09:00:00Z'),
          reading('air_temperature', 80, '2026-11-12T09:00:00Z'),
          reading('air_temperature', 99, '2026-11-12T09:00:00Z', 'invalid'),
          reading('air_humidity', 60, '2026-11-12T09:00:00Z'),
        ],
        'air_temperature',
      ),
    ).toEqual([
      {
        recordedAt: '2026-11-12T09:00:00Z',
        value: 51,
        sampleCount: 2,
        min: 22,
        max: 80,
      },
    ])
  })

  it('aggregates readings into five-minute medians and preserves the raw range', () => {
    const points = toTrendSeries(
      [
        reading('air_temperature', 21, '2026-11-12T09:00:01Z'),
        reading('air_temperature', 80, '2026-11-12T09:01:00Z'),
        reading('air_temperature', 23, '2026-11-12T09:04:59Z'),
        reading('air_temperature', 30, '2026-11-12T09:05:00Z'),
        reading('air_temperature', 31, '2026-11-12T09:07:00Z'),
        reading('air_temperature', 99, '2026-11-12T09:06:00Z', 'invalid'),
      ],
      'air_temperature',
      5,
    )

    expect(points).toEqual([
      {
        recordedAt: '2026-11-12T09:00:00.000Z',
        value: 23,
        sampleCount: 3,
        min: 21,
        max: 80,
      },
      {
        recordedAt: '2026-11-12T09:05:00.000Z',
        value: 30.5,
        sampleCount: 2,
        min: 30,
        max: 31,
      },
    ])
  })

  it('merges overlapping trend refreshes by id and trims readings outside the selected range', () => {
    const earlier = { ...reading('air_temperature', 21, '2026-11-12T09:00:00Z'), id: 'earlier' }
    const overlap = { ...reading('air_temperature', 22, '2026-11-12T09:05:00Z'), id: 'overlap' }
    const later = { ...overlap, value: 23 }
    const newest = {
      ...reading('air_temperature', 24, '2026-11-12T09:10:00Z'),
      id: 'newest',
    }

    expect(
      mergeTrendReadings([earlier, overlap], [later, newest], '2026-11-12T09:04:00Z'),
    ).toEqual([later, newest])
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
