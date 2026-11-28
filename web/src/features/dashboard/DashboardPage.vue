<template>
  <component
    :is="mode === 'demo' ? 'main' : 'section'"
    class="dashboard-page"
    :class="{ 'dashboard-page-embedded': mode === 'ops' }"
    :aria-label="mode === 'ops' ? '运维总览内容' : undefined"
  >
    <DashboardMasthead v-if="mode === 'demo'" />

    <section class="dashboard-content" :class="{ 'dashboard-content-ops': mode === 'ops' }">
      <AsyncState
        v-if="!snapshot"
        :kind="isLoading ? 'loading' : 'error'"
        :message="error?.message"
        @retry="refresh"
      />

      <div v-else class="dashboard-content-body">
        <header class="dashboard-header" :class="{ 'dashboard-header-ops': mode === 'ops' }">
          <div class="dashboard-title-block">
            <p class="eyebrow">
              {{ snapshot.greenhouse.province }} · {{ snapshot.greenhouse.city }} ·
              {{ snapshot.greenhouse.crop }}
            </p>
            <h1>{{ snapshot.greenhouse.name }}</h1>
            <span class="mode-label" :class="`mode-${mode}`">
              {{ mode === 'demo' ? '模拟数据' : '模拟运行' }}
            </span>
          </div>
          <div class="dashboard-header-tools">
            <label
              v-if="greenhouses && onGreenhouseChange"
              class="greenhouse-select-label"
              for="greenhouse-select"
            >
              温室
              <select id="greenhouse-select" :value="greenhouseId" @change="changeGreenhouse">
                <option v-for="option in greenhouses" :key="option.id" :value="option.id">
                  {{ option.name }}
                </option>
              </select>
            </label>
            <span v-else-if="selectedGreenhouse" class="greenhouse-name-compact">{{
              selectedGreenhouse.name
            }}</span>

            <div class="timestamp-stack">
              <span>{{ mode === 'ops' ? '数据刷新' : '最新采集' }}</span>
              <strong>{{
                formatTimestamp(mode === 'ops' ? snapshot.fetchedAt : newestReadingAt)
              }}</strong>
            </div>
            <div v-if="mode === 'demo'" class="timestamp-stack">
              <span>页面同步</span>
              <strong>{{ formatTimestamp(snapshot.fetchedAt) }}</strong>
            </div>
            <button
              aria-label="立即刷新数据"
              class="icon-button refresh-button"
              title="立即刷新数据"
              type="button"
              @click="refresh"
            >
              <Refresh aria-hidden="true" class="dashboard-icon" />
            </button>
          </div>
        </header>

        <AsyncState v-if="error" kind="stale" :message="staleMessage" @retry="refresh" />
        <AsyncState
          v-else-if="readingIsStale"
          kind="stale"
          :message="staleMessage"
          @retry="refresh"
        />
        <AsyncState v-if="snapshot.readings.length === 0" kind="empty" />

        <MetricGrid :is-stale="readingIsStale" :mode="mode" :readings="snapshot.readings" />

        <section v-if="mode === 'ops'" aria-label="现场运行概况" class="ops-overview-summary">
          <div class="ops-summary-heading">
            <div>
              <h2>现场运行概况</h2>
              <p>设备、告警与数据上报状态</p>
            </div>
            <div class="ops-summary-links">
              <RouterLink to="/ops/devices">
                <Cpu aria-hidden="true" class="dashboard-icon dashboard-icon-small" />
                <span>设备台账</span>
                <ArrowRightBold aria-hidden="true" class="dashboard-icon dashboard-icon-tiny" />
              </RouterLink>
              <RouterLink to="/ops/alarms">
                <Warning aria-hidden="true" class="dashboard-icon dashboard-icon-small" />
                <span>告警处置</span>
                <ArrowRightBold aria-hidden="true" class="dashboard-icon dashboard-icon-tiny" />
              </RouterLink>
            </div>
          </div>
          <div class="ops-summary-grid">
            <article class="ops-summary-card ops-summary-device-card">
              <span class="ops-summary-card-label">在线设备（模拟）</span>
              <div class="ops-summary-card-value">
                <strong aria-label="在线设备数量">{{ deviceCounts.online }}</strong><span>台</span>
              </div>
              <div class="ops-summary-breakdown">
                <span
                  >离线 <strong aria-label="离线设备数量">{{ deviceCounts.offline }}</strong></span
                >
                <span
                  >维护
                  <strong aria-label="维护设备数量">{{ deviceCounts.maintenance }}</strong></span
                >
                <span
                  >未接入
                  <strong aria-label="未接入设备数量">{{ deviceCounts.unconnected }}</strong></span
                >
              </div>
            </article>
            <article class="ops-summary-card ops-summary-alert-card">
              <span class="ops-summary-card-label">待处置告警</span>
              <div class="ops-summary-card-value">
                <strong aria-label="待处理告警数量">{{ alarmCounts.unresolved }}</strong><span
                  >条</span
                >
              </div>
              <p>待确认 {{ alarmCounts.open }} · 处理中 {{ alarmCounts.acknowledged }}</p>
            </article>
            <article class="ops-summary-card ops-summary-data-card">
              <span class="ops-summary-card-label">最近数据上报</span>
              <div class="ops-summary-card-value ops-summary-time">
                <strong aria-label="最近上报时间">{{ formatTimestamp(newestReadingAt) }}</strong>
              </div>
              <p :class="readingIsStale ? 'is-stale' : 'is-current'">
                <span aria-hidden="true" />
                {{
                  newestReadingAt ? (readingIsStale ? '数据已过期' : '更新正常') : '等待首条数据'
                }}
              </p>
            </article>
          </div>
        </section>

        <div class="dashboard-grid" :class="{ 'dashboard-grid-ops': mode === 'ops' }">
          <TrendPanel
            :metric="metric"
            :range-hours="rangeHours"
            :readings="snapshot.readings"
            @metric-change="metric = $event"
            @range-change="changeRange"
          />
          <aside v-if="mode === 'ops'" aria-label="告警与设备摘要" class="ops-overview-aside">
            <AlarmList
              :alarms="unresolvedAlarms.slice(0, 3)"
              compact
              mode="ops"
              :on-alarm-action="handleAlarmAction"
              title="待处理告警"
              :total-count="unresolvedAlarms.length"
            />
            <DeviceTable :devices="snapshot.devices" :max-rows="5" view-all-href="/ops/devices" />
          </aside>
          <DeviceTable v-else :devices="snapshot.devices" />
        </div>

        <AlarmList v-if="mode === 'demo'" :alarms="snapshot.alarms" mode="demo" />
      </div>
    </section>
  </component>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { ArrowRightBold, Cpu, Refresh, Warning } from '@element-plus/icons-vue'
import AsyncState from '../../components/AsyncState.vue'
import AlarmList from '../../components/AlarmList.vue'
import DashboardMasthead from '../../components/DashboardMasthead.vue'
import DeviceTable from '../../components/DeviceTable.vue'
import MetricGrid from '../../components/MetricGrid.vue'
import TrendPanel from '../../components/TrendPanel.vue'
import { selectLatestReadings } from '@/features/dashboard/selectors'
import type { Alarm, GreenhouseSummary, Metric, TimeRangeHours } from '@/features/dashboard/types'
import { useDashboardVue } from './useDashboardVue'
import '@/features/dashboard/styles.css'

const props = withDefaults(
  defineProps<{
    mode: 'demo' | 'ops'
    greenhouseId: string
    rangeHours?: TimeRangeHours
    greenhouses?: GreenhouseSummary[]
    onGreenhouseChange?: (greenhouseId: string) => void
    onRangeHoursChange?: (rangeHours: TimeRangeHours) => void
    onAlarmAction?: (alarm: Alarm) => Promise<void>
  }>(),
  {
    rangeHours: undefined,
    greenhouses: () => [],
    onGreenhouseChange: undefined,
    onRangeHoursChange: undefined,
    onAlarmAction: undefined,
  },
)

const emit = defineEmits<{
  'greenhouse-change': [greenhouseId: string]
  'range-hours-change': [rangeHours: TimeRangeHours]
}>()

const localRange = ref<TimeRangeHours>(24)
const metric = ref<Metric>('air_temperature')
const rangeHours = computed(() => props.rangeHours ?? localRange.value)
const { snapshot, error, isLoading, refresh } = useDashboardVue(props.greenhouseId, rangeHours)
const latest = computed(() => selectLatestReadings(snapshot.value?.readings ?? []))
const newestReadingAt = computed(() => {
  const timestamps = Object.values(latest.value).map(({ recorded_at }) => recorded_at)
  return timestamps.reduce<string | null>((newest, value) => {
    if (newest === null || Date.parse(value) > Date.parse(newest)) return value
    return newest
  }, null)
})
const readingIsStale = computed(
  () =>
    snapshot.value !== null &&
    newestReadingAt.value !== null &&
    Date.parse(snapshot.value.fetchedAt) - Date.parse(newestReadingAt.value) > 2 * 60 * 60 * 1000,
)
const selectedGreenhouse = computed(() =>
  props.greenhouses?.find((candidate) => candidate.id === props.greenhouseId),
)
const unresolvedAlarms = computed(() =>
  (snapshot.value?.alarms ?? []).filter(({ status }) => status !== 'resolved'),
)
const deviceCounts = computed(() => {
  const devices = snapshot.value?.devices ?? []
  const connected = devices.filter(({ status_source }) => status_source !== 'inventory')
  return {
    online: connected.filter(({ status }) => status === 'online').length,
    offline: connected.filter(({ status }) => status === 'offline').length,
    maintenance: connected.filter(({ status }) => status === 'maintenance').length,
    unconnected: devices.length - connected.length,
  }
})
const alarmCounts = computed(() => ({
  unresolved: unresolvedAlarms.value.length,
  open: unresolvedAlarms.value.filter(({ status }) => status === 'open').length,
  acknowledged: unresolvedAlarms.value.filter(({ status }) => status === 'acknowledged').length,
}))
const staleMessage = computed(() =>
  error.value
    ? `数据更新失败，继续显示上次成功的数据：${error.value.message}`
    : '最新有效读数超过 2 小时未更新，数据可能已过期',
)

function changeGreenhouse(event: Event) {
  const id = (event.target as HTMLSelectElement).value
  if (props.onGreenhouseChange) props.onGreenhouseChange(id)
  emit('greenhouse-change', id)
}

function changeRange(range: TimeRangeHours) {
  if (props.onRangeHoursChange) props.onRangeHoursChange(range)
  else localRange.value = range
  emit('range-hours-change', range)
}

async function handleAlarmAction(alarm: Alarm) {
  if (!props.onAlarmAction) return
  await props.onAlarmAction(alarm)
  refresh()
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
</script>
