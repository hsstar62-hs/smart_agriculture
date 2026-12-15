<template>
  <section aria-labelledby="trend-heading" class="data-panel trend-panel">
    <div class="section-heading trend-heading-row">
      <div>
        <h2 id="trend-heading">环境趋势</h2>
        <p class="section-caption">{{ dataCaption }}</p>
        <p v-if="error && series.length > 0" class="trend-refresh-error" role="status">
          刷新失败，仍显示上次有效曲线：{{ error }}
        </p>
      </div>
      <div class="trend-controls">
        <label class="visually-hidden" for="trend-metric">趋势指标</label>
        <select id="trend-metric" :value="metric" @change="changeMetric">
          <option v-for="option in metricOptions" :key="option.value" :value="option.value">
            {{ option.label }}
          </option>
        </select>
        <div aria-label="趋势时间范围" class="segmented-control" role="group">
          <button
            v-for="hours in ranges"
            :key="hours"
            type="button"
            :aria-pressed="rangeHours === hours"
            @click="$emit('range-change', hours)"
          >
            {{ hours }} 小时
          </button>
        </div>
      </div>
    </div>

    <figure
      aria-describedby="trend-accessible-summary"
      :aria-label="`${selected.label}趋势图`"
      class="trend-figure"
      role="img"
    >
      <div v-if="isLoading && series.length === 0" aria-live="polite" class="chart-empty">正在加载实际读数</div>
      <div v-else-if="error && series.length === 0" aria-live="assertive" class="chart-empty">{{ error }}</div>
      <div v-else-if="series.length === 0" class="chart-empty">暂无实际趋势读数</div>
      <div v-else ref="chartElement" aria-hidden="true" class="trend-chart" />
      <figcaption id="trend-accessible-summary" class="visually-hidden">
        {{ summaryText }}
      </figcaption>
    </figure>
    <p v-if="rendererFailed" role="alert">趋势图加载失败，请刷新页面重试。</p>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { ECharts, EChartsCoreOption } from 'echarts/core'
import { toTrendSeries } from '@/features/dashboard/selectors'
import type { Metric, SensorReading, TimeRangeHours } from '@/features/dashboard/types'

let init: typeof import('./trendRenderer').init | undefined
let disposed = false
const rendererFailed = ref(false)

const props = withDefaults(defineProps<{
  readings: SensorReading[]
  metric: Metric
  rangeHours: TimeRangeHours
  isLoading?: boolean
  error?: string | null
  animated?: boolean
  areaFill?: boolean
  aggregationMinutes?: number
}>(), {
  isLoading: false,
  error: null,
  animated: false,
  areaFill: false,
  aggregationMinutes: 0,
})

const emit = defineEmits<{
  'metric-change': [metric: Metric]
  'range-change': [range: TimeRangeHours]
}>()

const metricOptions = [
  {
    value: 'air_temperature',
    label: '空气温度',
    unit: '°C',
    colorVariable: '--ops-chart-temperature',
    fallbackColor: '#cf654b',
  },
  {
    value: 'air_humidity',
    label: '空气湿度',
    unit: '%',
    colorVariable: '--ops-chart-humidity',
    fallbackColor: '#397f9e',
  },
  {
    value: 'soil_moisture',
    label: '土壤湿度',
    unit: '%',
    colorVariable: '--ops-chart-soil',
    fallbackColor: '#43875d',
  },
  {
    value: 'light_intensity',
    label: '光照强度',
    unit: 'lx',
    colorVariable: '--ops-chart-light',
    fallbackColor: '#a88229',
  },
] as const satisfies ReadonlyArray<{
  value: Metric
  label: string
  unit: string
  colorVariable: string
  fallbackColor: string
}>

const ranges = [6, 24] as const satisfies readonly TimeRangeHours[]
const chartElement = ref<HTMLDivElement>()
const series = computed(() =>
  toTrendSeries(props.readings, props.metric, props.aggregationMinutes),
)
let chart: ECharts | null = null
let resizeObserver: ResizeObserver | null = null
let themeObserver: MutationObserver | null = null

const selected = computed(() => metricOptions.find((option) => option.value === props.metric)!)
const rawSampleCount = computed(() => series.value.reduce((count, point) => count + point.sampleCount, 0))
const dataCaption = computed(() =>
  props.isLoading
    ? `近 ${props.rangeHours} 小时 · 正在读取数据库实测数据`
    : props.error
      ? series.value.length > 0
        ? `近 ${props.rangeHours} 小时 · 刷新失败，保留上次曲线`
        : `近 ${props.rangeHours} 小时 · 趋势数据暂不可用`
      : props.aggregationMinutes > 0
        ? `近 ${props.rangeHours} 小时 · ${props.aggregationMinutes} 分钟窗口中位数`
        : `近 ${props.rangeHours} 小时 · ${rawSampleCount.value} 条有效实测 · 不插值`,
)

function formatTime(value: string | number) {
  const date = new Date(value)
  return date.toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
}

const summaryText = computed(() =>
  series.value.length === 0
    ? `近 ${props.rangeHours} 小时暂无有效趋势读数。`
    : [
        `${selected.value.label}近 ${props.rangeHours} 小时共 ${rawSampleCount.value} 条有效读数。`,
        `首条 ${formatTime(series.value[0]!.recordedAt)} ${series.value[0]!.value} ${selected.value.unit}。`,
        series.value.length > 1
          ? `最新 ${formatTime(series.value.at(-1)!.recordedAt)} ${series.value.at(-1)!.value} ${selected.value.unit}。`
          : '',
        props.aggregationMinutes > 0
          ? `折线按 ${props.aggregationMinutes} 分钟窗口中位数展示，悬浮可查看区间内数量及原始范围；不插值。`
          : '仅显示实际读数，不插值。',
      ]
        .filter(Boolean)
        .join(' '),
)

function cssColor(variable: string, fallback: string) {
  return chartElement.value
    ? getComputedStyle(chartElement.value).getPropertyValue(variable).trim() || fallback
    : fallback
}

function rgba(color: string, alpha: number) {
  const match = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(color)
  if (!match) return color
  const [, red, green, blue] = match
  return `rgba(${Number.parseInt(red!, 16)}, ${Number.parseInt(green!, 16)}, ${Number.parseInt(blue!, 16)}, ${alpha})`
}

function buildOption(): EChartsCoreOption {
  const option = selected.value
  const hasOneSamplingTime = new Set(series.value.map(({ recordedAt }) => recordedAt)).size === 1
  const color = cssColor(option.colorVariable, option.fallbackColor)
  const isOpsOverview = Boolean(chartElement.value?.closest('.ops-shell-overview'))
  const reduceMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches

  return {
    animation: props.animated && !reduceMotion,
    animationDuration: props.animated ? 320 : 0,
    animationDurationUpdate: props.animated ? 280 : 0,
    animationEasingUpdate: 'cubicOut',
    grid: { top: 12, right: 16, bottom: 8, left: 52 },
    tooltip: {
      trigger: 'axis',
      formatter: (rawParams: unknown) => {
        const firstParam = Array.isArray(rawParams) ? rawParams[0] : rawParams
        if (typeof firstParam !== 'object' || firstParam === null || !('data' in firstParam)) {
          return ''
        }
        const data = (firstParam as { data?: unknown }).data
        if (!Array.isArray(data) || data.length < 5) return ''
        const [timestamp, value, sampleCount, minimum, maximum] = data.map(Number)
        const aggregationLabel = props.aggregationMinutes > 0
          ? `${props.aggregationMinutes} 分钟中位数`
          : '实测值'
        return [
          formatTime(timestamp!),
          `${option.label} ${aggregationLabel}：${value} ${option.unit}`,
          `${sampleCount} 条实测（${minimum}–${maximum} ${option.unit}）`,
        ].join('<br/>')
      },
      ...(isOpsOverview ? {
        className: 'ops-overview-chart-tooltip',
        backgroundColor: cssColor('--ops-chart-tooltip-bg', '#ffffff'),
        borderColor: cssColor('--ops-chart-tooltip-border', '#e6eaeb'),
        borderWidth: 1,
        borderRadius: 10,
        padding: [9, 12],
        textStyle: { color: cssColor('--ops-chart-tooltip-text', '#26382b') },
        extraCssText: 'backdrop-filter: blur(10px); box-shadow: 0 8px 24px rgba(12, 35, 21, 0.16);',
        axisPointer: { lineStyle: { color: cssColor('--ops-chart-axis', '#cdd5ce') } },
      } : {}),
      valueFormatter: (value: unknown) => `${String(value)} ${option.unit}`,
    },
    xAxis: {
      type: 'time',
      min: Date.now() - props.rangeHours * 60 * 60 * 1000,
      max: Date.now(),
      maxInterval: (props.rangeHours === 6 ? 30 * 60 : 2 * 60 * 60) * 1000,
      axisLine: { lineStyle: { color: cssColor('--ops-chart-axis', '#cdd5ce') } },
      axisTick: { show: false },
      axisLabel: {
        color: cssColor('--ops-chart-label', '#738078'),
        fontSize: 11,
        interval: 1,
        hideOverlap: true,
        formatter: (value: string | number) => formatTime(value),
      },
      splitLine: { show: false },
    },
    yAxis: {
      type: 'value',
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: cssColor('--ops-chart-label', '#738078'), fontSize: 11 },
      splitLine: {
        lineStyle: { color: cssColor('--ops-chart-grid', '#e7ece7'), type: 'dashed' },
      },
    },
    series: [
      {
        id: 'environment-trend',
        type: 'line',
        data: series.value.map(({ recordedAt, value, sampleCount, min, max }) => [
          Date.parse(recordedAt),
          value,
          sampleCount,
          min,
          max,
        ]),
        showSymbol: hasOneSamplingTime,
        symbolSize: hasOneSamplingTime ? 6 : 0,
        smooth: false,
        lineStyle: { color, width: 2.5 },
        itemStyle: { color },
        areaStyle: props.areaFill ? {
          color: {
            type: 'linear',
            x: 0,
            y: 0,
            x2: 0,
            y2: 1,
            colorStops: [
              { offset: 0, color: rgba(color, isOpsOverview ? 0.19 : 0.16) },
              { offset: 1, color: rgba(color, 0) },
            ],
          },
        } : undefined,
      },
    ],
  }
}

function disposeChart() {
  chart?.dispose()
  chart = null
}

function updateChart() {
  if (series.value.length === 0) {
    disposeChart()
    return
  }
  if (!chartElement.value) return
  if (!init || disposed) return
  if (!chart) chart = init(chartElement.value)
  chart.setOption(buildOption(), { notMerge: false, replaceMerge: ['series'] })
}

function resizeChart() {
  chart?.resize()
}

function observeChartElement(element: HTMLDivElement | undefined) {
  resizeObserver?.disconnect()
  resizeObserver = null
  if (element && typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(resizeChart)
    resizeObserver.observe(element)
  }
}

function changeMetric(event: Event) {
  emit('metric-change', (event.target as HTMLSelectElement).value as Metric)
}

watch(() => [props.metric, props.rangeHours, props.readings] as const, updateChart, { flush: 'post' })
watch(
  chartElement,
  (element) => {
    if (chart && chart.getDom() !== element) disposeChart()
    observeChartElement(element)
    updateChart()
  },
  { flush: 'post' },
)

onMounted(() => {
  void import('./trendRenderer').then(renderer => {
    if (disposed) return
    init = renderer.init
    updateChart()
  }).catch(() => {
    if (!disposed) rendererFailed.value = true
  })
  observeChartElement(chartElement.value)
  const opsShell = document.querySelector('.ops-shell-overview')
  if (opsShell && typeof MutationObserver !== 'undefined') {
    themeObserver = new MutationObserver(updateChart)
    themeObserver.observe(opsShell, { attributes: true, attributeFilter: ['data-ops-theme'] })
  }
  window.addEventListener('resize', resizeChart)
})

onBeforeUnmount(() => {
  disposed = true
  resizeObserver?.disconnect()
  resizeObserver = null
  themeObserver?.disconnect()
  themeObserver = null
  window.removeEventListener('resize', resizeChart)
  disposeChart()
})
</script>

<style scoped>
.trend-chart {
  width: 100%;
  height: 100%;
}
</style>
