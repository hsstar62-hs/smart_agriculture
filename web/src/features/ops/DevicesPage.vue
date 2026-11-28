<template>
  <section v-if="workspace.isLoading.value" class="ops-data-page device-management-page">
    <AsyncState kind="loading" message="正在加载运维温室" />
  </section>
  <section v-else-if="workspace.error.value" class="ops-data-page device-management-page">
    <AsyncState kind="error" :message="workspace.error.value.message" @retry="workspace.retry" />
  </section>
  <section v-else-if="!workspace.greenhouseId.value" class="ops-data-page device-management-page">
    <AsyncState kind="empty" message="暂无可管理温室" />
  </section>
  <section v-else-if="!snapshot" class="ops-data-page device-management-page">
    <AsyncState v-if="isLoading" kind="loading" message="正在加载设备列表" />
    <AsyncState
      v-else
      kind="error"
      :message="error?.message ?? '设备数据暂不可用'"
      @retry="refresh"
    />
  </section>
  <section
    v-else
    aria-labelledby="device-management-heading"
    class="ops-data-page device-management-page"
  >
    <header class="device-page-heading">
      <div class="device-page-heading-copy">
        <h1 id="device-management-heading">设备管理</h1>
        <p>统一管理农业物联网设备，实时掌握设备运行状态。</p>
      </div>
      <div class="device-page-meta">
        <div class="device-site-name">
          <Location class="ops-vue-icon" aria-hidden="true" />
          <span>{{ selectedGreenhouse?.name ?? snapshot.greenhouse.name }}</span>
        </div>
        <div class="device-refresh-meta">
          <span class="device-updated-at">
            数据更新
            <time :datetime="snapshot.fetchedAt">{{ formatLastSeen(snapshot.fetchedAt) }}</time>
          </span>
          <button
            aria-label="刷新设备数据"
            class="device-button device-button-secondary"
            :disabled="isLoading"
            type="button"
            @click="refresh"
          >
            <Refresh class="ops-vue-icon" :class="{ 'is-spinning': isLoading }" aria-hidden="true" />
            <span>{{ isLoading ? '更新中' : '刷新' }}</span>
          </button>
        </div>
      </div>
    </header>

    <AsyncState
      v-if="error"
      kind="stale"
      :message="`设备数据更新失败，继续显示上次成功的数据：${error.message}`"
      @retry="refresh"
    />

    <section aria-label="设备状态统计" class="device-stats-grid">
      <article
        v-for="stat in stats"
        :key="stat.label"
        :aria-label="stat.label"
        class="device-stat-card"
        :class="`is-${stat.tone}`"
      >
        <span class="device-stat-icon" aria-hidden="true">
          <component :is="stat.icon" class="ops-vue-icon" />
        </span>
        <div class="device-stat-copy">
          <span>{{ stat.label }}</span>
          <strong>{{ stat.value }}</strong>
          <small>{{ stat.note }}</small>
        </div>
      </article>
    </section>

    <section aria-labelledby="device-inventory-heading" class="device-ledger">
      <header class="device-ledger-heading">
        <div>
          <h3 id="device-inventory-heading">设备台账</h3>
          <span>{{ filteredDevices.length }} / {{ snapshot.devices.length }} 台</span>
        </div>
        <button
          aria-label="添加设备"
          class="device-button device-button-primary"
          type="button"
          @click="showAddNotice"
        >
          <Plus class="ops-vue-icon" aria-hidden="true" />
          <span>添加设备</span>
        </button>
      </header>

      <div class="device-filter-toolbar">
        <label class="device-search-field">
          <Search class="ops-vue-icon" aria-hidden="true" />
          <input
            v-model="query"
            aria-label="搜索设备"
            autocomplete="off"
            name="device-search"
            placeholder="搜索名称、编号或型号"
            type="search"
          />
        </label>
        <label class="device-filter-field">
          <span>类型</span>
          <select v-model="type" aria-label="设备类型">
            <option value="all">全部类型</option>
            <option value="gateway">网关</option>
            <option value="sensor_node">采集节点</option>
            <option value="actuator">执行器</option>
          </select>
        </label>
        <label class="device-filter-field">
          <span>协议</span>
          <select v-model="protocol" aria-label="通信协议">
            <option value="all">全部协议</option>
            <option value="zigbee">ZigBee</option>
            <option value="ethernet">以太网</option>
            <option value="wifi">Wi-Fi</option>
          </select>
        </label>
        <label class="device-filter-field">
          <span>状态</span>
          <select v-model="status" aria-label="设备状态">
            <option value="all">全部状态</option>
            <option value="online">在线</option>
            <option value="offline">离线</option>
            <option value="alarm">告警</option>
            <option value="maintenance">维护中</option>
            <option value="not_connected">未接入</option>
          </select>
        </label>
      </div>

      <p v-if="addNotice" aria-label="设备录入说明" class="device-add-notice" role="status">
        <InfoFilled class="ops-vue-icon" aria-hidden="true" />
        <span>{{ addNotice }}</span>
        <button aria-label="关闭录入说明" type="button" @click="addNotice = ''">知道了</button>
      </p>

      <div v-if="snapshot.devices.length === 0" class="device-empty-state" role="status">
        <span class="device-empty-icon" aria-hidden="true"><Cpu class="ops-vue-icon" /></span>
        <strong>当前温室暂无设备</strong>
        <p>切换场站或等待设备档案接入后，这里会显示设备运行情况。</p>
      </div>
      <div v-else-if="filteredDevices.length === 0" class="device-empty-state" role="status">
        <span class="device-empty-icon" aria-hidden="true"><Search class="ops-vue-icon" /></span>
        <strong>没有匹配的设备</strong>
        <p>调整搜索内容或筛选条件，再查看设备台账。</p>
        <button class="device-button device-button-secondary" type="button" @click="resetFilters">
          清除筛选
        </button>
      </div>
      <template v-else>
        <p class="device-table-scroll-hint">
          <ArrowRight class="ops-vue-icon" aria-hidden="true" />横向滑动查看完整设备字段
        </p>
        <div
          aria-label="设备台账，可横向滚动查看所有字段"
          class="device-table-scroll"
          role="region"
          tabindex="0"
        >
          <table class="device-table">
            <thead>
              <tr>
                <th scope="col">设备信息</th>
                <th scope="col">设备类型</th>
                <th scope="col">通信协议</th>
                <th scope="col">型号</th>
                <th scope="col">所属网关</th>
                <th scope="col">运行状态</th>
                <th scope="col">信号强度</th>
                <th scope="col">最后通信时间</th>
                <th class="device-action-column" scope="col">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="device in pagedDevices" :key="device.id">
                <td class="device-name-cell">
                  <button
                    :aria-label="`查看设备详情：${device.name}`"
                    class="device-name-button"
                    type="button"
                    @click="openDetails(device, $event.currentTarget)"
                  >
                    <strong>{{ device.name }}</strong>
                    <code>{{ device.code }}</code>
                  </button>
                </td>
                <td>
                  <span
                    class="ops-device-type-card"
                    :class="`is-${device.device_type.replace('_', '-')}`"
                  >
                    {{ typeLabels[device.device_type] }}
                  </span>
                </td>
                <td>{{ protocolLabels[device.protocol] }}</td>
                <td class="device-model-cell">
                  <span>{{ device.hardware_model }}</span>
                  <small v-if="device.status_source === 'inventory'">设备规划 · 尚未接入</small>
                </td>
                <td>{{ gatewayLabel(device) }}</td>
                <td>
                  <span class="device-status-row">
                    <span class="device-status" :class="`is-${deviceStatusTone(device)}`">
                      <span aria-hidden="true" />{{ deviceStatusLabel(device) }}
                    </span>
                    <span
                      v-if="device.status_source === 'simulated'"
                      class="device-source-badge"
                    >
                      模拟
                    </span>
                  </span>
                  <span v-if="isStale(device)" class="device-stale-label">数据陈旧</span>
                </td>
                <td>
                  <span
                    class="device-signal"
                    :class="`is-level-${signalLevel(device)}`"
                    :aria-label="signalLabel(device)"
                  >
                    <span class="device-signal-bars" aria-hidden="true">
                      <i v-for="bar in 4" :key="bar" />
                    </span>
                    <span>{{ signalText(device) }}</span>
                  </span>
                </td>
                <td>
                  <time v-if="device.last_seen_at" :datetime="device.last_seen_at">
                    {{ formatLastSeen(device.last_seen_at) }}
                  </time>
                  <span v-else class="device-no-data">暂无记录</span>
                </td>
                <td class="device-action-column">
                  <button
                    class="device-detail-action"
                    :aria-label="`查看详情：${device.name}`"
                    type="button"
                    @click="openDetails(device, $event.currentTarget)"
                  >
                    详情
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <footer class="device-pagination" aria-label="设备列表分页">
          <div class="device-pagination-summary">
            <span>共 {{ filteredDevices.length }} 台设备</span>
            <label>
              <span>每页</span>
              <select v-model.number="pageSize" aria-label="每页显示数量">
                <option :value="10">10</option>
                <option :value="25">25</option>
                <option :value="50">50</option>
              </select>
              <span>条</span>
            </label>
          </div>
          <div class="device-pagination-controls">
            <span aria-live="polite">第 {{ currentPage }} / {{ pageCount }} 页</span>
            <button
              aria-label="上一页"
              :disabled="currentPage <= 1"
              type="button"
              @click="currentPage -= 1"
            >
              <ArrowLeft class="ops-vue-icon" aria-hidden="true" />
            </button>
            <button
              aria-label="下一页"
              :disabled="currentPage >= pageCount"
              type="button"
              @click="currentPage += 1"
            >
              <ArrowRight class="ops-vue-icon" aria-hidden="true" />
            </button>
          </div>
        </footer>
      </template>
    </section>

    <Transition name="device-drawer">
      <Teleport to="body">
        <div
          v-if="selectedDevice"
          class="device-drawer-layer"
          :style="drawerThemeStyle"
          @click.self="closeDetails"
        >
          <aside
            :aria-label="`${selectedDevice.name}设备详情`"
            aria-modal="true"
            class="device-drawer"
            role="dialog"
            tabindex="-1"
            @keydown="handleDrawerKeydown"
          >
            <header class="device-drawer-heading">
              <div>
                <p>设备详情</p>
                <h2>{{ selectedDevice.name }}</h2>
                <code>{{ selectedDevice.code }}</code>
              </div>
              <button
                ref="closeDrawerButton"
                aria-label="关闭设备详情"
                class="device-drawer-close"
                type="button"
                @click="closeDetails"
              >
                <Close class="ops-vue-icon" aria-hidden="true" />
              </button>
            </header>

            <div class="device-drawer-content">
              <section aria-labelledby="device-basic-info-heading" class="device-detail-section">
                <h3 id="device-basic-info-heading">基础信息</h3>
                <dl class="device-detail-grid">
                  <div><dt>设备名称</dt><dd>{{ selectedDevice.name }}</dd></div>
                  <div><dt>设备编号</dt><dd><code>{{ selectedDevice.code }}</code></dd></div>
                  <div><dt>设备类型</dt><dd>{{ typeLabels[selectedDevice.device_type] }}</dd></div>
                  <div><dt>设备型号</dt><dd>{{ selectedDevice.hardware_model }}</dd></div>
                  <div><dt>通信协议</dt><dd>{{ protocolLabels[selectedDevice.protocol] }}</dd></div>
                  <div>
                    <dt>数据来源</dt>
                    <dd>{{ sourceLabel(selectedDevice) }}</dd>
                  </div>
                </dl>
              </section>

              <section aria-labelledby="device-connection-heading" class="device-detail-section">
                <h3 id="device-connection-heading">连接信息</h3>
                <dl class="device-detail-grid">
                  <div><dt>所属网关</dt><dd>{{ gatewayLabel(selectedDevice) }}</dd></div>
                  <div>
                    <dt>当前运行状态</dt>
                    <dd>
                      <span class="device-status" :class="`is-${deviceStatusTone(selectedDevice)}`">
                        <span aria-hidden="true" />{{ deviceStatusLabel(selectedDevice) }}
                      </span>
                    </dd>
                  </div>
                  <div>
                    <dt>信号强度</dt>
                    <dd>{{ selectedDevice.signal_strength_dbm === null ? '无信号数据' : `${selectedDevice.signal_strength_dbm} dBm` }}</dd>
                  </div>
                  <div>
                    <dt>最近通信时间</dt>
                    <dd>
                      <time v-if="selectedDevice.last_seen_at" :datetime="selectedDevice.last_seen_at">
                        {{ formatLastSeen(selectedDevice.last_seen_at) }}
                      </time>
                      <span v-else class="device-no-data">暂无记录</span>
                    </dd>
                  </div>
                  <div v-if="selectedDevice.device_type === 'gateway'">
                    <dt>关联子设备</dt><dd>{{ gatewayDeviceCount(selectedDevice.id) }} 台</dd>
                  </div>
                </dl>
              </section>

              <section aria-labelledby="device-runtime-heading" class="device-detail-section">
                <h3 id="device-runtime-heading">运行数据</h3>
                <template v-if="selectedDevice.device_type === 'sensor_node'">
                  <div v-if="latestDeviceReadings.length" class="device-reading-grid">
                    <article v-for="reading in latestDeviceReadings" :key="reading.metric">
                      <span>{{ metricLabels[reading.metric] }}</span>
                      <strong>{{ formatValue(reading.value) }} <small>{{ reading.unit }}</small></strong>
                      <small>采集于 {{ formatClock(reading.recorded_at) }}</small>
                    </article>
                  </div>
                  <p v-else class="device-detail-empty">当前设备暂无传感器读数。</p>
                </template>
                <div v-else-if="selectedDevice.device_type === 'actuator'" class="device-actuator-state">
                  <span class="device-runtime-icon"><Operation class="ops-vue-icon" aria-hidden="true" /></span>
                  <div><small>执行器运行状态</small><strong>{{ deviceStatusLabel(selectedDevice) }}</strong></div>
                  <span class="device-source-badge">{{ sourceLabel(selectedDevice) }}</span>
                </div>
                <div v-else class="device-gateway-state">
                  <span class="device-runtime-icon"><Connection class="ops-vue-icon" aria-hidden="true" /></span>
                  <div><small>网关连接状态</small><strong>{{ deviceStatusLabel(selectedDevice) }}</strong></div>
                  <span>{{ gatewayDeviceCount(selectedDevice.id) }} 台关联子设备</span>
                </div>
                <p v-if="selectedDevice.device_type === 'actuator'" class="device-runtime-note">
                  执行器不提供传感器读数。
                </p>
              </section>

              <section aria-labelledby="device-communications-heading" class="device-detail-section">
                <div class="device-communication-heading">
                  <h3 id="device-communications-heading">近期上报记录</h3>
                  <span v-if="deviceReadings.length">{{ deviceReadings.length }} 条</span>
                </div>
                <div v-if="deviceReadings.length" class="device-reading-history">
                  <div v-for="reading in deviceReadings.slice(0, 6)" :key="reading.id">
                    <span><strong>{{ metricLabels[reading.metric] }}</strong><small>{{ qualityLabels[reading.quality] }}</small></span>
                    <span><strong>{{ formatValue(reading.value) }} {{ reading.unit }}</strong><time :datetime="reading.received_at">接收 {{ formatLastSeen(reading.received_at) }}</time></span>
                  </div>
                  <p class="device-history-note">仅列出服务端已有的设备级传感器上报记录；未接入独立通信日志。</p>
                </div>
                <div v-else class="device-detail-empty">
                  <p>
                    {{ selectedDevice.last_seen_at ? '当前仅有最近通信时间，暂无设备级历史记录。' : '暂无通信记录。收到设备数据后会在这里显示。' }}
                  </p>
                  <small>不会展示未从数据接口返回的记录。</small>
                </div>
              </section>
            </div>
          </aside>
        </div>
      </Teleport>
    </Transition>
  </section>
</template>

<script setup lang="ts">
import { computed, inject, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import {
  ArrowLeft,
  ArrowRight,
  Close,
  Connection,
  Cpu,
  InfoFilled,
  Location,
  Operation,
  Plus,
  Refresh,
  Search,
  CircleCheck,
  CircleClose,
  Warning,
} from '@element-plus/icons-vue'
import AsyncState from '../../components/AsyncState.vue'
import {
  filterDevices,
  type DeviceStatusFilter,
  type DeviceTypeFilter,
} from '@/features/ops/deviceSelectors'
import type { Alarm, Device, Metric, SensorReading } from '@/features/dashboard/types'
import { opsWorkspaceKey } from './opsVueKeys'
import { useDashboardVue } from '../dashboard/useDashboardVue'

const workspace = inject(opsWorkspaceKey)
if (!workspace) throw new Error('DevicesPage must be rendered inside OpsLayout')

const rangeHours = ref<6 | 24>(24)
const { snapshot, error, isLoading, refresh } = useDashboardVue(
  () => workspace.greenhouseId.value,
  rangeHours,
)
const query = ref('')
const type = ref<DeviceTypeFilter>('all')
const protocol = ref<'all' | Device['protocol']>('all')
const status = ref<DeviceStatusFilter>('all')
const pageSize = ref<10 | 25 | 50>(10)
const currentPage = ref(1)
const now = ref(Date.now())
const selectedDevice = ref<Device | null>(null)
const addNotice = ref('')
const closeDrawerButton = ref<HTMLButtonElement | null>(null)
const drawerThemeStyle = ref<Record<string, string>>({})
let previousFocus: HTMLElement | null = null
let previousBodyOverflow = ''
const drawerThemeProperties = [
  '--ops-page',
  '--ops-surface',
  '--ops-surface-soft',
  '--ops-border',
  '--ops-border-strong',
  '--ops-text',
  '--ops-muted',
  '--ops-green',
  '--ops-green-soft',
  '--ops-leaf',
  '--ops-cyan',
  '--ops-cyan-soft',
  '--ops-amber',
  '--ops-amber-soft',
  '--ops-red',
  '--ops-red-soft',
  '--ops-text-scale',
  '--ops-min-font-size',
] as const
const freshnessTimer = window.setInterval(() => {
  now.value = Date.now()
}, 15_000)
onBeforeUnmount(() => {
  window.clearInterval(freshnessTimer)
  if (selectedDevice.value) document.body.style.overflow = previousBodyOverflow
})

const selectedGreenhouse = computed(() =>
  workspace.greenhouses.value.find(({ id }) => id === workspace.greenhouseId.value) ??
  snapshot.value?.greenhouse ??
  null,
)
const devices = computed(() => snapshot.value?.devices ?? [])
const unresolvedAlarmDeviceIds = computed(() => {
  const knownDeviceIds = new Set(devices.value.map(({ id }) => id))
  return new Set(
    (snapshot.value?.alarms ?? [])
      .filter((alarm) => isUnresolvedAlarm(alarm) && alarm.device_id && knownDeviceIds.has(alarm.device_id))
      .map((alarm) => alarm.device_id as string),
  )
})
const filteredDevices = computed(() =>
  filterDevices(
    devices.value.filter((device) => protocol.value === 'all' || device.protocol === protocol.value),
    { query: query.value, type: type.value, status: status.value },
    unresolvedAlarmDeviceIds.value,
  ),
)
const pageCount = computed(() => Math.ceil(filteredDevices.value.length / pageSize.value))
const pagedDevices = computed(() => {
  const offset = (currentPage.value - 1) * pageSize.value
  return filteredDevices.value.slice(offset, offset + pageSize.value)
})
const stats = computed(() => {
  const registeredDevices = devices.value.filter(({ status_source }) => status_source !== 'inventory')
  return [
    {
      label: '设备总数',
      value: devices.value.length,
      note: '当前场站登记设备',
      tone: 'total',
      icon: Cpu,
    },
    {
      label: '在线设备',
      value: registeredDevices.filter(({ status }) => status === 'online').length,
      note: '按设备当前状态统计',
      tone: 'online',
      icon: CircleCheck,
    },
    {
      label: '离线设备',
      value: registeredDevices.filter(({ status }) => status === 'offline').length,
      note: '不含维护及未接入设备',
      tone: 'offline',
      icon: CircleClose,
    },
    {
      label: '告警设备',
      value: unresolvedAlarmDeviceIds.value.size,
      note: '按未解决告警的设备去重',
      tone: 'alarm',
      icon: Warning,
    },
  ]
})
const gatewayById = computed(
  () => new Map(devices.value.filter(({ device_type }) => device_type === 'gateway').map((gateway) => [gateway.id, gateway])),
)
const typeLabels: Record<Device['device_type'], string> = {
  gateway: '网关',
  sensor_node: '采集节点',
  actuator: '执行器',
}
const protocolLabels: Record<Device['protocol'], string> = {
  ethernet: '以太网',
  zigbee: 'ZigBee',
  wifi: 'Wi-Fi',
}
const metricLabels: Record<Metric, string> = {
  air_temperature: '空气温度',
  air_humidity: '空气湿度',
  soil_moisture: '土壤湿度',
  light_intensity: '光照强度',
}
const qualityLabels: Record<SensorReading['quality'], string> = {
  good: '有效',
  suspect: '待核验',
  invalid: '无效',
}
const deviceReadings = computed(() => {
  if (!snapshot.value || !selectedDevice.value) return []
  return snapshot.value.readings
    .filter(({ device_id }) => device_id === selectedDevice.value?.id)
    .sort((left, right) => Date.parse(right.recorded_at) - Date.parse(left.recorded_at))
})
const latestDeviceReadings = computed(() => {
  const latestByMetric = new Map<Metric, SensorReading>()
  for (const reading of deviceReadings.value) {
    if (!latestByMetric.has(reading.metric)) latestByMetric.set(reading.metric, reading)
  }
  return [...latestByMetric.values()]
})

watch([query, type, protocol, status, pageSize], () => {
  currentPage.value = 1
})
watch([filteredDevices, pageCount], () => {
  if (pageCount.value > 0 && currentPage.value > pageCount.value) currentPage.value = pageCount.value
})
watch(selectedDevice, async (device) => {
  if (device) {
    previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    previousBodyOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    await nextTick()
    closeDrawerButton.value?.focus()
  } else {
    document.body.style.overflow = previousBodyOverflow
    await nextTick()
    previousFocus?.focus()
    previousFocus = null
  }
})

function isUnresolvedAlarm(alarm: Alarm) {
  return alarm.status === 'open' || alarm.status === 'acknowledged'
}

function deviceHasAlarm(device: Device) {
  return unresolvedAlarmDeviceIds.value.has(device.id)
}

function deviceStatusLabel(device: Device) {
  if (deviceHasAlarm(device)) return '告警'
  if (device.status_source === 'inventory') return '未接入'
  return {
    online: '在线',
    offline: '离线',
    maintenance: '维护中',
  }[device.status]
}

function deviceStatusTone(device: Device) {
  if (deviceHasAlarm(device)) return 'alarm'
  if (device.status_source === 'inventory') return 'unconnected'
  return device.status
}

function sourceLabel(device: Device) {
  return {
    inventory: '规划设备',
    simulated: '模拟数据',
    mqtt: '设备数据',
  }[device.status_source]
}

function gatewayLabel(device: Device) {
  if (device.device_type === 'gateway') return '—'
  const gateway = device.gateway_id ? gatewayById.value.get(device.gateway_id) : null
  return gateway ? gateway.code : '网关未登记'
}

function gatewayDeviceCount(gatewayId: string) {
  return devices.value.filter((device) => device.gateway_id === gatewayId).length
}

function isStale(device: Device) {
  return (
    device.status_source !== 'inventory' &&
    device.last_seen_at !== null &&
    now.value - Date.parse(device.last_seen_at) > 2 * 60 * 60 * 1000
  )
}

function signalLevel(device: Device) {
  const strength = device.signal_strength_dbm
  if (strength === null) return 0
  if (strength >= -55) return 4
  if (strength >= -65) return 3
  if (strength >= -75) return 2
  return 1
}

function signalLabel(device: Device) {
  return device.signal_strength_dbm === null
    ? '无信号数据'
    : `信号强度 ${device.signal_strength_dbm} dBm`
}

function signalText(device: Device) {
  return device.signal_strength_dbm === null ? '无信号数据' : `${device.signal_strength_dbm} dBm`
}

function formatLastSeen(value: string) {
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(value))
}

function formatClock(value: string) {
  return new Intl.DateTimeFormat('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(value))
}

function formatValue(value: number) {
  return new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 }).format(value)
}

function resetFilters() {
  query.value = ''
  type.value = 'all'
  protocol.value = 'all'
  status.value = 'all'
}

function showAddNotice() {
  addNotice.value = '当前版本暂不支持在网页端录入设备；此处展示数据库中已有的设备档案。'
}

function openDetails(device: Device, trigger: EventTarget | null) {
  previousFocus = trigger instanceof HTMLElement ? trigger : null
  const operationsShell = document.querySelector('.ops-shell')
  if (operationsShell) {
    const computedTheme = getComputedStyle(operationsShell)
    drawerThemeStyle.value = Object.fromEntries(
      drawerThemeProperties.map((property) => [property, computedTheme.getPropertyValue(property).trim()]),
    )
  }
  selectedDevice.value = device
}

function closeDetails() {
  selectedDevice.value = null
}

function handleDrawerKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    closeDetails()
    return
  }
  if (event.key !== 'Tab') return

  const drawer = event.currentTarget as HTMLElement
  const focusable = [...drawer.querySelectorAll<HTMLElement>(
    'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
  )]
  const first = focusable[0]
  const last = focusable.at(-1)
  if (!first || !last) return
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first.focus()
  }
}
</script>

<style scoped>
.device-management-page {
  display: grid;
  min-width: 0;
  gap: 16px;
  color: var(--ops-text);
}

.device-page-heading,
.device-page-meta,
.device-refresh-meta,
.device-site-name,
.device-ledger-heading,
.device-ledger-heading > div,
.device-filter-toolbar,
.device-pagination,
.device-pagination-summary,
.device-pagination-controls,
.device-status-row {
  display: flex;
  align-items: center;
}

.device-page-heading {
  justify-content: space-between;
  gap: 20px;
  margin-top: 2px;
}

.device-page-heading-copy h1 {
  margin: 0;
  color: var(--ops-text);
  font-size: max(var(--ops-min-font-size, 12px), calc(24px * var(--ops-text-scale, 1)));
  font-weight: 680;
  line-height: 1.25;
}

.device-page-heading-copy p {
  margin: 6px 0 0;
  color: var(--ops-muted);
  font-size: max(var(--ops-min-font-size, 12px), calc(14px * var(--ops-text-scale, 1)));
  line-height: 1.55;
}

.device-page-meta {
  justify-content: flex-end;
  gap: 18px;
  color: var(--ops-muted);
  font-size: max(var(--ops-min-font-size, 12px), calc(12px * var(--ops-text-scale, 1)));
}

.device-site-name,
.device-refresh-meta {
  gap: 8px;
}

.device-site-name {
  color: var(--ops-text);
  font-weight: 620;
}

.device-site-name .ops-vue-icon {
  color: var(--ops-green);
}

.device-updated-at {
  display: grid;
  gap: 2px;
  white-space: nowrap;
}

.device-updated-at time {
  color: var(--ops-text);
  font-variant-numeric: tabular-nums;
}

.device-button {
  display: inline-flex;
  min-height: 38px;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding: 0 13px;
  border: 1px solid transparent;
  border-radius: 10px;
  color: var(--ops-text);
  background: var(--ops-surface);
  cursor: pointer;
  font-size: max(var(--ops-min-font-size, 12px), calc(13px * var(--ops-text-scale, 1)));
  font-weight: 620;
  line-height: 1.2;
  transition: color 160ms ease, border-color 160ms ease, background-color 160ms ease;
}

.device-button .ops-vue-icon {
  width: 16px;
  height: 16px;
}

.device-button:hover:not(:disabled) {
  border-color: var(--ops-green);
  color: var(--ops-green);
}

.device-button:focus-visible,
.device-detail-action:focus-visible,
.device-name-button:focus-visible,
.device-pagination-controls button:focus-visible,
.device-drawer-close:focus-visible {
  outline: 2px solid var(--ops-green);
  outline-offset: 2px;
}

.device-button:disabled {
  cursor: wait;
  opacity: 0.65;
}

.device-button-secondary {
  border-color: var(--ops-border-strong);
  background: var(--ops-surface);
}

.device-button-primary {
  color: #fff;
  background: var(--ops-green);
}

.device-button-primary:hover:not(:disabled) {
  border-color: var(--ops-green);
  color: #fff;
  background: var(--ops-leaf);
}

.device-button .is-spinning {
  animation: device-refresh-spin 900ms linear infinite;
}

.device-stats-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.device-stat-card {
  display: flex;
  min-width: 0;
  min-height: 104px;
  align-items: flex-start;
  gap: 12px;
  padding: 15px 16px;
  border: 1px solid var(--ops-border);
  border-radius: 13px;
  background: var(--ops-surface);
}

.device-stat-icon,
.device-empty-icon,
.device-runtime-icon {
  display: grid;
  width: 38px;
  height: 38px;
  flex: 0 0 auto;
  place-items: center;
  border-radius: 11px;
  color: var(--ops-green);
  background: var(--ops-green-soft);
}

.device-stat-icon .ops-vue-icon {
  width: 19px;
  height: 19px;
}

.device-stat-card.is-online .device-stat-icon {
  color: var(--ops-green);
  background: var(--ops-green-soft);
}

.device-stat-card.is-offline .device-stat-icon {
  color: var(--ops-muted);
  background: var(--ops-surface-soft);
}

.device-stat-card.is-alarm .device-stat-icon {
  color: var(--ops-red);
  background: var(--ops-red-soft);
}

.device-stat-copy {
  display: grid;
  min-width: 0;
  gap: 2px;
}

.device-stat-copy > span {
  color: var(--ops-muted);
  font-size: max(var(--ops-min-font-size, 12px), calc(13px * var(--ops-text-scale, 1)));
  font-weight: 580;
}

.device-stat-copy strong {
  color: var(--ops-text);
  font-size: max(var(--ops-min-font-size, 12px), calc(26px * var(--ops-text-scale, 1)));
  font-variant-numeric: tabular-nums;
  font-weight: 680;
  line-height: 1.2;
}

.device-stat-card.is-online .device-stat-copy strong {
  color: var(--ops-green);
}

.device-stat-card.is-alarm .device-stat-copy strong {
  color: var(--ops-red);
}

.device-stat-copy small {
  color: var(--ops-muted);
  font-size: max(var(--ops-min-font-size, 12px), calc(11px * var(--ops-text-scale, 1)));
  line-height: 1.35;
}

.device-ledger {
  min-width: 0;
  overflow: hidden;
  border: 1px solid var(--ops-border);
  border-radius: 14px;
  background: var(--ops-surface);
}

.device-ledger-heading {
  min-height: 62px;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 16px;
}

.device-ledger-heading > div {
  min-width: 0;
  gap: 10px;
}

.device-ledger-heading h3 {
  margin: 0;
  color: var(--ops-text);
  font-size: max(var(--ops-min-font-size, 12px), calc(17px * var(--ops-text-scale, 1)));
  font-weight: 660;
}

.device-ledger-heading > div > span {
  color: var(--ops-muted);
  font-size: max(var(--ops-min-font-size, 12px), calc(12px * var(--ops-text-scale, 1)));
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.device-filter-toolbar {
  flex-wrap: wrap;
  gap: 9px;
  padding: 12px 16px;
  border-block: 1px solid var(--ops-border);
  background: var(--ops-surface-soft);
}

.device-search-field,
.device-filter-field {
  display: flex;
  min-width: 0;
  min-height: 38px;
  align-items: center;
  gap: 8px;
  padding: 0 10px;
  border: 1px solid var(--ops-border-strong);
  border-radius: 9px;
  color: var(--ops-muted);
  background: var(--ops-surface);
}

.device-search-field {
  width: min(280px, 100%);
}

.device-search-field > .ops-vue-icon {
  width: 16px;
  height: 16px;
}

.device-search-field input {
  width: 100%;
  min-width: 0;
  height: 34px;
  padding: 0;
  border: 0;
  outline: 0;
  color: var(--ops-text);
  background: transparent;
  font-size: max(var(--ops-min-font-size, 12px), calc(13px * var(--ops-text-scale, 1)));
}

.device-search-field input::placeholder {
  color: var(--ops-muted);
  opacity: 1;
}

.device-search-field:focus-within,
.device-filter-field:focus-within {
  border-color: var(--ops-green);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--ops-green) 16%, transparent);
}

.device-filter-field {
  gap: 5px;
  font-size: max(var(--ops-min-font-size, 12px), calc(12px * var(--ops-text-scale, 1)));
}

.device-filter-field > span {
  flex: 0 0 auto;
  white-space: nowrap;
}

.device-filter-field select {
  min-width: 75px;
  max-width: 132px;
  height: 34px;
  padding: 0 4px;
  border: 0;
  color: var(--ops-text);
  background: transparent;
  font-size: max(var(--ops-min-font-size, 12px), calc(13px * var(--ops-text-scale, 1)));
}

.device-filter-field select:focus-visible,
.device-pagination select:focus-visible {
  outline: 2px solid var(--ops-green);
  outline-offset: 2px;
}

.device-add-notice {
  display: flex;
  align-items: center;
  gap: 9px;
  margin: 12px 16px 0;
  padding: 10px 12px;
  border: 1px solid var(--ops-border-strong);
  border-radius: 9px;
  color: var(--ops-text);
  background: var(--ops-surface-soft);
  font-size: max(var(--ops-min-font-size, 12px), calc(13px * var(--ops-text-scale, 1)));
}

.device-add-notice > span {
  flex: 1;
}

.device-add-notice > .ops-vue-icon {
  color: var(--ops-cyan);
}

.device-add-notice button {
  min-height: 30px;
  padding: 0 8px;
  border: 0;
  border-radius: 7px;
  color: var(--ops-green);
  background: transparent;
  cursor: pointer;
}

.device-add-notice button:focus-visible {
  outline: 2px solid var(--ops-green);
  outline-offset: 2px;
}

.device-table-scroll {
  width: 100%;
  overflow: auto;
  border: 0;
  background: var(--ops-surface);
}

.device-table-scroll:focus-visible {
  outline: 2px solid var(--ops-green);
  outline-offset: -2px;
}

.device-table {
  width: 100%;
  min-width: 1160px;
  border-collapse: separate;
  border-spacing: 0;
  color: var(--ops-text);
  text-align: left;
}

.device-table th {
  position: sticky;
  z-index: 1;
  top: 0;
  height: 42px;
  padding: 0 13px;
  border-bottom: 1px solid var(--ops-border);
  color: var(--ops-muted);
  background: var(--ops-surface-soft);
  font-size: max(var(--ops-min-font-size, 12px), calc(12px * var(--ops-text-scale, 1)));
  font-weight: 620;
  white-space: nowrap;
}

.device-table td {
  height: 62px;
  padding: 9px 13px;
  border-bottom: 1px solid var(--ops-border);
  color: var(--ops-text);
  font-size: max(var(--ops-min-font-size, 12px), calc(13px * var(--ops-text-scale, 1)));
  white-space: nowrap;
}

.device-table tbody tr:last-child td {
  border-bottom: 0;
}

.device-table tbody tr:hover {
  background: var(--ops-surface-soft);
}

.device-name-button {
  display: grid;
  gap: 4px;
  min-width: 0;
  padding: 2px 0;
  border: 0;
  color: inherit;
  background: transparent;
  cursor: pointer;
  text-align: left;
}

.device-name-button strong {
  overflow: hidden;
  max-width: 230px;
  color: var(--ops-text);
  font-size: max(var(--ops-min-font-size, 12px), calc(14px * var(--ops-text-scale, 1)));
  font-weight: 640;
  text-overflow: ellipsis;
}

.device-name-button code,
.device-detail-grid code,
.device-drawer-heading code {
  color: var(--ops-muted);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: max(var(--ops-min-font-size, 12px), calc(11px * var(--ops-text-scale, 1)));
}

.device-name-button:hover strong {
  color: var(--ops-green);
}

.device-model-cell > span,
.device-model-cell > small {
  display: block;
}

.device-model-cell > small {
  margin-top: 3px;
  color: var(--ops-amber);
  font-size: max(var(--ops-min-font-size, 12px), calc(11px * var(--ops-text-scale, 1)));
}

.device-status-row {
  gap: 7px;
}

.device-status {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--ops-text);
  white-space: nowrap;
}

.device-status > span {
  width: 8px;
  height: 8px;
  flex: 0 0 auto;
  border-radius: 50%;
  background: var(--ops-muted);
}

.device-status.is-online > span {
  background: var(--ops-green);
}

.device-status.is-online {
  color: var(--ops-green);
}

.device-status.is-offline > span,
.device-status.is-unconnected > span {
  background: var(--ops-muted);
}

.device-status.is-offline,
.device-status.is-unconnected {
  color: var(--ops-muted);
}

.device-status.is-maintenance > span {
  background: var(--ops-amber);
}

.device-status.is-maintenance {
  color: var(--ops-amber);
}

.device-status.is-alarm {
  color: var(--ops-red);
  font-weight: 650;
}

.device-status.is-alarm > span {
  background: var(--ops-red);
}

.device-source-badge {
  display: inline-flex;
  min-height: 21px;
  align-items: center;
  padding: 2px 7px;
  border: 1px solid var(--ops-border-strong);
  border-radius: 6px;
  color: var(--ops-muted);
  background: var(--ops-surface-soft);
  font-size: max(var(--ops-min-font-size, 12px), calc(10px * var(--ops-text-scale, 1)));
  line-height: 1.2;
}

.device-stale-label {
  display: block;
  margin-top: 4px;
  color: var(--ops-amber);
  font-size: max(var(--ops-min-font-size, 12px), calc(11px * var(--ops-text-scale, 1)));
}

.device-signal {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--ops-text);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.device-signal-bars {
  display: inline-flex;
  height: 16px;
  align-items: flex-end;
  gap: 2px;
}

.device-signal-bars i {
  width: 3px;
  height: 5px;
  border-radius: 2px 2px 0 0;
  background: var(--ops-border-strong);
}

.device-signal-bars i:nth-child(2) { height: 8px; }
.device-signal-bars i:nth-child(3) { height: 11px; }
.device-signal-bars i:nth-child(4) { height: 14px; }
.device-signal.is-level-1 .device-signal-bars i:nth-child(1) { background: var(--ops-red); }
.device-signal.is-level-2 .device-signal-bars i:nth-child(-n+2) { background: var(--ops-amber); }
.device-signal.is-level-3 .device-signal-bars i:nth-child(-n+3),
.device-signal.is-level-4 .device-signal-bars i { background: var(--ops-green); }

.device-no-data {
  color: var(--ops-muted);
}

.device-action-column {
  text-align: center !important;
}

.device-detail-action {
  min-width: 48px;
  min-height: 32px;
  padding: 0 8px;
  border: 1px solid transparent;
  border-radius: 8px;
  color: var(--ops-green);
  background: transparent;
  cursor: pointer;
  font-size: max(var(--ops-min-font-size, 12px), calc(12px * var(--ops-text-scale, 1)));
}

.device-detail-action:hover {
  border-color: var(--ops-border);
  background: var(--ops-green-soft);
}

.device-table-scroll-hint {
  display: none;
  align-items: center;
  gap: 6px;
  margin: 10px 14px 0;
  color: var(--ops-muted);
  font-size: max(var(--ops-min-font-size, 12px), calc(12px * var(--ops-text-scale, 1)));
}

.device-empty-state {
  display: grid;
  min-height: 230px;
  justify-items: center;
  align-content: center;
  gap: 8px;
  padding: 28px 20px;
  text-align: center;
}

.device-empty-icon {
  margin-bottom: 5px;
  color: var(--ops-muted);
  background: var(--ops-surface-soft);
}

.device-empty-state > strong {
  color: var(--ops-text);
  font-size: max(var(--ops-min-font-size, 12px), calc(16px * var(--ops-text-scale, 1)));
}

.device-empty-state > p {
  max-width: 58ch;
  margin: 0 0 8px;
  color: var(--ops-muted);
  font-size: max(var(--ops-min-font-size, 12px), calc(13px * var(--ops-text-scale, 1)));
  line-height: 1.55;
}

.device-pagination {
  min-height: 58px;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 16px;
  border-top: 1px solid var(--ops-border);
}

.device-pagination-summary,
.device-pagination-controls {
  gap: 10px;
  color: var(--ops-muted);
  font-size: max(var(--ops-min-font-size, 12px), calc(12px * var(--ops-text-scale, 1)));
}

.device-pagination-summary label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.device-pagination select {
  min-height: 30px;
  padding: 0 5px;
  border: 1px solid var(--ops-border-strong);
  border-radius: 7px;
  color: var(--ops-text);
  background: var(--ops-surface);
}

.device-pagination-controls button,
.device-drawer-close {
  display: grid;
  width: 36px;
  height: 36px;
  flex: 0 0 auto;
  place-items: center;
  border: 1px solid var(--ops-border);
  border-radius: 9px;
  color: var(--ops-text);
  background: var(--ops-surface);
  cursor: pointer;
}

.device-pagination-controls button:hover:not(:disabled),
.device-drawer-close:hover {
  border-color: var(--ops-green);
  color: var(--ops-green);
}

.device-pagination-controls button:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}

.device-drawer-layer {
  position: fixed;
  z-index: 1000;
  inset: 0;
  display: flex;
  justify-content: flex-end;
  background: rgb(21 32 25 / 38%);
}

.device-drawer {
  display: flex;
  width: min(560px, 100vw);
  height: 100%;
  min-height: 0;
  flex-direction: column;
  border-left: 1px solid var(--ops-border);
  color: var(--ops-text);
  background: var(--ops-page);
  box-shadow: -12px 0 36px rgb(19 36 27 / 14%);
}

.device-drawer:focus-visible {
  outline: none;
}

.device-drawer-heading {
  display: flex;
  min-height: 106px;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 18px 22px;
  border-bottom: 1px solid var(--ops-border);
  background: var(--ops-surface);
}

.device-drawer-heading p {
  margin: 0 0 4px;
  color: var(--ops-muted);
  font-size: max(var(--ops-min-font-size, 12px), calc(12px * var(--ops-text-scale, 1)));
}

.device-drawer-heading h2 {
  margin: 0 0 4px;
  color: var(--ops-text);
  font-size: max(var(--ops-min-font-size, 12px), calc(20px * var(--ops-text-scale, 1)));
  font-weight: 660;
  line-height: 1.3;
}

.device-drawer-content {
  min-height: 0;
  overflow-y: auto;
  padding: 20px 22px 28px;
}

.device-detail-section + .device-detail-section {
  margin-top: 23px;
  padding-top: 20px;
  border-top: 1px solid var(--ops-border);
}

.device-detail-section h3 {
  margin: 0 0 13px;
  color: var(--ops-text);
  font-size: max(var(--ops-min-font-size, 12px), calc(15px * var(--ops-text-scale, 1)));
  font-weight: 650;
}

.device-detail-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px 18px;
  margin: 0;
}

.device-detail-grid > div {
  display: grid;
  min-width: 0;
  gap: 5px;
}

.device-detail-grid dt,
.device-reading-grid article > span,
.device-actuator-state small,
.device-gateway-state small {
  color: var(--ops-muted);
  font-size: max(var(--ops-min-font-size, 12px), calc(12px * var(--ops-text-scale, 1)));
}

.device-detail-grid dd {
  min-width: 0;
  margin: 0;
  color: var(--ops-text);
  font-size: max(var(--ops-min-font-size, 12px), calc(13px * var(--ops-text-scale, 1)));
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.device-reading-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 9px;
}

.device-reading-grid article {
  display: grid;
  min-width: 0;
  gap: 5px;
  padding: 11px 12px;
  border: 1px solid var(--ops-border);
  border-radius: 10px;
  background: var(--ops-surface);
}

.device-reading-grid article > strong {
  color: var(--ops-text);
  font-size: max(var(--ops-min-font-size, 12px), calc(19px * var(--ops-text-scale, 1)));
  font-variant-numeric: tabular-nums;
}

.device-reading-grid article > strong small {
  color: var(--ops-muted);
  font-size: max(var(--ops-min-font-size, 12px), calc(12px * var(--ops-text-scale, 1)));
}

.device-reading-grid article > small,
.device-history-note,
.device-detail-empty small {
  color: var(--ops-muted);
  font-size: max(var(--ops-min-font-size, 12px), calc(11px * var(--ops-text-scale, 1)));
  line-height: 1.45;
}

.device-actuator-state,
.device-gateway-state {
  display: flex;
  min-height: 66px;
  align-items: center;
  gap: 12px;
  padding: 12px;
  border: 1px solid var(--ops-border);
  border-radius: 10px;
  background: var(--ops-surface);
}

.device-actuator-state > div,
.device-gateway-state > div {
  display: grid;
  flex: 1;
  gap: 4px;
}

.device-actuator-state > div > strong,
.device-gateway-state > div > strong {
  color: var(--ops-text);
  font-size: max(var(--ops-min-font-size, 12px), calc(14px * var(--ops-text-scale, 1)));
}

.device-gateway-state > span:last-child {
  color: var(--ops-muted);
  font-size: max(var(--ops-min-font-size, 12px), calc(12px * var(--ops-text-scale, 1)));
  white-space: nowrap;
}

.device-runtime-note {
  margin: 8px 2px 0;
  color: var(--ops-muted);
  font-size: max(var(--ops-min-font-size, 12px), calc(11px * var(--ops-text-scale, 1)));
}

.device-communication-heading {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.device-communication-heading > span {
  color: var(--ops-muted);
  font-size: max(var(--ops-min-font-size, 12px), calc(12px * var(--ops-text-scale, 1)));
}

.device-reading-history {
  overflow: hidden;
  border: 1px solid var(--ops-border);
  border-radius: 10px;
  background: var(--ops-surface);
}

.device-reading-history > div {
  display: flex;
  min-height: 54px;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 9px 12px;
  border-bottom: 1px solid var(--ops-border);
  font-size: max(var(--ops-min-font-size, 12px), calc(12px * var(--ops-text-scale, 1)));
}

.device-reading-history > div:last-of-type {
  border-bottom: 0;
}

.device-reading-history > div > span {
  display: grid;
  gap: 3px;
}

.device-reading-history > div > span:last-child {
  text-align: right;
}

.device-reading-history small,
.device-reading-history time {
  color: var(--ops-muted);
  font-size: max(var(--ops-min-font-size, 12px), calc(11px * var(--ops-text-scale, 1)));
}

.device-history-note {
  margin: 0;
  padding: 9px 12px;
  border-top: 1px solid var(--ops-border);
  background: var(--ops-surface-soft);
}

.device-detail-empty {
  margin: 0;
  padding: 13px;
  border: 1px dashed var(--ops-border-strong);
  border-radius: 9px;
  color: var(--ops-muted);
  background: var(--ops-surface);
  font-size: max(var(--ops-min-font-size, 12px), calc(13px * var(--ops-text-scale, 1)));
  line-height: 1.5;
}

.device-detail-empty p {
  margin: 0 0 5px;
}

.device-drawer-enter-active,
.device-drawer-leave-active {
  transition: opacity 180ms ease;
}

.device-drawer-enter-active .device-drawer,
.device-drawer-leave-active .device-drawer {
  transition: transform 220ms cubic-bezier(0.16, 1, 0.3, 1);
}

.device-drawer-enter-from,
.device-drawer-leave-to {
  opacity: 0;
}

.device-drawer-enter-from .device-drawer,
.device-drawer-leave-to .device-drawer {
  transform: translateX(24px);
}

@keyframes device-refresh-spin {
  to { transform: rotate(360deg); }
}

@media (width <= 1150px) {
  .device-page-heading {
    align-items: flex-start;
    flex-direction: column;
  }

  .device-page-meta {
    width: 100%;
    justify-content: space-between;
  }
}

@media (width <= 800px) {
  .device-stats-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .device-filter-toolbar {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .device-search-field {
    grid-column: 1 / -1;
    width: 100%;
  }

  .device-filter-field {
    justify-content: space-between;
  }
}

@media (width <= 560px) {
  .device-page-heading-copy h1 {
    font-size: max(var(--ops-min-font-size, 12px), calc(22px * var(--ops-text-scale, 1)));
  }

  .device-page-meta {
    align-items: flex-start;
    flex-direction: column;
    gap: 9px;
  }

  .device-refresh-meta {
    width: 100%;
    justify-content: space-between;
  }

  .device-stats-grid {
    gap: 8px;
  }

  .device-stat-card {
    min-height: 96px;
    gap: 9px;
    padding: 12px 10px;
  }

  .device-stat-icon {
    width: 32px;
    height: 32px;
  }

  .device-stat-copy strong {
    font-size: max(var(--ops-min-font-size, 12px), calc(22px * var(--ops-text-scale, 1)));
  }

  .device-stat-copy small {
    overflow-wrap: anywhere;
  }

  .device-ledger-heading {
    align-items: flex-start;
    padding: 12px;
  }

  .device-ledger-heading > div {
    align-items: baseline;
    flex-wrap: wrap;
    gap: 5px 8px;
  }

  .device-ledger-heading h3 {
    font-size: max(var(--ops-min-font-size, 12px), calc(16px * var(--ops-text-scale, 1)));
  }

  .device-ledger-heading .device-button {
    min-height: 36px;
    padding-inline: 9px;
  }

  .device-filter-toolbar {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
    padding: 10px 12px;
  }

  .device-filter-field {
    min-height: 40px;
    padding-inline: 8px;
  }

  .device-filter-field select {
    max-width: 100px;
  }

  .device-table-scroll-hint {
    display: flex;
  }

  .device-add-notice {
    align-items: flex-start;
    margin-inline: 12px;
  }

  .device-pagination {
    align-items: flex-start;
    flex-direction: column;
    padding: 11px 12px;
  }

  .device-pagination-summary,
  .device-pagination-controls {
    width: 100%;
    justify-content: space-between;
  }

  .device-drawer {
    width: 100%;
    border-left: 0;
  }

  .device-drawer-heading {
    min-height: 92px;
    padding: 14px 16px;
  }

  .device-drawer-content {
    padding: 17px 16px 24px;
  }
}

@media (width <= 360px) {
  .device-stats-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .device-stat-card {
    min-height: 76px;
  }

  .device-stat-copy small {
    white-space: normal;
  }

  .device-detail-grid,
  .device-reading-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (prefers-reduced-motion: reduce) {
  .device-management-page *,
  .device-management-page *::before,
  .device-management-page *::after {
    scroll-behavior: auto !important;
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
</style>
