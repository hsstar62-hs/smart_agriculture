import { Droplets, Sprout, Sun, Thermometer } from 'lucide-react'
import { selectLatestReadings } from '../features/dashboard/selectors'
import type { Metric, SensorReading } from '../features/dashboard/types'

const metrics: Array<{
  key: Metric
  label: string
  unit: string
  tone: string
  Icon: typeof Thermometer
}> = [
  {
    key: 'air_temperature',
    label: '空气温度',
    unit: '°C',
    tone: 'coral',
    Icon: Thermometer,
  },
  {
    key: 'air_humidity',
    label: '空气湿度',
    unit: '%',
    tone: 'blue',
    Icon: Droplets,
  },
  {
    key: 'soil_moisture',
    label: '土壤湿度',
    unit: '%',
    tone: 'green',
    Icon: Sprout,
  },
  {
    key: 'light_intensity',
    label: '光照强度',
    unit: 'lx',
    tone: 'gold',
    Icon: Sun,
  },
]

function formatValue(value: number) {
  return new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 }).format(value)
}

export function MetricGrid({
  readings,
  isStale,
  mode,
}: {
  readings: SensorReading[]
  isStale: boolean
  mode: 'demo' | 'ops'
}) {
  const latest = selectLatestReadings(readings)

  return (
    <section aria-labelledby="metrics-heading" className="metrics-section">
      <div className="section-heading">
        <h2 id="metrics-heading">当前环境指标</h2>
        <span className="section-caption">最新有效读数</span>
      </div>
      <div className="metrics-grid">
        {metrics.map(({ key, label, unit, tone, Icon }) => {
          const reading = latest[key]

          return (
            <article
              aria-label={`${label}当前值`}
              className={`metric-card metric-card-${tone}`}
              key={key}
            >
              <div className="metric-card-top">
                <span>{label}</span>
                <Icon aria-hidden="true" size={18} />
              </div>
              <div className="metric-card-value">
                <strong>{reading ? formatValue(reading.value) : '—'}</strong>
                <span>{reading ? reading.unit : unit}</span>
              </div>
              <div className="metric-card-meta">
                {reading ? (
                  <>
                    <span className={`quality-mark quality-${reading.quality}`} />
                    <span>
                      {isStale ? '数据已过期' : reading.quality === 'suspect' ? '需核查' : '正常'}
                    </span>
                    <span className="metric-source">
                      {mode === 'demo'
                        ? '模拟数据'
                        : reading.ingest_source === 'seed'
                          ? '模拟数据'
                          : reading.ingest_source === 'mqtt'
                            ? 'MQTT采集'
                            : '来源未标记'}
                    </span>
                    <time dateTime={reading.recorded_at}>
                      {new Date(reading.recorded_at).toLocaleTimeString('zh-CN', {
                        hour: '2-digit',
                        minute: '2-digit',
                        hourCycle: 'h23',
                      })}
                    </time>
                  </>
                ) : (
                  <span>暂无读数</span>
                )}
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}
