import { useCallback, useState } from 'react'
import { AsyncState } from '../../components/AsyncState'
import { useOpsWorkspace } from '../ops/OpsWorkspaceContext'
import { DashboardPage } from './DashboardPage'
import { acknowledgeAlarm, resolveAlarm } from './api'
import type { Alarm, TimeRangeHours } from './types'

export function OpsDashboardPage() {
  const { greenhouses, greenhouseId, setGreenhouseId, isLoading, error, retry } = useOpsWorkspace()
  const [rangeHours, setRangeHours] = useState<TimeRangeHours>(24)

  const handleAlarmAction = useCallback(async (alarm: Alarm) => {
    if (alarm.status === 'open') {
      await acknowledgeAlarm(alarm.id)
    } else if (alarm.status === 'acknowledged') {
      await resolveAlarm(alarm.id)
    }
  }, [])

  if (isLoading) return <AsyncState kind="loading" message="正在加载运维温室" />
  if (error) {
    return <AsyncState kind="error" message={error.message} onRetry={retry} />
  }
  if (!greenhouseId) {
    return <AsyncState kind="empty" message="暂无可运维温室" />
  }

  return (
    <DashboardPage
      greenhouseId={greenhouseId}
      greenhouses={greenhouses}
      mode="ops"
      onAlarmAction={handleAlarmAction}
      onGreenhouseChange={setGreenhouseId}
      onRangeHoursChange={setRangeHours}
      rangeHours={rangeHours}
    />
  )
}
