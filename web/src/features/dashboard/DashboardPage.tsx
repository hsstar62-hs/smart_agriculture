import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { ArrowRight, Cpu, RefreshCw, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router-dom'
import { AlarmList } from '../../components/AlarmList'
import { AsyncState } from '../../components/AsyncState'
import { DeviceTable } from '../../components/DeviceTable'
import { MetricGrid } from '../../components/MetricGrid'
import { TrendPanel } from '../../components/TrendPanel'
import { GreenhousePlan } from './GreenhousePlan'
import { listGreenhouses } from './api'
import { selectLatestReadings } from './selectors'
import type { Alarm, DashboardSnapshot, GreenhouseSummary, Metric, TimeRangeHours } from './types'
import { useDashboard } from './useDashboard'
import './styles.css'

type DashboardMode = 'demo' | 'ops'

interface DashboardPageProps {
  mode: DashboardMode
  greenhouseId: string
  rangeHours?: TimeRangeHours
  greenhouses?: GreenhouseSummary[]
  onGreenhouseChange?: (greenhouseId: string) => void
  onRangeHoursChange?: (rangeHours: TimeRangeHours) => void
  onAlarmAction?: (alarm: Alarm) => Promise<void>
}

function DashboardMasthead() {
  return (
    <div className="dashboard-masthead">
      <Link aria-label="运城番茄智慧农业监测首页" className="brand-lockup" to="/demo">
        <span aria-hidden="true" className="brand-mark">
          Y
        </span>
        <span>
          <strong>运城番茄监测</strong>
          <small>智慧农业 · 环境看板</small>
        </span>
      </Link>
      <nav aria-label="页面导航" className="page-nav">
        <Link aria-current="page" to="/demo">
          演示大屏
        </Link>
        <Link to="/ops/login">运维登录</Link>
      </nav>
    </div>
  )
}

function DashboardFrame({ mode, children }: { mode: DashboardMode; children: ReactNode }) {
  if (mode === 'ops') {
    return (
      <section aria-label="运维总览内容" className="dashboard-page dashboard-page-embedded">
        {children}
      </section>
    )
  }

  return (
    <main className="dashboard-page">
      <DashboardMasthead />
      {children}
    </main>
  )
}

function formatTimestamp(value: string | null) {
  if (!value) return '暂无读数'
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(value))
}

function OpsOverviewSummary({ snapshot }: { snapshot: DashboardSnapshot }) {
  const online = snapshot.devices.filter(({ status }) => status === 'online').length
  const offline = snapshot.devices.filter(({ status }) => status === 'offline').length
  const maintenance = snapshot.devices.filter(({ status }) => status === 'maintenance').length
  const unresolved = snapshot.alarms.filter(({ status }) => status !== 'resolved').length

  return (
    <section aria-label="现场运行概况" className="ops-overview-summary">
      <div className="ops-summary-stat">
        <span>在线设备</span>
        <strong aria-label="在线设备数量">{online}</strong>
      </div>
      <div className="ops-summary-stat">
        <span>离线设备</span>
        <strong aria-label="离线设备数量">{offline}</strong>
      </div>
      <div className="ops-summary-stat">
        <span>维护设备</span>
        <strong aria-label="维护设备数量">{maintenance}</strong>
      </div>
      <div className="ops-summary-stat ops-summary-alerts">
        <span>待处理告警</span>
        <strong aria-label="待处理告警数量">{unresolved}</strong>
      </div>
      <div className="ops-summary-links">
        <Link to="/ops/devices">
          <Cpu aria-hidden="true" size={16} />
          <span>设备台账</span>
          <ArrowRight aria-hidden="true" size={14} />
        </Link>
        <Link to="/ops/alarms">
          <TriangleAlert aria-hidden="true" size={16} />
          <span>告警处置</span>
          <ArrowRight aria-hidden="true" size={14} />
        </Link>
      </div>
    </section>
  )
}

export function DashboardPage({
  mode,
  greenhouseId,
  rangeHours: selectedRange,
  greenhouses,
  onGreenhouseChange,
  onRangeHoursChange,
  onAlarmAction,
}: DashboardPageProps) {
  const [localRange, setLocalRange] = useState<TimeRangeHours>(24)
  const [metric, setMetric] = useState<Metric>('air_temperature')
  const rangeHours = selectedRange ?? localRange
  const changeRange = onRangeHoursChange ?? setLocalRange
  const { snapshot, error, isLoading, refresh } = useDashboard(greenhouseId, rangeHours)

  const latest = useMemo(() => selectLatestReadings(snapshot?.readings ?? []), [snapshot?.readings])
  const newestReadingAt = useMemo(() => {
    const timestamps = Object.values(latest).map((reading) => reading.recorded_at)
    return timestamps.length > 0
      ? timestamps.reduce((newest, value) =>
          Date.parse(value) > Date.parse(newest) ? value : newest,
        )
      : null
  }, [latest])
  const readingIsStale =
    snapshot !== null &&
    newestReadingAt !== null &&
    Date.parse(snapshot.fetchedAt) - Date.parse(newestReadingAt) > 2 * 60 * 60 * 1000

  if (!snapshot) {
    return (
      <DashboardFrame mode={mode}>
        <section className="dashboard-content">
          {isLoading ? (
            <AsyncState kind="loading" />
          ) : (
            <AsyncState kind="error" message={error?.message} onRetry={refresh} />
          )}
        </section>
      </DashboardFrame>
    )
  }

  const selectedGreenhouse = greenhouses?.find((candidate) => candidate.id === greenhouseId)
  const staleMessage = error
    ? `数据更新失败，继续显示上次成功的数据：${error.message}`
    : '最新有效读数超过 2 小时未更新，数据可能已过期'
  const handleAlarmAction = onAlarmAction
    ? async (alarm: Alarm) => {
        await onAlarmAction(alarm)
        refresh()
      }
    : undefined

  return (
    <DashboardFrame mode={mode}>
      <div className="dashboard-content">
        <header className="dashboard-header">
          <div className="dashboard-title-block">
            <p className="eyebrow">
              {snapshot.greenhouse.province} · {snapshot.greenhouse.city} ·{' '}
              {snapshot.greenhouse.crop}
            </p>
            <h1>{snapshot.greenhouse.name}</h1>
            <span className={`mode-label mode-${mode}`}>
              {mode === 'demo' ? '模拟数据' : '运维值守'}
            </span>
          </div>
          <div className="dashboard-header-tools">
            {greenhouses && onGreenhouseChange && (
              <label className="greenhouse-select-label" htmlFor="greenhouse-select">
                温室
                <select
                  id="greenhouse-select"
                  onChange={(event) => onGreenhouseChange(event.target.value)}
                  value={greenhouseId}
                >
                  {greenhouses.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {selectedGreenhouse && !onGreenhouseChange && (
              <span className="greenhouse-name-compact">{selectedGreenhouse.name}</span>
            )}
            <div className="timestamp-stack">
              <span>最新采集</span>
              <strong>{formatTimestamp(newestReadingAt)}</strong>
            </div>
            <div className="timestamp-stack">
              <span>页面同步</span>
              <strong>{formatTimestamp(snapshot.fetchedAt)}</strong>
            </div>
            <button
              aria-label="立即刷新数据"
              className="icon-button refresh-button"
              onClick={refresh}
              title="立即刷新数据"
              type="button"
            >
              <RefreshCw aria-hidden="true" size={17} />
            </button>
          </div>
        </header>

        {error && <AsyncState kind="stale" message={staleMessage} onRetry={refresh} />}
        {!error && readingIsStale && (
          <AsyncState kind="stale" message={staleMessage} onRetry={refresh} />
        )}
        {snapshot.readings.length === 0 && <AsyncState kind="empty" />}

        {mode === 'ops' && <GreenhousePlan />}

        <MetricGrid isStale={readingIsStale} mode={mode} readings={snapshot.readings} />

        {mode === 'ops' && <OpsOverviewSummary snapshot={snapshot} />}

        <div className="dashboard-grid">
          <TrendPanel
            metric={metric}
            onMetricChange={setMetric}
            onRangeChange={changeRange}
            rangeHours={rangeHours}
            readings={snapshot.readings}
          />
          <DeviceTable devices={snapshot.devices} />
        </div>

        <AlarmList alarms={snapshot.alarms} mode={mode} onAlarmAction={handleAlarmAction} />
      </div>
    </DashboardFrame>
  )
}

export function DemoDashboardPage() {
  const [greenhouses, setGreenhouses] = useState<GreenhouseSummary[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true

    void listGreenhouses()
      .then((result) => {
        if (active) setGreenhouses(result)
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(loadError instanceof Error ? loadError : new Error('温室列表加载失败'))
        }
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [attempt])

  if (isLoading) {
    return (
      <main className="dashboard-page">
        <DashboardMasthead />
        <section className="dashboard-content">
          <AsyncState kind="loading" message="正在加载温室列表" />
        </section>
      </main>
    )
  }

  if (error) {
    return (
      <main className="dashboard-page">
        <DashboardMasthead />
        <section className="dashboard-content">
          <AsyncState
            kind="error"
            message={error.message}
            onRetry={() => {
              setIsLoading(true)
              setError(null)
              setAttempt((value) => value + 1)
            }}
          />
        </section>
      </main>
    )
  }

  const greenhouse = greenhouses[0]
  if (!greenhouse) {
    return (
      <main className="dashboard-page">
        <DashboardMasthead />
        <section className="dashboard-content">
          <AsyncState kind="empty" message="暂无可展示的演示温室" />
        </section>
      </main>
    )
  }

  return <DashboardPage greenhouseId={greenhouse.id} mode="demo" />
}
