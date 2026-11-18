import { describe, expect, it } from 'vitest'
import { createAlarm } from '../../test/factories'
import { filterAlarms } from './alarmSelectors'

const newest = createAlarm({
  id: 'newest',
  severity: 'critical',
  status: 'open',
  opened_at: '2026-11-12T10:00:00Z',
})
const middle = createAlarm({
  id: 'middle',
  severity: 'warning',
  status: 'acknowledged',
  opened_at: '2026-11-12T09:00:00Z',
})
const oldest = createAlarm({
  id: 'oldest',
  severity: 'info',
  status: 'resolved',
  opened_at: '2026-11-12T08:00:00Z',
})
const alarms = [newest, middle, oldest]

describe('filterAlarms', () => {
  it('returns alarms in their input order when no filter is active', () => {
    expect(filterAlarms(alarms, { status: 'all', severity: 'all' })).toEqual(alarms)
  })

  it('filters every status including resolved', () => {
    expect(filterAlarms(alarms, { status: 'open', severity: 'all' })).toEqual([newest])
    expect(filterAlarms(alarms, { status: 'acknowledged', severity: 'all' })).toEqual([middle])
    expect(filterAlarms(alarms, { status: 'resolved', severity: 'all' })).toEqual([oldest])
  })

  it('filters every severity', () => {
    expect(filterAlarms(alarms, { status: 'all', severity: 'critical' })).toEqual([newest])
    expect(filterAlarms(alarms, { status: 'all', severity: 'warning' })).toEqual([middle])
    expect(filterAlarms(alarms, { status: 'all', severity: 'info' })).toEqual([oldest])
  })

  it('combines filters without changing newest-first order', () => {
    const result = filterAlarms([newest, middle, oldest], { status: 'all', severity: 'all' })
    expect(result.map(({ opened_at }) => Date.parse(opened_at))).toEqual(
      [...result.map(({ opened_at }) => Date.parse(opened_at))].sort((a, b) => b - a),
    )
    expect(filterAlarms(alarms, { status: 'open', severity: 'critical' })).toEqual([newest])
    expect(filterAlarms(alarms, { status: 'open', severity: 'info' })).toEqual([])
  })
})
