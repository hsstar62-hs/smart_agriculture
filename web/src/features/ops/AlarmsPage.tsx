import { useCallback, useMemo, useState } from 'react'
import { AlarmList } from '../../components/AlarmList'
import { AsyncState } from '../../components/AsyncState'
import { acknowledgeAlarm, resolveAlarm } from '../dashboard/api'
import { useDashboard } from '../dashboard/useDashboard'
import type { Alarm } from '../dashboard/types'
import { useOpsWorkspace } from './OpsWorkspaceContext'
import { filterAlarms, type AlarmSeverityFilter, type AlarmStatusFilter } from './alarmSelectors'

export function AlarmsPage() {
  const { greenhouseId, isLoading, error, retry } = useOpsWorkspace()

  if (isLoading) {
    return <AsyncState kind="loading" message="正在加载温室告警" />
  }
  if (error) {
    return <AsyncState kind="error" message={error.message} onRetry={retry} />
  }
  if (!greenhouseId) {
    return <AsyncState kind="empty" message="暂无可管理温室" />
  }

  return <AlarmOperations greenhouseId={greenhouseId} />
}

function AlarmOperations({ greenhouseId }: { greenhouseId: string }) {
  const { snapshot, error, isLoading, refresh } = useDashboard(greenhouseId, 24)
  const [status, setStatus] = useState<AlarmStatusFilter>('all')
  const [severity, setSeverity] = useState<AlarmSeverityFilter>('all')
  const alarms = useMemo(
    () => filterAlarms(snapshot?.alarms ?? [], { status, severity }),
    [snapshot?.alarms, status, severity],
  )
  const handleAlarmAction = useCallback(
    async (alarm: Alarm) => {
      if (alarm.status === 'open') await acknowledgeAlarm(alarm.id)
      else if (alarm.status === 'acknowledged') await resolveAlarm(alarm.id)
      refresh()
    },
    [refresh],
  )

  if (!snapshot) {
    return isLoading ? (
      <AsyncState kind="loading" message="正在加载告警记录" />
    ) : (
      <AsyncState kind="error" message={error?.message} onRetry={refresh} />
    )
  }

  const deviceNames = Object.fromEntries(
    snapshot.devices.map((device) => [device.id, `${device.name} · ${device.code}`]),
  )

  return (
    <section aria-label="告警管理" className="ops-data-page">
      {error && (
        <AsyncState
          kind="stale"
          message={`告警数据更新失败，继续显示上次成功的数据：${error.message}`}
          onRetry={refresh}
        />
      )}
      <div className="ops-list-toolbar">
        <div className="ops-list-heading">
          <h2>告警处置</h2>
          <span>
            {alarms.length} / {snapshot.alarms.length} 条
          </span>
        </div>
        <div className="ops-list-filters">
          <label className="ops-filter-field">
            <span>状态</span>
            <select
              aria-label="告警状态"
              onChange={(event) => setStatus(event.target.value as AlarmStatusFilter)}
              value={status}
            >
              <option value="all">全部状态</option>
              <option value="open">待确认</option>
              <option value="acknowledged">处理中</option>
              <option value="resolved">已处理</option>
            </select>
          </label>
          <label className="ops-filter-field">
            <span>严重程度</span>
            <select
              aria-label="告警严重程度"
              onChange={(event) => setSeverity(event.target.value as AlarmSeverityFilter)}
              value={severity}
            >
              <option value="all">全部级别</option>
              <option value="info">提示</option>
              <option value="warning">预警</option>
              <option value="critical">严重</option>
            </select>
          </label>
        </div>
      </div>
      {alarms.length === 0 ? (
        <div className="ops-empty-state" role="status">
          没有匹配的告警
        </div>
      ) : (
        <AlarmList
          alarms={alarms}
          deviceNames={deviceNames}
          mode="ops"
          onAlarmAction={handleAlarmAction}
        />
      )}
    </section>
  )
}
