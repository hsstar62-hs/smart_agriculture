<template>
  <section v-if="workspace.isLoading.value" class="dashboard-page dashboard-page-embedded">
    <div class="dashboard-content">
      <AsyncState kind="loading" message="正在加载运维温室" />
    </div>
  </section>
  <section v-else-if="workspace.error.value" class="dashboard-page dashboard-page-embedded">
    <div class="dashboard-content">
      <AsyncState kind="error" :message="workspace.error.value.message" @retry="workspace.retry" />
    </div>
  </section>
  <section v-else-if="!workspace.greenhouseId.value" class="dashboard-page dashboard-page-embedded">
    <div class="dashboard-content">
      <AsyncState kind="empty" message="暂无可运维温室" />
    </div>
  </section>
  <section v-else-if="!snapshot" class="dashboard-page dashboard-page-embedded">
    <div class="dashboard-content">
      <AsyncState v-if="isLoading" kind="loading" message="正在加载温室监测数据" />
      <AsyncState
        v-else
        kind="error"
        :message="error?.message ?? '运维数据暂不可用'"
        @retry="refresh"
      />
    </div>
  </section>
  <section v-else aria-label="运维总览内容" class="dashboard-page dashboard-page-embedded">
    <div class="dashboard-content dashboard-content-ops">
      <header class="dashboard-header dashboard-header-ops">
        <div class="dashboard-title-block">
          <h1>运维总览</h1>
          <p class="dashboard-site-line">
            <strong>{{ snapshot.greenhouse.name }}</strong>
            <span>{{ snapshot.greenhouse.province }} · {{ snapshot.greenhouse.city }}</span>
            <span>{{ snapshot.greenhouse.crop }} · 冬暖日光温室</span>
            <span>STM32 / ZigBee</span>
            <span class="mode-label mode-ops">模拟数据</span>
          </p>
        </div>
        <div class="dashboard-header-tools">
          <div class="timestamp-stack">
            <span>最近刷新</span>
            <strong>{{ formatTimestamp(snapshot.fetchedAt) }}</strong>
          </div>
          <button
            aria-label="立即刷新数据"
            :aria-busy="isLoading"
            :disabled="isLoading"
            class="dashboard-refresh-button"
            title="立即刷新数据"
            type="button"
            @click="refresh"
          >
            <Refresh :class="['ops-vue-icon', { 'is-refreshing': isLoading }]" aria-hidden="true" />
            <span>{{ isLoading ? '正在刷新' : '刷新数据' }}</span>
          </button>
        </div>
      </header>

      <AsyncState
        v-if="error"
        kind="stale"
        :message="`数据更新失败，继续显示上次成功的数据：${error.message}`"
        @retry="refresh"
      />
      <AsyncState
        v-else-if="job!=='network' && readingIsStale"
        kind="stale"
        message="最新有效读数超过 2 小时未更新，数据可能已过期"
        @retry="refresh"
      />
      <AsyncState
        v-if="job!=='network' && snapshot.readings.length === 0"
        kind="empty"
        message="当前温室暂无传感器读数"
      />

      <section v-if="job!=='network'" aria-label="总览主要信息" class="ops-dashboard-section">
        <ElRow :gutter="20" class="ops-dashboard-row ops-dashboard-primary">
          <ElCol :xl="14" :lg="15" :md="24" :xs="24" class="ops-dashboard-column">
            <div class="ops-overview-metrics-card art-card">
              <MetricGrid
                :alarms="unresolvedAlarms"
                :is-stale="readingIsStale"
                mode="ops"
                :readings="snapshot.readings"
              />
              <section aria-label="土壤水分与水泵联动" class="ops-pump-linkage">
                <div class="ops-pump-linkage-heading">
                  <strong class="ops-pump-linkage-title">自动灌溉模拟</strong>
                  <span
                    class="ops-pump-state"
                    :class="`is-${pumpStatus.state}`"
                    role="status"
                  >
                    <span aria-hidden="true" class="ops-pump-state-dot" />
                    {{ pumpStateLabel }}
                  </span>
                </div>
                <p class="ops-pump-linkage-detail">
                  土壤水分
                  <strong class="ops-pump-moisture-value">{{ soilMoistureLabel }}</strong>
                  <span>低于 35% 启动，高于 40% 停止</span>
                </p>
                <p
                  v-if="pumpStatus.isObserving"
                  class="ops-pump-linkage-detail ops-pump-observation"
                >
                  处于 35%–40% 滞回区，保持当前泵机状态并观察
                </p>
              </section>
              <section aria-label="运行数据来源" class="ops-data-provenance">
                <strong>模拟数据</strong>
                <span>尚未接入真实硬件</span>
                <time v-if="newestReadingAt" :datetime="newestReadingAt"
                  >最近有效读数 {{ formatTimestamp(newestReadingAt) }}</time
                >
                <span v-else>暂无传感器读数</span>
              </section>
            </div>
          </ElCol>
          <ElCol :xl="10" :lg="9" :md="24" :xs="24" class="ops-dashboard-column">
            <TrendPanel
              :aggregation-minutes="5"
              :metric="metric"
              :range-hours="rangeHours"
              :readings="trendReadings"
              :is-loading="trendIsLoading"
              :error="trendError"
              @metric-change="metric = $event"
              @range-change="rangeHours = $event"
            />
          </ElCol>
        </ElRow>
      </section>

      <section aria-label="现场运行概况" class="ops-dashboard-section">
        <ElRow :gutter="20" class="ops-dashboard-row ops-dashboard-summary">
          <ElCol v-if="visible(job,'/ops/alarms')" :xl="10" :lg="10" :md="24" :xs="24" class="ops-dashboard-column">
            <AlarmList
              :class="{
                'ops-alert-card-emphasis': unresolvedAlarms.length > 0,
                'ops-alert-card-emphasis-critical': unresolvedAlarms.some(
                  ({ severity }) => severity === 'critical',
                ),
              }"
              :alarms="unresolvedAlarms.slice(0, 3)"
              compact
              :device-names="deviceNames"
              mode="ops"
              :on-alarm-action="handlesEnvironment(job)?handleAlarmAction:undefined"
              title="待处理告警"
              class="ops-alert-card art-card"
              :total-count="unresolvedAlarms.length"
              view-all-href="/ops/alarms"
            />
          </ElCol>
          <ElCol v-if="visible(job,'/ops/devices')" :xl="7" :lg="7" :md="12" :xs="24" class="ops-dashboard-column">
            <article aria-label="设备概况" class="ops-summary-card art-card ops-summary-device-card">
              <header class="ops-summary-card-heading">
                <h2>设备概况</h2>
                <RouterLink to="/ops/devices">设备台账<ArrowRight aria-hidden="true" /></RouterLink>
              </header>
              <div class="ops-summary-card-value">
                <strong aria-label="在线设备数量">{{ deviceCounts.online }}</strong
                ><span>在线设备</span>
              </div>
              <div class="ops-summary-breakdown">
                <span>离线 <strong aria-label="离线设备数量">{{ deviceCounts.offline }}</strong></span>
                <span
                  >维护中
                  <strong aria-label="维护设备数量">{{ deviceCounts.maintenance }}</strong></span
                >
                <span
                  >未接入
                  <strong aria-label="未接入设备数量">{{ deviceCounts.unconnected }}</strong></span
                >
              </div>
              <div
                aria-label="已接入设备在线率"
                aria-valuemin="0"
                aria-valuemax="100"
                :aria-valuenow="deviceCounts.onlineRate ?? undefined"
                class="ops-online-rate"
                role="progressbar"
              >
                <div>
                  <span>已接入设备在线率</span>
                  <strong>{{ deviceCounts.onlineRate === null ? '—' : `${deviceCounts.onlineRate}%` }}</strong>
                </div>
                <span class="ops-online-rate-track">
                  <span :style="{ width: `${deviceCounts.onlineRate ?? 0}%` }" />
                </span>
              </div>
              <p class="ops-summary-footnote">共 {{ snapshot.devices.length }} 台，均为模拟状态</p>
            </article>
          </ElCol>
          <ElCol v-if="visible(job,'/ops/integrations/mqtt')" :xl="7" :lg="7" :md="12" :xs="24" class="ops-dashboard-column">
            <article
              aria-label="网关与 MQTT 状态"
              class="ops-summary-card art-card ops-summary-data-card"
            >
              <header class="ops-summary-card-heading">
                <h2>网关与 MQTT</h2>
                <RouterLink to="/ops/integrations/mqtt">
                  接入设置<ArrowRight aria-hidden="true" />
                </RouterLink>
              </header>
              <div class="ops-summary-connection">
                <span>{{ gateway ? `网关 ${deviceStatusLabel(gateway)}` : '网关未登记' }}</span>
                <strong :class="`is-${mqttDetails.tone}`">{{ mqttDetails.label }}</strong>
              </div>
              <div class="ops-summary-data-facts">
                <div>
                  <span>最近网关上报</span>
                  <time
                    v-if="gateway?.last_seen_at"
                    aria-label="网关最近上报"
                    :datetime="gateway.last_seen_at"
                    >{{ formatTimestamp(gateway.last_seen_at) }}</time
                  >
                  <span v-else>暂无记录</span>
                </div>
                <div aria-label="最近 MQTT 消息">
                  <span>最近 MQTT 消息</span>
                  <time
                    v-if="mqtt.health.value?.lastMessageAt"
                    :datetime="mqtt.health.value.lastMessageAt"
                    >{{ formatTimestamp(mqtt.health.value.lastMessageAt) }}</time
                  >
                  <strong v-else>等待首条消息</strong>
                </div>
              </div>
              <p class="ops-summary-footnote">
                MQTT 仅反映本地桥接服务，不代表实体网关在线
              </p>
            </article>
          </ElCol>
        </ElRow>
      </section>

      <section v-if="visible(job,'/ops/devices')" aria-label="设备台账摘要" class="ops-dashboard-device-section">
        <ElRow :gutter="20" class="ops-dashboard-row">
          <ElCol :span="24" class="ops-dashboard-column">
            <DeviceTable :devices="snapshot.devices" :max-rows="5" view-all-href="/ops/devices" />
          </ElCol>
        </ElRow>
      </section>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, inject, ref, watch } from 'vue'
import { ArrowRight, Refresh } from '@element-plus/icons-vue'
import { ElCol, ElRow } from 'element-plus'
import 'element-plus/theme-chalk/el-col.css'
import 'element-plus/theme-chalk/el-row.css'
import AsyncState from '../../components/AsyncState.vue'
import AlarmList from '../../components/AlarmList.vue'
import DeviceTable from '../../components/DeviceTable.vue'
import MetricGrid from '../../components/MetricGrid.vue'
import TrendPanel from '../../components/TrendPanel.vue'
import { mergeTrendReadings, selectLatestReadings } from '@/features/dashboard/selectors'
import { acknowledgeAlarm, loadTrendReadings, resolveAlarm } from '@/features/dashboard/api'
import { getMqttDisplayState, mqttDisplayStateDetails } from '@/features/ops/mqttHealth'
import type { Alarm, Device, Metric, SensorReading, TimeRangeHours } from '@/features/dashboard/types'
import { derivePumpStatus, type PumpOperationalState } from '@/features/greenhouse/pumpControl'
import { opsMqttKey, opsWorkspaceKey, recentTrends } from '../ops/opsVueKeys'
import { useDashboardVue } from './useDashboardVue'
import '@/features/dashboard/styles.css'

function requireWorkspace() {
  const value = inject(opsWorkspaceKey)
  if (!value) throw new Error('OpsDashboardPage must be rendered inside OpsLayout')
  return value
}

function requireMqtt() {
  const value = inject(opsMqttKey)
  if (!value) throw new Error('OpsDashboardPage must be rendered inside OpsLayout')
  return value
}

const workspace = requireWorkspace()
import {useJob,handlesEnvironment,visible} from '../ops/jobs'
import {drillsKey} from '../ops/drills'
const drillService=inject(drillsKey,null)
const job=useJob()
const mqtt = requireMqtt()

const rangeHours = ref<TimeRangeHours>(24)
const dashboardRangeHours = ref<TimeRangeHours>(24)
const metric = ref<Metric>('air_temperature')
const { snapshot, error, isLoading, refresh: refreshDashboard } = useDashboardVue(
  () => workspace.greenhouseId.value,
  dashboardRangeHours,
  { pollIntervalMs: 10_000, ...(job.value==='network'?{includeReadings:false}:{}) },
)
const trendReadings = ref<SensorReading[]>([])
const trendIsLoading = ref(false)
const trendError = ref<string | null>(null)
let tailRefreshController: AbortController | null = null
let tailRefreshPending = false

watch(
  [
    () => workspace.greenhouseId.value,
    () => snapshot.value?.devices.map(({ id }) => id).join(',') ?? '',
    () => metric.value,
    () => rangeHours.value,
  ],
  ([greenhouseId, deviceKey, selectedMetric, selectedRange], previous, onCleanup) => {
    if (job.value==='network' || !greenhouseId || !snapshot.value || !deviceKey) {
      trendReadings.value = []
      trendError.value = null
      trendIsLoading.value = false
      return
    }

    const cached = recentTrends.get(snapshot.value)
    if (cached && cached.metric === selectedMetric && cached.range === selectedRange) {
      trendReadings.value = cached.readings
      trendError.value = null
      trendIsLoading.value = false
      onCleanup(() => {
        tailRefreshController?.abort()
        tailRefreshController = null
        tailRefreshPending = false
      })
      return
    }

    const selectionChanged =
      !previous || previous[0] !== greenhouseId || previous[1] !== deviceKey ||
      previous[2] !== selectedMetric || previous[3] !== selectedRange
    if (selectionChanged) {
      const nowMs = Date.now()
      const rangeStartMs = nowMs - selectedRange * 60 * 60 * 1000
      const deviceIds = new Set(deviceKey.split(','))
      trendReadings.value = snapshot.value.readings.filter((reading) => {
        const recordedAt = Date.parse(reading.recorded_at)
        return deviceIds.has(reading.device_id) && reading.metric === selectedMetric &&
          recordedAt >= rangeStartMs && recordedAt <= nowMs
      })
    }
    trendError.value = null
    trendIsLoading.value = selectionChanged

    const controller = new AbortController()
    onCleanup(() => {
      controller.abort()
      tailRefreshController?.abort()
      tailRefreshController = null
      tailRefreshPending = false
    })
    const untilIso = new Date().toISOString()
    const rangeStartMs = Date.parse(untilIso) - selectedRange * 60 * 60 * 1000
    const latestExisting = trendReadings.value.at(-1)
    const incrementalStartMs = latestExisting
      ? Math.max(rangeStartMs, Date.parse(latestExisting.recorded_at) - 5 * 60_000)
      : rangeStartMs
    const sinceIso = new Date(selectionChanged ? rangeStartMs : incrementalStartMs).toISOString()
    void loadTrendReadings(
      deviceKey.split(','),
      selectedMetric,
      sinceIso,
      { signal: controller.signal, untilIso },
    )
      .then((readings) => {
        if (!controller.signal.aborted) {
          trendReadings.value = mergeTrendReadings(
            trendReadings.value,
            readings,
            new Date(rangeStartMs).toISOString(),
          )
          rememberTrend()
        }
      })
      .catch((loadError: unknown) => {
        if (!controller.signal.aborted) {
          trendError.value = loadError instanceof Error ? loadError.message : '趋势数据加载失败'
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) trendIsLoading.value = false
        if (tailRefreshPending && !controller.signal.aborted) refreshTrendTail()
      })
  },
  { immediate: true },
)

function rememberTrend() {
  if (snapshot.value) {
    recentTrends.set(snapshot.value, {
      metric: metric.value, range: rangeHours.value, readings: trendReadings.value,
    })
  }
}

function refreshTrendTail() {
  if (trendIsLoading.value || !snapshot.value) {
    tailRefreshPending = true
    return
  }
  if (tailRefreshController) {
    return
  }

  const greenhouseId = workspace.greenhouseId.value
  const deviceIds = snapshot.value.devices.map(({ id }) => id)
  if (!greenhouseId || deviceIds.length === 0) return

  tailRefreshPending = false
  const controller = new AbortController()
  tailRefreshController = controller
  const untilIso = new Date().toISOString()
  const rangeStartMs = Date.parse(untilIso) - rangeHours.value * 60 * 60 * 1000
  const latestExisting = trendReadings.value.at(-1)
  const incrementalStartMs = latestExisting
    ? Math.max(rangeStartMs, Date.parse(latestExisting.recorded_at) - 5 * 60_000)
    : rangeStartMs

  void loadTrendReadings(
    deviceIds,
    metric.value,
    new Date(incrementalStartMs).toISOString(),
    { signal: controller.signal, untilIso },
  )
    .then((readings) => {
      if (!controller.signal.aborted) {
        trendError.value = null
        trendReadings.value = mergeTrendReadings(
          trendReadings.value,
          readings,
          new Date(rangeStartMs).toISOString(),
        )
        rememberTrend()
      }
    })
    .catch((loadError: unknown) => {
      if (!controller.signal.aborted) {
        trendError.value = loadError instanceof Error ? loadError.message : '趋势数据加载失败'
      }
    })
    .finally(() => {
      if (tailRefreshController === controller) tailRefreshController = null
      if (tailRefreshPending && !controller.signal.aborted) refreshTrendTail()
    })
}

watch(
  () => snapshot.value?.fetchedAt,
  (fetchedAt, previousFetchedAt) => {
    if (fetchedAt && previousFetchedAt && fetchedAt !== previousFetchedAt) refreshTrendTail()
  },
)
watch(
  () => [workspace.greenhouseId.value, metric.value, rangeHours.value] as const,
  () => {
    tailRefreshController?.abort()
    tailRefreshController = null
    tailRefreshPending = false
  },
)
const latest = computed(() => selectLatestReadings(snapshot.value?.readings ?? []))
const pumpState = ref<PumpOperationalState | null>(null)
const pumpStatus = ref(derivePumpStatus(null, null))
const hasSimulatedPump = computed(() =>
  snapshot.value?.greenhouse.is_demo === true &&
  snapshot.value.devices.some(
    (device) =>
      device.device_type === 'actuator' &&
      device.actuator_type === 'water_pump' &&
      device.status_source === 'simulated',
  ),
)
const soilMoistureLabel = computed(() => {
  const value = latest.value.soil_moisture?.value
  return typeof value === 'number' && Number.isFinite(value) ? `${value}%` : '暂无读数'
})
const pumpStateLabel = computed(() => {
  if (pumpStatus.value.state === 'running') return '水泵运行'
  if (pumpStatus.value.state === 'standby') return '水泵待机'
  return '水泵状态未知'
})
watch(
  [
    () => workspace.greenhouseId.value,
    () => latest.value.soil_moisture?.value ?? null,
    hasSimulatedPump,
  ],
  ([greenhouseId, soilMoisture, pumpAvailable], [previousGreenhouseId]) => {
    if (greenhouseId !== previousGreenhouseId) pumpState.value = null
    if (!pumpAvailable) {
      pumpStatus.value = { state: 'unknown', isObserving: false }
      pumpState.value = null
      return
    }
    const nextStatus = derivePumpStatus(soilMoisture, pumpState.value)
    pumpStatus.value = nextStatus
    pumpState.value = nextStatus.state === 'unknown' ? null : nextStatus.state
  },
  { immediate: true },
)
const newestReadingAt = computed(() => {
  const timestamps = Object.values(latest.value)
    .map((reading) => reading?.recorded_at)
    .filter((value): value is string => Boolean(value))
  return timestamps.length
    ? timestamps.reduce((newest, value) =>
        Date.parse(value) > Date.parse(newest) ? value : newest,
      )
    : null
})
const readingIsStale = computed(() =>
  Boolean(
    snapshot.value &&
    newestReadingAt.value &&
    Date.parse(snapshot.value.fetchedAt) - Date.parse(newestReadingAt.value) > 2 * 60 * 60 * 1000,
  ),
)
const deviceCounts = computed(() => {
  const devices = snapshot.value?.devices ?? []
  const connected = devices.filter(({ status_source }) => status_source !== 'inventory')
  const online = connected.filter(({ status }) => status === 'online').length
  return {
    online,
    onlineRate: connected.length === 0 ? null : Math.round((online / connected.length) * 100),
    offline: connected.filter(({ status }) => status === 'offline').length,
    maintenance: connected.filter(({ status }) => status === 'maintenance').length,
    unconnected: devices.length - connected.length,
  }
})
const unresolvedAlarms = computed(() =>
  (snapshot.value?.alarms ?? []).filter(({ status }) => status !== 'resolved'),
)
const gateway = computed(() =>
  snapshot.value?.devices.find(({ device_type }) => device_type === 'gateway'),
)
const deviceNames = computed(() =>
  Object.fromEntries(
    (snapshot.value?.devices ?? []).map((device) => [device.id, `${device.name} · ${device.code}`]),
  ),
)
const mqttDetails = computed(() => mqttDisplayStateDetails[getMqttDisplayState(mqtt.health.value)])

function deviceStatusLabel(device: Device) {
  if (device.status_source === 'inventory') return '未接入'
  const labels = { online: '在线', offline: '离线', maintenance: '维护中' }
  return `${labels[device.status]}${device.status_source === 'simulated' ? '（模拟）' : ''}`
}

function formatTimestamp(value: string) {
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(value))
}

function refresh() {
  refreshDashboard()
}

async function handleAlarmAction(alarm: Alarm) {
  if (alarm.status === 'open') await acknowledgeAlarm(alarm.id)
  else if (alarm.status === 'acknowledged') await resolveAlarm(alarm.id)
  void drillService?.refreshCritical()
  refresh()
}
</script>
