import type { Alarm } from '../dashboard/types'

export type AlarmStatusFilter = 'all' | Alarm['status']
export type AlarmSeverityFilter = 'all' | Alarm['severity']

export interface AlarmFilters {
  status: AlarmStatusFilter
  severity: AlarmSeverityFilter
}

export function filterAlarms(alarms: Alarm[], filters: AlarmFilters): Alarm[] {
  return alarms.filter(
    (alarm) =>
      (filters.status === 'all' || alarm.status === filters.status) &&
      (filters.severity === 'all' || alarm.severity === filters.severity),
  )
}
