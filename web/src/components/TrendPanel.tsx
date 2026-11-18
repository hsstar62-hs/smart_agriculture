import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { toTrendSeries } from '../features/dashboard/selectors'
import type { Metric, SensorReading, TimeRangeHours } from '../features/dashboard/types'

const metricOptions: Array<{
  value: Metric
  label: string
  unit: string
  color: string
}> = [
  { value: 'air_temperature', label: '空气温度', unit: '°C', color: '#cf654b' },
  { value: 'air_humidity', label: '空气湿度', unit: '%', color: '#397f9e' },
  { value: 'soil_moisture', label: '土壤湿度', unit: '%', color: '#43875d' },
  { value: 'light_intensity', label: '光照强度', unit: 'lx', color: '#b18424' },
]

function formatTime(value: string) {
  return new Date(value).toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
}

export function TrendPanel({
  readings,
  metric,
  onMetricChange,
  rangeHours,
  onRangeChange,
}: {
  readings: SensorReading[]
  metric: Metric
  onMetricChange: (metric: Metric) => void
  rangeHours: TimeRangeHours
  onRangeChange: (range: TimeRangeHours) => void
}) {
  const selected = metricOptions.find((option) => option.value === metric)!
  const series = toTrendSeries(readings, metric)
  const summaryId = 'trend-accessible-summary'

  return (
    <section aria-labelledby="trend-heading" className="data-panel trend-panel">
      <div className="section-heading trend-heading-row">
        <div>
          <h2 id="trend-heading">环境趋势</h2>
          <p className="section-caption">按采集时间排序 · 无效读数不参与绘图</p>
        </div>
        <div className="trend-controls">
          <label className="visually-hidden" htmlFor="trend-metric">
            趋势指标
          </label>
          <select
            id="trend-metric"
            onChange={(event) => onMetricChange(event.target.value as Metric)}
            value={metric}
          >
            {metricOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <div aria-label="趋势时间范围" className="segmented-control" role="group">
            {[6, 24].map((hours) => (
              <button
                aria-pressed={rangeHours === hours}
                key={hours}
                onClick={() => onRangeChange(hours as TimeRangeHours)}
                type="button"
              >
                {hours} 小时
              </button>
            ))}
          </div>
        </div>
      </div>
      <figure
        aria-describedby={summaryId}
        aria-label={`${selected.label}趋势图`}
        className="trend-figure"
        role="img"
      >
        {series.length === 0 ? (
          <div className="chart-empty">暂无趋势数据</div>
        ) : (
          <ResponsiveContainer height={260} width="100%">
            <LineChart data={series} margin={{ top: 12, right: 16, bottom: 4, left: 0 }}>
              <CartesianGrid stroke="#e7ece7" strokeDasharray="3 5" vertical={false} />
              <XAxis
                axisLine={{ stroke: '#cdd5ce' }}
                dataKey="recordedAt"
                minTickGap={28}
                tick={{ fill: '#738078', fontSize: 11 }}
                tickFormatter={formatTime}
                tickLine={false}
              />
              <YAxis
                axisLine={false}
                tick={{ fill: '#738078', fontSize: 11 }}
                tickLine={false}
                width={52}
              />
              <Tooltip
                contentStyle={{
                  border: '1px solid #dce4dd',
                  borderRadius: 6,
                  fontSize: 12,
                }}
                formatter={(value) => [`${value} ${selected.unit}`, selected.label]}
                labelFormatter={(value) => formatTime(String(value))}
              />
              <Line
                activeDot={{ r: 4, strokeWidth: 0 }}
                dataKey="value"
                dot={false}
                isAnimationActive={false}
                stroke={selected.color}
                strokeWidth={2.5}
                type="monotone"
              />
            </LineChart>
          </ResponsiveContainer>
        )}
        <figcaption className="visually-hidden" id={summaryId}>
          {series.length === 0
            ? '暂无趋势数据'
            : series
                .map(
                  ({ recordedAt, value }) => `${formatTime(recordedAt)} ${value} ${selected.unit}`,
                )
                .join('，')}
        </figcaption>
      </figure>
    </section>
  )
}
