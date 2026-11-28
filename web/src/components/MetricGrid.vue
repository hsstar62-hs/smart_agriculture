<template>
  <section
    aria-labelledby="metrics-heading"
    class="metrics-section"
    :class="{ 'metrics-section-ops': mode === 'ops' }"
  >
    <div class="section-heading">
      <h2 id="metrics-heading">当前环境指标</h2>
      <span class="section-caption">最新有效读数</span>
    </div>

    <div class="metrics-grid" :class="{ 'metrics-grid-ops': mode === 'ops' }">
      <article
        v-for="metric in metricDefinitions"
        :key="metric.key"
        :aria-label="`${metric.label}当前值`"
        class="metric-card"
        :class="[
          `metric-card-${metric.tone}`,
          mode === 'ops' ? `is-${statusFor(metric.key).tone}` : '',
        ]"
      >
        <div class="metric-card-top">
          <span>{{ metric.label }}</span>
          <component :is="metric.icon" aria-hidden="true" class="dashboard-icon" />
        </div>
        <div class="metric-card-value">
          <strong>{{ valueFor(metric.key) }}</strong>
          <span>{{ latest[metric.key]?.unit ?? metric.unit }}</span>
        </div>
        <div v-if="mode === 'ops'" class="metric-card-operating-state">
          <span class="metric-card-status" :class="`is-${statusFor(metric.key).tone}`">
            <span aria-hidden="true" />{{ statusFor(metric.key).label }}
          </span>
          <span v-if="comparisonFor(metric.key)" class="metric-card-change">
            较上一条 {{ comparisonFor(metric.key)?.label }}
          </span>
          <span v-else class="metric-card-no-comparison">暂无历史对比</span>
          <svg
            v-if="trendPointsFor(metric.key)"
            aria-hidden="true"
            class="metric-card-trend"
            viewBox="0 0 72 24"
            preserveAspectRatio="none"
          >
            <polyline :points="trendPointsFor(metric.key)" />
          </svg>
        </div>
        <div class="metric-card-meta">
          <template v-if="latest[metric.key]">
            <span class="metric-card-quality">
              <span
                aria-hidden="true"
                class="quality-mark"
                :class="`quality-${latest[metric.key]?.quality}`"
              />
              <span>
                {{ isStale ? '数据已过期' : qualityLabel(latest[metric.key]?.quality) }}
              </span>
            </span>
            <span class="metric-source">{{ sourceLabel(latest[metric.key]!) }}</span>
            <time :datetime="latest[metric.key]?.recorded_at">
              {{ timeLabel(latest[metric.key]!.recorded_at) }}
            </time>
          </template>
          <span v-else>暂无读数</span>
        </div>
      </article>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Crop, Drizzling, Odometer, Sunny } from '@element-plus/icons-vue'
import { selectLatestReadings, toTrendSeries } from '@/features/dashboard/selectors'
import type { Alarm, Metric, SensorReading } from '@/features/dashboard/types'

const props = withDefaults(defineProps<{
  readings: SensorReading[]
  isStale: boolean
  mode: 'demo' | 'ops'
  alarms?: Alarm[]
}>(), { alarms: () => [] })

const metricDefinitions = [
  { key: 'air_temperature', label: '空气温度', unit: '°C', tone: 'coral', icon: Odometer },
  { key: 'air_humidity', label: '空气湿度', unit: '%', tone: 'blue', icon: Drizzling },
  { key: 'soil_moisture', label: '土壤湿度', unit: '%', tone: 'green', icon: Crop },
  { key: 'light_intensity', label: '光照强度', unit: 'lx', tone: 'gold', icon: Sunny },
] as const satisfies ReadonlyArray<{
  key: Metric
  label: string
  unit: string
  tone: string
  icon: object
}>

const latest = computed(() => selectLatestReadings(props.readings))
const activeAlarms = computed(() => props.alarms.filter(({ status }) => status !== 'resolved'))

function comparisonFor(metric: Metric) {
  const series = toTrendSeries(props.readings, metric)
  if (series.length < 2) return null
  const current = series.at(-1)!
  const previous = series.at(-2)!
  const difference = current.value - previous.value
  const sign = difference > 0 ? '+' : ''
  const label = `${sign}${new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 }).format(difference)} ${latest.value[metric]?.unit ?? ''}`.trim()
  return { difference, label }
}

function trendPointsFor(metric: Metric) {
  const values = toTrendSeries(props.readings, metric).slice(-8).map(({ value }) => value)
  if (props.mode !== 'ops' || values.length < 2) return ''
  const minimum = Math.min(...values)
  const maximum = Math.max(...values)
  const spread = maximum - minimum || 1
  return values
    .map((value, index) => {
      const x = (index / (values.length - 1)) * 72
      const y = 20 - ((value - minimum) / spread) * 16
      return `${x},${y}`
    })
    .join(' ')
}

function statusFor(metric: Metric) {
  const severityRank = { critical: 3, warning: 2, info: 1 } as const
  const alarm = activeAlarms.value
    .filter(({ metric: alarmMetric }) => alarmMetric === metric)
    .sort((a, b) => severityRank[b.severity] - severityRank[a.severity])[0]

  if (!latest.value[metric]) return { label: '暂无数据', tone: 'neutral' }
  if (alarm?.severity === 'critical') return { label: '异常', tone: 'danger' }
  if (alarm?.severity === 'warning') return { label: '预警', tone: 'warning' }
  if (alarm?.severity === 'info') return { label: '提示', tone: 'info' }
  if (props.isStale) return { label: '数据过期', tone: 'warning' }
  if (latest.value[metric]?.quality === 'suspect') return { label: '需核查', tone: 'warning' }
  return { label: '正常', tone: 'success' }
}

function valueFor(metric: Metric) {
  const reading = latest.value[metric]
  if (!reading) return '—'
  return new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 }).format(reading.value)
}

function qualityLabel(quality: SensorReading['quality'] | undefined) {
  return quality === 'suspect' ? '质量需核查' : '质量正常'
}

function sourceLabel(reading: SensorReading) {
  if (props.mode === 'demo' || reading.ingest_source === 'seed') return '模拟数据'
  if (reading.ingest_source === 'mqtt') return 'MQTT采集'
  if (reading.ingest_source === 'simulated') return '模拟数据'
  return '来源未标记'
}

function timeLabel(value: string) {
  return new Date(value).toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
}
</script>
