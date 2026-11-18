import { Check, CircleCheck } from 'lucide-react'
import { useState } from 'react'
import type { Alarm } from '../features/dashboard/types'

const severityLabels: Record<Alarm['severity'], string> = {
  info: '提示',
  warning: '预警',
  critical: '严重',
}

const statusLabels: Record<Alarm['status'], string> = {
  open: '待确认',
  acknowledged: '处理中',
  resolved: '已处理',
}

function formatOpenedAt(value: string) {
  return new Date(value).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
}

export function AlarmList({
  alarms,
  mode,
  onAlarmAction,
  deviceNames,
}: {
  alarms: Alarm[]
  mode: 'demo' | 'ops'
  onAlarmAction?: (alarm: Alarm) => Promise<void>
  deviceNames?: Record<string, string>
}) {
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})

  async function handleAction(alarm: Alarm) {
    if (!onAlarmAction) return
    setPendingId(alarm.id)
    setErrors((current) => ({ ...current, [alarm.id]: '' }))
    try {
      await onAlarmAction(alarm)
    } catch (error) {
      setErrors((current) => ({
        ...current,
        [alarm.id]: error instanceof Error ? error.message : '告警操作失败',
      }))
    } finally {
      setPendingId(null)
    }
  }

  return (
    <section aria-labelledby="alarms-heading" className="data-panel alarm-panel">
      <div className="section-heading">
        <h2 id="alarms-heading">告警记录</h2>
        <span className="section-caption">{alarms.length} 条</span>
      </div>
      {alarms.length === 0 ? (
        <div className="panel-empty">暂无告警记录</div>
      ) : (
        <div className="alarm-list">
          {alarms.map((alarm) => {
            const actionLabel =
              alarm.status === 'open'
                ? '确认告警'
                : alarm.status === 'acknowledged'
                  ? '处理完成'
                  : null

            return (
              <article className="alarm-row" key={alarm.id}>
                <span className={`severity-mark severity-${alarm.severity}`}>
                  {severityLabels[alarm.severity]}
                </span>
                <div className="alarm-main">
                  <div className="alarm-title-line">
                    <h3>{alarm.title}</h3>
                    <span className={`alarm-status alarm-status-${alarm.status}`}>
                      {statusLabels[alarm.status]}
                    </span>
                  </div>
                  <p>{alarm.details}</p>
                  {deviceNames && (
                    <p className="alarm-device-name">
                      {alarm.device_id
                        ? (deviceNames[alarm.device_id] ?? '设备未登记')
                        : '未关联设备'}
                    </p>
                  )}
                  <div className="alarm-meta">
                    <span>
                      {alarm.actual_value} / {alarm.threshold_value}
                    </span>
                    <time dateTime={alarm.opened_at}>{formatOpenedAt(alarm.opened_at)}</time>
                  </div>
                  {errors[alarm.id] && (
                    <p className="alarm-error" role="alert">
                      {errors[alarm.id]}
                    </p>
                  )}
                </div>
                {mode === 'ops' && actionLabel && onAlarmAction && (
                  <button
                    className="alarm-action"
                    disabled={pendingId === alarm.id}
                    onClick={() => void handleAction(alarm)}
                    type="button"
                  >
                    {alarm.status === 'open' ? (
                      <Check aria-hidden="true" size={16} />
                    ) : (
                      <CircleCheck aria-hidden="true" size={16} />
                    )}
                    {pendingId === alarm.id ? '处理中' : actionLabel}
                  </button>
                )}
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
