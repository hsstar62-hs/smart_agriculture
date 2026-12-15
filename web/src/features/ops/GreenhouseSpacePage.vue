<template>
  <section v-if="loading" class="ops-data-page">
    <AsyncState kind="loading" message="正在加载温室空间模型" />
  </section>
  <section v-else-if="!greenhouseId" class="ops-data-page">
    <AsyncState kind="empty" message="暂无可管理温室" />
  </section>
  <section
    v-else-if="currentLoadError || !model || !geometry || !layout || !displayModel || !simulation"
    class="ops-data-page"
  >
    <AsyncState
      kind="error"
      :message="currentLoadError?.message ?? '温室空间模型加载失败'"
      @retry="retryLoad"
    />
  </section>
  <div v-else class="greenhouse-space-page">
    <header class="greenhouse-space-heading">
      <div>
        <p class="greenhouse-kicker">空间建模 / 模拟运维</p>
        <h2>番茄温室模型</h2>
        <p>点位为工程估算；遥测、离线状态与告警均为本地模拟，不连接实体设备。</p>
      </div>
      <div class="greenhouse-heading-actions">
        <span class="greenhouse-simulation-tag"
          ><span aria-hidden="true">●</span><span>模拟数据</span></span
        >
        <button class="greenhouse-button secondary" type="button" @click="resetDraft">
          <span aria-hidden="true">↺</span>还原尺寸
        </button>
        <button
          v-if="['admin','device','grower'].includes(job)" class="greenhouse-button primary"
          :disabled="issues.length > 0 || saving"
          type="button"
          @click="saveLayout"
        >
          <span aria-hidden="true">▣</span>{{ saving ? '保存中…' : '保存布局' }}
        </button>
      </div>
    </header>

    <div aria-label="温室尺寸摘要" class="greenhouse-model-summary">
      <div><span>棚型</span><strong>冬暖日光温室</strong></div>
      <div><span>布局方向</span><strong>后墙 → 前端放风区</strong></div>
      <div>
        <span>占地估算</span
        ><strong>{{ (pageGeometry.length_m * usableWidth).toFixed(0) }} m²</strong>
      </div>
      <div>
        <span>空间净宽</span><strong>{{ usableWidth.toFixed(2) }} m</strong>
      </div>
      <div>
        <span>建议点位</span
        ><strong
          >{{
            pageLayout.placements.filter(({ placement_status }) => placement_status !== 'unplaced')
              .length
          }}
          / {{ pageModel.devices.length }}</strong
        >
      </div>
    </div>

    <nav aria-label="温室工作区视图" class="greenhouse-mobile-tabs">
      <button
        v-for="panel in mobilePanels"
        :key="panel.value"
        :aria-pressed="activeMobilePanel === panel.value"
        type="button"
        @click="activeMobilePanel = panel.value"
      >
        {{ panel.label }}
      </button>
    </nav>

    <section
      aria-label="温室工程工作区"
      :class="`greenhouse-engineering-grid panel-${activeMobilePanel}`"
    >
      <aside class="greenhouse-layout-panel">
        <div class="greenhouse-panel-heading">
          <div>
            <span class="greenhouse-panel-index">01 / LAYOUT</span>
            <h3>空间参数</h3>
          </div>
          <span aria-hidden="true" class="greenhouse-heading-mark">⌘</span>
        </div>
        <p class="greenhouse-panel-note">长度以米计；净宽由通道、栽培垄和预留区自动合计。</p>
        <div class="greenhouse-dimension-grid">
          <label v-for="field in fields" :key="field.key" class="greenhouse-field">
            <span>{{ field.label }}</span>
            <span class="greenhouse-input-wrap">
              <input
                :aria-label="fieldAriaLabel(field.key, field.label)"
                autocomplete="off"
                :max="geometryLimit(field.key)?.max"
                :min="geometryLimit(field.key)?.min"
                :name="field.key"
                :step="field.step"
                :value="numberValue(pageGeometry[field.key])"
                type="number"
                @input="changeGeometry(field.key, ($event.target as HTMLInputElement).value)"
              />
              <small>{{ field.unit }}</small>
            </span>
            <em v-if="issueFor(field.key)" role="alert">{{ issueFor(field.key)?.message }}</em>
          </label>
          <div class="greenhouse-field calculated-field">
            <span>棚内净宽</span>
            <strong aria-label="棚内净宽（米）"
              >{{ usableWidth.toFixed(2) }} <small>m</small></strong
            >
          </div>
        </div>
        <p v-if="zoneIssue" class="greenhouse-validation" role="alert">
          {{ zoneIssue.message }}
        </p>
        <div class="greenhouse-cross-section" role="img" :aria-label="crossSectionDescription">
          <div
            aria-hidden="true"
            class="is-aisle"
            :style="{ flex: pageGeometry.rear_aisle_width_m }"
          />
          <div
            v-for="zone in crossSectionZones"
            :key="zone.code"
            aria-hidden="true"
            :class="zone.zone_type === 'bed' ? 'is-bed' : 'is-workway'"
            :style="{ flex: zone.width_m }"
          />
          <div
            aria-hidden="true"
            class="is-reserve"
            :style="{ flex: pageGeometry.front_vent_reserve_width_m }"
          />
        </div>
        <div aria-label="横向分区尺寸" class="greenhouse-cross-section-legend">
          <span
            ><i aria-hidden="true" class="is-aisle" /><span
              >后墙通道 <strong>{{ pageGeometry.rear_aisle_width_m.toFixed(1) }} m</strong></span
            ></span
          >
          <span v-if="bedZones.length > 0"
            ><i aria-hidden="true" class="is-bed" /><span
              >栽培垄
              <strong
                >{{ pageGeometry.bed_width_m.toFixed(1) }} m × {{ bedZones.length }}</strong
              ></span
            ></span
          >
          <span v-if="workwayZones.length > 0"
            ><i aria-hidden="true" class="is-workway" /><span
              >垄间作业道
              <strong
                >{{ workwayZones[0]?.width_m.toFixed(1) }} m × {{ workwayZones.length }}</strong
              ></span
            ></span
          >
          <span
            ><i aria-hidden="true" class="is-reserve" /><span
              >前端放风区
              <strong>{{ pageGeometry.front_vent_reserve_width_m.toFixed(1) }} m</strong></span
            ></span
          >
        </div>
        <p class="greenhouse-estimate-note">结构、垄形及设备坐标均为方案估算，施工前需现场复核。</p>
      </aside>

      <div class="greenhouse-scene-column">
        <div class="greenhouse-scene-toolbar">
          <div>
            <span class="greenhouse-panel-index">02 / MODEL</span><strong>空间与点位</strong>
          </div>
          <div aria-label="模型图层" class="greenhouse-layer-toggles">
            <label v-for="layer in layers" :key="layer.key"
              ><input v-model="visibleLayers[layer.key]" type="checkbox" /><span>{{
                layer.label
              }}</span></label
            >
          </div>
        </div>
        <GreenhouseScene
          class-name="greenhouse-space-canvas"
          :model="pageDisplayModel"
          :selected-device-id="selectedDeviceId"
          :simulated-device-states="pageSimulation.deviceStates"
          :visible-layers="visibleLayers"
          @device-select="selectedDeviceId = $event"
        />
        <div class="greenhouse-scene-legend">
          <span><i class="legend-sensor" />传感节点</span>
          <span><i class="legend-actuator" />控制设备</span>
          <span><i class="legend-alarm" />模拟离线 / 告警</span>
          <span>{{ bedZones.length }} 条栽培垄 · 双行番茄</span>
        </div>
      </div>

      <aside class="greenhouse-device-panel">
        <div class="greenhouse-panel-heading">
          <div>
            <span class="greenhouse-panel-index">03 / ASSETS</span>
            <h3>设备与点位</h3>
          </div>
          <span aria-hidden="true" class="greenhouse-heading-mark">⌖</span>
        </div>
        <p class="greenhouse-panel-note">点击三维场景标记查看坐标；修改后标为人工调整建议点。</p>
        <div v-if="selectedDevice && selectedPlacement" class="greenhouse-selected-device">
          <button class="greenhouse-back-to-list" type="button" @click="selectedDeviceId = null">
            返回设备清单
          </button>
          <h4>{{ selectedDevice.name }}</h4>
          <code>{{ selectedDevice.code }}</code>
          <div class="greenhouse-device-model">
            <span>型号参考</span>
            <strong>{{ selectedDevice.hardware_model }}</strong>
            <small>模拟 / 未接入</small>
          </div>
          <span
            :class="[
              'greenhouse-device-state',
              `is-${deviceStates.get(selectedDevice.id)?.status ?? 'online'}`,
            ]"
          >
            <span aria-hidden="true">●</span
            >{{
              deviceStates.get(selectedDevice.id)?.status === 'offline'
                ? '离线（模拟）'
                : '在线（模拟）'
            }}
          </span>
          <label class="greenhouse-field">
            <span>所属空间</span>
            <select
              :value="selectedPlacement.zone_code ?? ''"
              autocomplete="off"
              name="zone_code"
              @change="changePlacement('zone_code', ($event.target as HTMLSelectElement).value)"
            >
              <option v-for="zone in pageLayout.zones" :key="zone.code" :value="zone.code">
                {{ zone.name }}
              </option>
            </select>
          </label>
          <div class="greenhouse-coordinate-grid">
            <label v-for="coordinate in coordinates" :key="coordinate.key" class="greenhouse-field"
              ><span>{{ coordinate.label }}</span
              ><input
                :aria-label="coordinate.label"
                autocomplete="off"
                :max="coordinateMax(coordinate.key)"
                min="0"
                :name="coordinate.key"
                step="0.05"
                :value="numberValue(selectedPlacement[coordinate.key])"
                type="number"
                @input="changePlacement(coordinate.key, ($event.target as HTMLInputElement).value)"
            /></label>
          </div>
          <p class="greenhouse-device-note">
            {{ selectedPlacement.location_note }}
          </p>
          <p
            v-if="issueFor(`placements.${selectedDevice.id}`)"
            class="greenhouse-validation"
            role="alert"
          >
            {{ issueFor(`placements.${selectedDevice.id}`)?.message }}
          </p>
        </div>
        <div
          v-else
          aria-label="设备点位清单"
          class="greenhouse-device-list"
          role="region"
          tabindex="0"
        >
          <button
            v-for="device in pageModel.devices"
            :key="device.id"
            class="greenhouse-device-row"
            type="button"
            @click="selectedDeviceId = device.id"
          >
            <span
              :class="[
                'greenhouse-device-dot',
                { 'is-offline': deviceStates.get(device.id)?.status === 'offline' },
              ]"
            />
            <span class="greenhouse-device-row-copy"
              ><strong>{{ device.name }}</strong
              ><small>{{ placementDescription(placements.get(device.id)) }}</small></span
            >
            <span class="greenhouse-device-reading">{{ assetValue(device.id) }}</span>
          </button>
        </div>
        <p class="greenhouse-placement-caveat">建议点位，不代表现场已安装</p>
      </aside>
    </section>

    <section aria-label="模拟运行与告警" class="greenhouse-simulation-section">
      <div class="greenhouse-simulation-controls">
        <div class="greenhouse-panel-heading">
          <div>
            <span class="greenhouse-panel-index">04 / SIMULATION</span>
            <h3>运行情境</h3>
          </div>
          <span aria-hidden="true" class="greenhouse-heading-mark">℃</span>
        </div>
        <label class="greenhouse-field">
          <span>模拟情境</span>
          <select
            v-model="scenario"
            aria-label="模拟情境"
            autocomplete="off"
            name="simulation-scenario"
            @change="snapshot = null"
          >
            <option v-for="option in scenarios" :key="option.value" :value="option.value">
              {{ option.label }}
            </option>
          </select>
        </label>
        <div class="greenhouse-simulation-metrics">
          <div>
            <span>模拟时间</span><strong>{{ displayTime(pageSimulation.simulatedAt) }}</strong>
          </div>
          <div>
            <span>遥测通道</span><strong>{{ pageSimulation.readings.length }}</strong>
          </div>
          <div>
            <span>离线设备</span
            ><strong>{{
              pageSimulation.deviceStates.filter(({ status }) => status === 'offline').length
            }}</strong>
          </div>
          <div>
            <span>待处理告警</span><strong>{{ unresolvedCount }}</strong>
          </div>
        </div>
        <div v-if="job==='admin'" class="greenhouse-simulation-upload">
          <button
            class="greenhouse-button primary"
            :disabled="uploadingSimulation"
            type="button"
            @click="uploadSimulation"
          >
            <span aria-hidden="true">↑</span
            >{{ uploadingSimulation ? '上传替换中…' : '上传并替换模拟数据' }}
          </button>
          <span v-if="lastUploadedAt">最近上传 {{ displayTime(lastUploadedAt) }}</span>
        </div>
        <p class="greenhouse-simulation-disclaimer">
          只有点击上传才会写入本地 Supabase；数据库会仅替换本温室旧的模拟遥测，不更改 seed / MQTT
          数据，也不会连接实体设备。
        </p>
        <p
          v-if="simulationUploadMessage"
          :class="[
            'greenhouse-simulation-feedback',
            { 'is-error': isErrorMessage(simulationUploadMessage) },
          ]"
          role="status"
          aria-live="polite"
        >
          {{ simulationUploadMessage }}
        </p>
      </div>
      <div class="greenhouse-alarm-panel">
        <div class="greenhouse-panel-heading">
          <div>
            <span class="greenhouse-panel-index">05 / ALARMS</span>
            <h3>模拟告警闭环</h3>
          </div>
          <span v-if="pageSimulation.alarms.length > 0" class="greenhouse-alarm-count">{{
            pageSimulation.alarms.length
          }}</span>
        </div>
        <div v-if="pageSimulation.alarms.length === 0" class="greenhouse-no-alarms">
          <span aria-hidden="true">✓</span><span>当前情境无活动告警</span>
        </div>
        <div v-else class="greenhouse-alarm-list">
          <article
            v-for="alarm in pageSimulation.alarms"
            :key="alarm.id"
            :class="['greenhouse-alarm-item', `is-${alarm.severity}`]"
          >
            <span aria-hidden="true">!</span>
            <div class="greenhouse-alarm-copy">
              <strong>{{ alarm.title }}</strong><span>{{ alarm.details }}</span
              ><small
                >{{
                  alarm.status === 'open'
                    ? '待确认'
                    : alarm.status === 'acknowledged'
                      ? '已确认'
                      : '已解决'
                }}
                · 模拟生成</small
              >
            </div>
            <div class="greenhouse-alarm-actions">
              <button
                v-if="alarm.status === 'open'"
                type="button"
                @click="transitionAlarm(alarm.id, 'acknowledge')"
              >
                <span aria-hidden="true">✓</span>确认告警
              </button>
              <button
                v-if="alarm.status === 'acknowledged'"
                type="button"
                @click="transitionAlarm(alarm.id, 'resolve')"
              >
                <span aria-hidden="true">✓</span>解决告警
              </button>
            </div>
          </article>
        </div>
      </div>
    </section>

    <p
      v-if="saveMessage"
      :class="['greenhouse-save-feedback', { 'is-error': isErrorMessage(saveMessage) }]"
      role="status"
      aria-live="polite"
    >
      {{ saveMessage }}
    </p>
    <div class="greenhouse-data-boundary">
      <span>模型数据：本地 Supabase</span><span>遥测 / 设备状态 / 告警：纯模拟</span
      ><span>现场设备：未接入</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, inject, ref, watch } from 'vue'
import AsyncState from '../../components/AsyncState.vue'
import type {
  DevicePlacementInput,
  GreenhouseGeometryInput,
  GreenhouseLayoutInput,
  GreenhouseModel,
  SimulatedSnapshot,
  SimulationScenario,
} from '@/features/greenhouse/types'
import {
  deriveDefaultDevicePlacements,
  deriveDefaultZones,
  GREENHOUSE_GEOMETRY_LIMITS,
  layoutMatchesModel,
  validateGreenhouseLayout,
} from '@/features/greenhouse/layout'
import {
  buildSimulationSnapshot,
  DEFAULT_SIMULATION_CONFIG,
  transitionSimulatedAlarm,
} from '@/features/greenhouse/simulation'
import { saveSimulatedSnapshot } from '@/features/greenhouse/simulationApi'
import type { SceneLayerVisibility } from '@/features/greenhouse/sceneFactory'
import { loadGreenhouseModel, saveGreenhouseLayout } from '@/features/ops/greenhouseSpaceApi'
import { opsWorkspaceKey } from './opsVueKeys'
import '@/features/ops/greenhouse-space.css'
import './greenhouse-vue.css'

const GreenhouseScene = defineAsyncComponent(() => import('../greenhouse/GreenhouseScene.vue'))

type LayerKey = keyof SceneLayerVisibility
type EditableGeometryKey = keyof typeof GREENHOUSE_GEOMETRY_LIMITS
type CoordinateKey = 'x_m' | 'y_m' | 'z_m'
const layers: Array<{ key: LayerKey; label: string }> = [
  { key: 'shell', label: '结构' },
  { key: 'cultivation', label: '栽培' },
  { key: 'sensors', label: '传感器' },
  { key: 'network', label: '通信设备' },
  { key: 'actuators', label: '控制设备' },
]
const scenarios: Array<{ value: SimulationScenario; label: string }> = [
  { value: 'normal', label: '正常运行' },
  { value: 'high_temperature', label: '高温告警' },
  { value: 'low_soil_moisture', label: '低水分告警' },
  { value: 'device_offline', label: '设备离线' },
]
const fields: Array<{ key: EditableGeometryKey; label: string; step: number; unit: string }> = [
  { key: 'length_m', label: '棚长', step: 1, unit: 'm' },
  { key: 'total_span_m', label: '总跨度', step: 0.1, unit: 'm' },
  { key: 'bed_count', label: '垄数', step: 1, unit: '条' },
  { key: 'bed_width_m', label: '垄面宽', step: 0.05, unit: 'm' },
  { key: 'bed_height_m', label: '垄高', step: 0.01, unit: 'm' },
  { key: 'rear_aisle_width_m', label: '后墙主通道', step: 0.1, unit: 'm' },
  { key: 'inter_bed_aisle_width_m', label: '垄间作业道', step: 0.05, unit: 'm' },
  { key: 'front_vent_reserve_width_m', label: '前端预留', step: 0.05, unit: 'm' },
  { key: 'rear_wall_height_m', label: '后墙高度', step: 0.1, unit: 'm' },
  { key: 'front_eave_height_m', label: '前沿高度', step: 0.1, unit: 'm' },
  { key: 'ridge_height_m', label: '棚脊高度', step: 0.1, unit: 'm' },
  { key: 'crop_canopy_height_m', label: '番茄冠层', step: 0.1, unit: 'm' },
  { key: 'plant_rows_per_bed', label: '每垄种植行', step: 1, unit: '行' },
  { key: 'plant_row_spacing_m', label: '小行距', step: 0.05, unit: 'm' },
  { key: 'plant_spacing_m', label: '株距', step: 0.05, unit: 'm' },
]
const coordinates: Array<{ key: CoordinateKey; label: string }> = [
  { key: 'x_m', label: 'X 坐标（米）' },
  { key: 'y_m', label: 'Y 坐标（米）' },
  { key: 'z_m', label: 'Z 高度（米）' },
]
const mobilePanels = [
  { value: 'layout', label: '空间与尺寸' },
  { value: 'devices', label: '设备点位' },
  { value: 'alarms', label: '模拟告警' },
] as const

const workspace = inject(opsWorkspaceKey)
if (!workspace) throw new Error('温室空间页需要 OpsLayout 提供的工作区状态。')
const greenhouseId = computed(() => workspace.greenhouseId.value)
const model = ref<GreenhouseModel | null>(null)
const geometry = ref<GreenhouseGeometryInput | null>(null)
const placementOverrides = ref<Record<string, DevicePlacementInput>>({})
import {useJob} from './jobs'
const job=useJob()
const loadError = ref<Error | null>(null)
const loadedGreenhouseId = ref<string | null>(null)
const retryCount = ref(0)
const saving = ref(false)
const saveMessage = ref('')
const uploadingSimulation = ref(false)
const simulationUploadMessage = ref('')
const lastUploadedAt = ref<string | null>(null)
const selectedDeviceId = ref<string | null>(null)
const scenario = ref<SimulationScenario>('normal')
const snapshot = ref<SimulatedSnapshot | null>(null)
const activeMobilePanel = ref<'layout' | 'devices' | 'alarms'>('layout')
const visibleLayers = ref<SceneLayerVisibility>({
  shell: true,
  cultivation: true,
  sensors: true,
  network: true,
  actuators: true,
})
const loading = computed(
  () => Boolean(greenhouseId.value) && loadedGreenhouseId.value !== greenhouseId.value,
)
const currentLoadError = computed(() =>
  loadedGreenhouseId.value === greenhouseId.value ? loadError.value : null,
)

watch(
  [greenhouseId, retryCount],
  ([id], _previous, onCleanup) => {
    let active = true
    onCleanup(() => {
      active = false
    })
    model.value = null
    geometry.value = null
    placementOverrides.value = {}
    selectedDeviceId.value = null
    snapshot.value = null
    loadError.value = null
    loadedGreenhouseId.value = null
    if (!id) {
      loadedGreenhouseId.value = id
      return
    }
    void loadGreenhouseModel(id)
      .then((next) => {
        if (!active) return
        model.value = next
        geometry.value = modelGeometry(next.greenhouse)
        loadedGreenhouseId.value = id
      })
      .catch((reason: unknown) => {
        if (!active) return
        loadError.value = reason instanceof Error ? reason : new Error('温室空间模型加载失败')
        loadedGreenhouseId.value = id
      })
  },
  { immediate: true },
)

const zones = computed(() =>
  geometry.value ? deriveDefaultZones(safeGeometry(geometry.value)) : [],
)
const layout = computed<GreenhouseLayoutInput | null>(() => {
  if (!model.value || !geometry.value || zones.value.length === 0) return null
  const nextGeometry = { ...safeGeometry(geometry.value), geometry_is_estimate: true }
  const existing = asPlacementInput(model.value).map(
    (item) => placementOverrides.value[item.device_id] ?? item,
  )
  const placements = deriveDefaultDevicePlacements(
    { geometry: nextGeometry, zones: zones.value, placements: existing },
    model.value.devices,
    model.value.sensorChannels,
    existing,
  )
  return { geometry: nextGeometry, zones: zones.value, placements }
})
const issues = computed(() =>
  layout.value && geometry.value
    ? validateGreenhouseLayout({
        ...layout.value,
        geometry: {
          ...layout.value.geometry,
          ...geometry.value,
          usable_width_m: layout.value.geometry.usable_width_m,
          geometry_is_estimate: true,
        },
      })
    : [],
)
const displayModel = computed<GreenhouseModel | null>(() => {
  if (!model.value || !layout.value) return null
  const ids = new Map(model.value.zones.map(({ id, code }) => [code, id]))
  return {
    ...model.value,
    greenhouse: { ...model.value.greenhouse, ...layout.value.geometry },
    zones: layout.value.zones.map((zone, index) => ({
      ...zone,
      id: ids.get(zone.code) ?? `draft-${zone.code}`,
      greenhouse_id: model.value!.greenhouse.id,
      created_at: model.value!.greenhouse.created_at,
      display_order: index,
    })),
    placements: layout.value.placements.map((placement) => ({
      ...placement,
      greenhouse_id: model.value!.greenhouse.id,
      zone_id: placement.zone_code ? (ids.get(placement.zone_code) ?? null) : null,
      updated_at: model.value!.greenhouse.updated_at,
    })),
  }
})
const generatedSnapshot = computed(() =>
  displayModel.value
    ? buildSimulationSnapshot(
        displayModel.value,
        scenario.value,
        new Date('2026-11-19T08:00:00.000Z'),
        DEFAULT_SIMULATION_CONFIG,
      )
    : null,
)
const simulation = computed(() =>
  snapshot.value?.scenario === scenario.value ? snapshot.value : generatedSnapshot.value,
)
const selectedDevice = computed(
  () => model.value?.devices.find(({ id }) => id === selectedDeviceId.value) ?? null,
)
const selectedPlacement = computed(
  () =>
    layout.value?.placements.find(({ device_id }) => device_id === selectedDeviceId.value) ?? null,
)
const deviceStates = computed(
  () => new Map((simulation.value?.deviceStates ?? []).map((state) => [state.device_id, state])),
)
const placements = computed(
  () =>
    new Map((layout.value?.placements ?? []).map((placement) => [placement.device_id, placement])),
)
const readings = computed(
  () =>
    new Map(
      (simulation.value?.readings ?? []).map((reading) => [
        reading.device_id + ':' + reading.metric,
        reading,
      ]),
    ),
)
const actuatorStates = computed(
  () => new Map((simulation.value?.actuatorStates ?? []).map((state) => [state.device_id, state])),
)
const usableWidth = computed(() => layout.value?.geometry.usable_width_m ?? 0)
const unresolvedCount = computed(
  () => simulation.value?.alarms.filter(({ status }) => status !== 'resolved').length ?? 0,
)
const crossSectionZones = computed(
  () =>
    layout.value?.zones.filter(({ zone_type }) => zone_type === 'bed' || zone_type === 'workway') ??
    [],
)
const bedZones = computed(() =>
  crossSectionZones.value.filter(({ zone_type }) => zone_type === 'bed'),
)
const workwayZones = computed(() =>
  crossSectionZones.value.filter(({ zone_type }) => zone_type === 'workway'),
)
const zoneIssue = computed(() =>
  issues.value.find(({ field }) => field === 'usable_width_m' || field === 'zones'),
)
const crossSectionDescription = computed(() =>
  [
    '横向空间示意，从后墙到前端放风区',
    `后墙通道 ${geometry.value?.rear_aisle_width_m.toFixed(1)} 米`,
    `${bedZones.value.length} 条栽培垄，每垄宽 ${geometry.value?.bed_width_m.toFixed(1)} 米`,
    workwayZones.value.length > 0
      ? `${workwayZones.value.length} 条垄间作业道，每条宽 ${workwayZones.value[0]?.width_m.toFixed(1)} 米`
      : '没有垄间作业道',
    `前端放风预留区 ${geometry.value?.front_vent_reserve_width_m.toFixed(1)} 米`,
  ].join('；'),
)

const pageModel = computed(() => model.value!)
const pageGeometry = computed(() => geometry.value!)
const pageLayout = computed(() => layout.value!)
const pageDisplayModel = computed(() => displayModel.value!)
const pageSimulation = computed(() => simulation.value!)

function modelGeometry(greenhouse: GreenhouseModel['greenhouse']): GreenhouseGeometryInput {
  return {
    total_span_m: greenhouse.total_span_m,
    usable_width_m: greenhouse.usable_width_m,
    length_m: greenhouse.length_m,
    bed_count: greenhouse.bed_count,
    bed_width_m: greenhouse.bed_width_m,
    bed_height_m: greenhouse.bed_height_m,
    rear_aisle_width_m: greenhouse.rear_aisle_width_m,
    inter_bed_aisle_width_m: greenhouse.inter_bed_aisle_width_m,
    front_vent_reserve_width_m: greenhouse.front_vent_reserve_width_m,
    rear_wall_height_m: greenhouse.rear_wall_height_m,
    front_eave_height_m: greenhouse.front_eave_height_m,
    ridge_height_m: greenhouse.ridge_height_m,
    crop_canopy_height_m: greenhouse.crop_canopy_height_m,
    plant_rows_per_bed: greenhouse.plant_rows_per_bed,
    plant_row_spacing_m: greenhouse.plant_row_spacing_m,
    plant_spacing_m: greenhouse.plant_spacing_m,
    geometry_is_estimate: true,
  }
}

function asPlacementInput(currentModel: GreenhouseModel): DevicePlacementInput[] {
  return currentModel.placements.map(({ zone_code, ...placement }) => ({ ...placement, zone_code }))
}

function safeGeometry(input: GreenhouseGeometryInput): GreenhouseGeometryInput {
  const clamp = (value: number, min: number, max: number) =>
    Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min
  const bedCount = Number.isInteger(input.bed_count) ? clamp(input.bed_count, 1, 20) : 1
  const rear = clamp(input.rear_aisle_width_m, 0.1, 10)
  const bed = clamp(input.bed_width_m, 0.1, 5)
  const workway = clamp(input.inter_bed_aisle_width_m, 0.1, 5)
  const reserve = clamp(input.front_vent_reserve_width_m, 0.1, 10)
  return {
    ...input,
    bed_count: bedCount,
    length_m: clamp(input.length_m, 0.1, 500),
    usable_width_m: clamp(rear + bedCount * bed + (bedCount - 1) * workway + reserve, 0.1, 50),
    rear_aisle_width_m: rear,
    bed_width_m: bed,
    inter_bed_aisle_width_m: workway,
    front_vent_reserve_width_m: reserve,
    ridge_height_m: clamp(input.ridge_height_m, 0.2, 15),
  }
}

function fieldAriaLabel(key: EditableGeometryKey, label: string): string {
  return key === 'bed_count'
    ? '垄数'
    : key === 'length_m'
      ? '棚长（米）'
      : key === 'total_span_m'
        ? '总跨度（米）'
        : label
}

function geometryLimit(key: EditableGeometryKey) {
  return GREENHOUSE_GEOMETRY_LIMITS[key]
}

function numberValue(value: number | null | undefined) {
  return typeof value === 'number' && Number.isFinite(value) ? value : ''
}

function issueFor(field: string) {
  return issues.value.find((issue) => issue.field === field)
}

function changeGeometry(key: EditableGeometryKey, value: string) {
  saveMessage.value = ''
  snapshot.value = null
  if (geometry.value)
    geometry.value = { ...geometry.value, [key]: value === '' ? Number.NaN : Number(value) }
}

function changePlacement(key: CoordinateKey | 'zone_code', value: string) {
  if (!selectedDevice.value || !selectedPlacement.value) return
  const nextValue = key === 'zone_code' ? value : value === '' ? Number.NaN : Number(value)
  placementOverrides.value = {
    ...placementOverrides.value,
    [selectedDevice.value.id]: {
      ...selectedPlacement.value,
      [key]: nextValue,
      position_source: 'manual',
      placement_status: 'proposed',
    },
  }
  saveMessage.value = ''
}

async function saveLayout() {
  if (!layout.value || issues.value.length > 0 || saving.value) return
  const requestedLayout = layout.value
  saving.value = true
  saveMessage.value = ''
  try {
    await saveGreenhouseLayout(greenhouseId.value, requestedLayout)
    let savedModel: GreenhouseModel
    try {
      savedModel = await loadGreenhouseModel(greenhouseId.value)
    } catch (error) {
      const reason = error instanceof Error ? error.message : '温室模型读取失败'
      saveMessage.value = `布局已保存，但重新读取失败：${reason}`
      return
    }
    if (!layoutMatchesModel(requestedLayout, savedModel)) {
      saveMessage.value = '数据库回读与本次布局不一致，草稿已保留；请重试保存。'
      return
    }
    model.value = savedModel
    geometry.value = modelGeometry(savedModel.greenhouse)
    placementOverrides.value = {}
    selectedDeviceId.value = null
    snapshot.value = null
    saveMessage.value = '布局已保存到本地 Supabase'
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === '42501') {
      saveMessage.value = '本地运维权限验证失败：请将当前登录账号加入本地运维白名单后重试。'
    } else {
      saveMessage.value = error instanceof Error ? error.message : '布局保存失败'
    }
  } finally {
    saving.value = false
  }
}

async function uploadSimulation() {
  if (!displayModel.value || uploadingSimulation.value) return
  uploadingSimulation.value = true
  simulationUploadMessage.value = ''
  const nextSnapshot = buildSimulationSnapshot(
    displayModel.value,
    scenario.value,
    new Date(),
    DEFAULT_SIMULATION_CONFIG,
  )
  try {
    const count = await saveSimulatedSnapshot(greenhouseId.value, nextSnapshot)
    snapshot.value = nextSnapshot
    lastUploadedAt.value = nextSnapshot.simulatedAt
    simulationUploadMessage.value = `已上传 ${count} 条模拟读数；旧的模拟批次已替换。`
  } catch (error) {
    simulationUploadMessage.value = error instanceof Error ? error.message : '模拟数据上传失败。'
  } finally {
    uploadingSimulation.value = false
  }
}

function resetDraft() {
  if (!model.value) return
  geometry.value = modelGeometry(model.value.greenhouse)
  placementOverrides.value = {}
  saveMessage.value = '已还原数据库估算尺寸'
}

function transitionAlarm(alarmId: string, action: 'acknowledge' | 'resolve') {
  if (!simulation.value || !model.value) return
  try {
    snapshot.value = transitionSimulatedAlarm(
      simulation.value,
      alarmId,
      action,
      model.value.greenhouse.responsible_person || '本地模拟值守员',
    )
  } catch {
    saveMessage.value = '模拟告警状态已变化，请重新选择情境。'
  }
}

function retryLoad() {
  retryCount.value += 1
}

function displayTime(iso: string) {
  return new Date(iso).toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

function coordinateMax(key: CoordinateKey) {
  return key === 'x_m'
    ? pageGeometry.value.length_m
    : key === 'y_m'
      ? usableWidth.value
      : pageGeometry.value.ridge_height_m
}

function placementDescription(placement: DevicePlacementInput | undefined) {
  if (!placement || placement.placement_status === 'unplaced') return '待布点'
  return `${placement.zone_code ?? '未关联区域'} · ${placement.x_m?.toFixed(1)}m / ${placement.y_m?.toFixed(2)}m / ${placement.z_m?.toFixed(2)}m`
}

function assetValue(deviceId: string) {
  const device = pageModel.value.devices.find(({ id }) => id === deviceId)
  const state = deviceStates.value.get(deviceId)
  if (device?.device_type === 'actuator') {
    const value = actuatorStates.value.get(deviceId)?.state
    return value === 'on' ? '运行（模拟）' : value === 'off' ? '关闭（模拟）' : '自动（模拟）'
  }
  if (state?.status === 'offline') return '离线'
  const channel = pageModel.value.sensorChannels.find(({ device_id }) => device_id === deviceId)
  const reading = channel ? readings.value.get(`${deviceId}:${channel.metric}`) : undefined
  return reading ? `${reading.value}${reading.unit}` : '—'
}

function isErrorMessage(message: string) {
  return message.includes('失败') || message.includes('只能') || message.includes('权限')
}
</script>
