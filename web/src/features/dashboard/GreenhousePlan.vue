<template>
  <div v-if="!currentResource" class="greenhouse-plan-state" role="status">
    正在读取已保存的温室布局
  </div>
  <div
    v-else-if="currentResource.error || !currentResource.model"
    class="greenhouse-plan-state is-error"
    role="alert"
  >
    {{ currentResource.error?.message ?? '温室空间模型加载失败' }}
  </div>
  <section v-else aria-labelledby="greenhouse-plan-title" class="greenhouse-plan">
    <header class="greenhouse-plan-heading">
      <div>
        <h2 id="greenhouse-plan-title">大棚平面图</h2>
        <p>
          东西向 {{ greenhouse.length_m }}m · 棚内净宽 {{ greenhouse.usable_width_m.toFixed(1) }}m
        </p>
      </div>
      <span class="greenhouse-plan-estimate">估算点位 · 非现场安装状态</span>
    </header>

    <div class="greenhouse-plan-workspace">
      <div class="greenhouse-plan-map-column">
        <div aria-label="点位类别" class="greenhouse-plan-filters" role="group">
          <button
            v-for="option in layerOptions"
            :key="option.id"
            type="button"
            :aria-label="`${option.label} ${countByLayer(points, option.id)}`"
            :aria-pressed="layer === option.id"
            :class="{ 'is-active': layer === option.id }"
            @click="selectLayer(option.id)"
          >
            {{ option.label }} {{ countByLayer(points, option.id) }}
          </button>
        </div>

        <div class="greenhouse-plan-scroll">
          <div aria-label="温室估算布点图" class="greenhouse-plan-canvas" role="group">
            <div aria-hidden="true" class="greenhouse-plan-axis">
              <span
                v-for="meter in ticks"
                :key="meter"
                :style="{ left: `${(meter / greenhouse.length_m) * 100}%` }"
                >{{ axisLabel(meter) }}</span
              >
            </div>
            <div
              class="greenhouse-plan-board"
              :aria-label="`温室俯视布局，长度方向${greenhouse.length_m}米，净宽方向${greenhouse.usable_width_m}米`"
              role="group"
            >
              <div
                v-for="band in bands"
                :key="band.id"
                aria-hidden="true"
                class="greenhouse-plan-band"
                :class="`is-${band.kind}`"
                :style="bandPosition(band)"
              >
                <span>{{ band.label }}</span>
              </div>
              <button
                v-for="point in visiblePoints"
                :key="point.id"
                class="greenhouse-plan-marker"
                :class="[`is-${point.layer}`, { 'is-selected': selectedPointId === point.id }]"
                :style="pointPosition(point)"
                :aria-label="`${point.name}，估算点位，沿东西方向约 ${point.xM}m · ${point.location}`"
                :aria-pressed="selectedPointId === point.id"
                :title="`${point.name} · 估算点位`"
                type="button"
                @click="selectedPointId = point.id"
              >
                <component
                  :is="point.icon"
                  aria-hidden="true"
                  class="dashboard-icon dashboard-icon-tiny"
                />
                <span class="visually-hidden">估算点位</span>
              </button>
            </div>
          </div>
        </div>

        <div class="greenhouse-plan-map-meta">
          <span>后墙 / 北侧</span>
          <span>纵向放大示意</span>
          <span>前端放风区 / 南侧</span>
        </div>
        <ul aria-label="点位图例" class="greenhouse-plan-legend">
          <li><span class="is-sensors" />监测点 {{ totalCounts.sensors }}</li>
          <li><span class="is-controls" />控制点 {{ totalCounts.controls }}</li>
          <li><span class="is-network" />通信点 {{ totalCounts.network }}</li>
          <li v-if="unplacedCount > 0">{{ unplacedCount }} 台设备未布点</li>
        </ul>
      </div>

      <aside aria-label="估算点位详情" aria-live="polite" class="greenhouse-plan-detail">
        <template v-if="selectedPoint">
          <div class="greenhouse-plan-detail-mark" :class="`is-${selectedPoint.layer}`">
            <component
              :is="selectedPoint.icon"
              aria-hidden="true"
              class="dashboard-icon dashboard-icon-large"
            />
          </div>
          <span class="greenhouse-plan-detail-kind"
            >{{ layerLabels[selectedPoint.layer] }} · 估算</span
          >
          <h3>{{ selectedPoint.name }}</h3>
          <p>{{ selectedPoint.purpose }}</p>
          <dl>
            <div>
              <dt>建议位置</dt>
              <dd>{{ selectedPoint.location }}</dd>
            </div>
            <div>
              <dt>坐标</dt>
              <dd>{{ selectedPoint.xM }}m × {{ selectedPoint.yM.toFixed(2) }}m</dd>
            </div>
          </dl>
          <p class="greenhouse-plan-detail-note">位置待现场确认，不代表设备已安装或在线。</p>
        </template>
        <template v-else>
          <span class="greenhouse-plan-detail-kind">棚体与布点估算</span>
          <h3>{{ greenhouse.name }}</h3>
          <p>
            冬暖日光温室，东西走向，棚长{{ greenhouse.length_m }}m，棚内净宽{{
              greenhouse.usable_width_m.toFixed(1)
            }}m。
          </p>
          <dl>
            <div>
              <dt>栽培区</dt>
              <dd>
                {{ bands.filter(({ kind }) => kind === 'bed').length }}垄 ·
                {{ greenhouse.plant_rows_per_bed }}行番茄
              </dd>
            </div>
            <div>
              <dt>已布监测点</dt>
              <dd>{{ totalCounts.sensors }}处估算</dd>
            </div>
            <div>
              <dt>已布控制点</dt>
              <dd>{{ totalCounts.controls }}处估算</dd>
            </div>
            <div>
              <dt>已布通信点</dt>
              <dd>{{ totalCounts.network }}处估算</dd>
            </div>
          </dl>
          <p class="greenhouse-plan-detail-note">所有设备坐标为估算值，需现场核实。</p>
        </template>
      </aside>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch, type Component } from 'vue'
import {
  Connection,
  Crop,
  Cpu,
  Drizzling,
  Odometer,
  Sunny,
  WindPower,
} from '@element-plus/icons-vue'
import { loadGreenhouseModel } from '@/features/greenhouse/api'
import type { Device, DevicePlacement, GreenhouseZone, Metric } from '@/features/dashboard/types'
import type { GreenhouseModel } from '@/features/greenhouse/types'

type PlanLayer = 'all' | 'sensors' | 'controls' | 'network'
type PointLayer = Exclude<PlanLayer, 'all'>
type PlanPoint = {
  id: string
  code: string
  name: string
  layer: PointLayer
  icon: Component
  xM: number
  yM: number
  location: string
  purpose: string
}
type PlanBand = {
  id: string
  label: string
  startM: number
  depthM: number
  kind: 'aisle' | 'bed' | 'workway' | 'vent'
}
type Resource = { greenhouseId: string; model?: GreenhouseModel; error?: Error }

const props = defineProps<{ greenhouseId: string }>()
const layerOptions: Array<{ id: PlanLayer; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'sensors', label: '监测设备' },
  { id: 'controls', label: '控制设备' },
  { id: 'network', label: '通信设备' },
]
const layerLabels: Record<PointLayer, string> = {
  sensors: '监测设备',
  controls: '控制设备',
  network: '通信设备',
}
const metricLabels: Record<Metric, string> = {
  air_temperature: '空气温度',
  air_humidity: '相对湿度',
  soil_moisture: '土壤水分',
  light_intensity: '冠层照度',
}

const resource = ref<Resource | null>(null)
const layer = ref<PlanLayer>('all')
const selectedPointId = ref<string | null>(null)
let requestRevision = 0

watch(
  () => props.greenhouseId,
  async (greenhouseId) => {
    const revision = ++requestRevision
    resource.value = null
    selectedPointId.value = null
    try {
      const model = await loadGreenhouseModel(greenhouseId)
      if (revision === requestRevision) resource.value = { greenhouseId, model }
    } catch (reason) {
      if (revision === requestRevision) {
        resource.value = {
          greenhouseId,
          error: reason instanceof Error ? reason : new Error('温室空间模型加载失败'),
        }
      }
    }
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  requestRevision += 1
})

const currentResource = computed(() =>
  resource.value?.greenhouseId === props.greenhouseId ? resource.value : null,
)
const model = computed(() => currentResource.value?.model ?? null)
const greenhouse = computed(() => model.value!.greenhouse)
const bands = computed(() => makeBands(model.value!))
const points = computed(() => makePoints(model.value!))
const visiblePoints = computed(() =>
  layer.value === 'all'
    ? points.value
    : points.value.filter(({ layer: pointLayer }) => pointLayer === layer.value),
)
const selectedPoint = computed(() => points.value.find(({ id }) => id === selectedPointId.value))
const ticks = computed(() => getAxisTicks(greenhouse.value.length_m))
const totalCounts = computed(() => ({
  sensors: model.value!.devices.filter((device) => pointLayer(device) === 'sensors').length,
  controls: model.value!.devices.filter((device) => pointLayer(device) === 'controls').length,
  network: model.value!.devices.filter((device) => pointLayer(device) === 'network').length,
}))
const unplacedCount = computed(() => model.value!.devices.length - points.value.length)

function pointLayer(device: Device): PointLayer {
  if (device.device_type === 'gateway') return 'network'
  if (device.device_type === 'actuator') return 'controls'
  return 'sensors'
}

function pointIcon(device: Device, currentModel: GreenhouseModel): Component {
  if (device.device_type === 'gateway') return Connection
  if (device.actuator_type === 'circulation_fan' || device.actuator_type === 'vent_drive')
    return WindPower
  if (device.actuator_type === 'irrigation_valve' || device.actuator_type === 'water_pump')
    return Drizzling
  const metrics = currentModel.sensorChannels
    .filter(({ device_id }) => device_id === device.id)
    .map(({ metric }) => metric)
  if (metrics.includes('soil_moisture')) return Crop
  if (metrics.includes('light_intensity')) return Sunny
  if (metrics.includes('air_temperature')) return Odometer
  return Cpu
}

function pointPurpose(device: Device, currentModel: GreenhouseModel) {
  if (device.device_type === 'gateway') return '汇聚棚内 ZigBee 传感节点数据'
  if (device.actuator_type === 'irrigation_valve') return '控制对应栽培区灌溉支路（模拟设备）'
  if (device.actuator_type === 'water_pump') return '为灌溉支路提供水源（模拟设备）'
  if (device.actuator_type === 'vent_drive') return '驱动温室放风机构（模拟设备）'
  if (device.actuator_type === 'circulation_fan') return '改善棚内空气流动（模拟设备）'
  const metrics = [
    ...new Set(
      currentModel.sensorChannels
        .filter(({ device_id }) => device_id === device.id)
        .map(({ metric }) => metric),
    ),
  ]
  return metrics.length > 0
    ? metrics.map((metric) => metricLabels[metric]).join('、')
    : '采集温室环境数据'
}

function bandKind(zone: GreenhouseZone): PlanBand['kind'] | null {
  if (zone.zone_type === 'rear_aisle') return 'aisle'
  if (zone.zone_type === 'bed') return 'bed'
  if (zone.zone_type === 'workway') return 'workway'
  if (zone.zone_type === 'vent_reserve') return 'vent'
  return null
}

function makeBands(currentModel: GreenhouseModel): PlanBand[] {
  const beds = currentModel.zones.filter(({ zone_type }) => zone_type === 'bed')
  return [...currentModel.zones]
    .sort((a, b) => a.display_order - b.display_order)
    .flatMap((zone) => {
      const kind = bandKind(zone)
      if (!kind) return []
      const widthMm = Math.round(zone.width_m * 1000)
      let label = `${zone.name} · ${widthMm} mm`
      if (kind === 'bed') {
        const bedNumber = beds.findIndex(({ id }) => id === zone.id) + 1
        label = `栽培垄 ${String(bedNumber).padStart(2, '0')} · ${widthMm} mm · ${currentModel.greenhouse.plant_rows_per_bed}行番茄`
      } else if (kind === 'workway') {
        label = `${widthMm} mm 作业道`
      } else if (kind === 'vent') {
        label = `前端放风预留 · ${widthMm} mm`
      }
      return [{ id: zone.id, label, startM: zone.y_start_m, depthM: zone.width_m, kind }]
    })
}

function makePoints(currentModel: GreenhouseModel): PlanPoint[] {
  const devices = new Map(currentModel.devices.map((device) => [device.id, device]))
  const zones = new Map(currentModel.zones.map((zone) => [zone.id, zone]))
  return currentModel.placements.flatMap(
    (placement: DevicePlacement & { zone_code: string | null }) => {
      if (
        placement.placement_status === 'unplaced' ||
        placement.x_m === null ||
        placement.y_m === null
      )
        return []
      const device = devices.get(placement.device_id)
      if (!device) return []
      const zone = placement.zone_id ? zones.get(placement.zone_id) : null
      return [
        {
          id: device.id,
          code: device.code,
          name: device.name,
          layer: pointLayer(device),
          icon: pointIcon(device, currentModel),
          xM: placement.x_m,
          yM: placement.y_m,
          location: placement.location_note || zone?.name || zone?.code || '温室内估算位置',
          purpose: pointPurpose(device, currentModel),
        },
      ]
    },
  )
}

function getAxisTicks(lengthM: number) {
  const step = lengthM <= 30 ? 5 : lengthM <= 100 ? 20 : 50
  const values = Array.from({ length: Math.floor(lengthM / step) + 1 }, (_, index) => index * step)
  if (values[values.length - 1] !== lengthM) values.push(lengthM)
  return values
}

function countByLayer(values: PlanPoint[], selectedLayer: PlanLayer) {
  return selectedLayer === 'all'
    ? values.length
    : values.filter(({ layer: pointLayerValue }) => pointLayerValue === selectedLayer).length
}

function selectLayer(selectedLayer: PlanLayer) {
  layer.value = selectedLayer
  selectedPointId.value = null
}

function pointPosition(point: PlanPoint) {
  return {
    left: `${(point.xM / greenhouse.value.length_m) * 100}%`,
    top: `${(point.yM / greenhouse.value.usable_width_m) * 100}%`,
  }
}

function bandPosition(band: PlanBand) {
  return {
    top: `${(band.startM / greenhouse.value.usable_width_m) * 100}%`,
    height: `${(band.depthM / greenhouse.value.usable_width_m) * 100}%`,
  }
}

function axisLabel(meter: number) {
  return meter === 0 ? '西端' : meter === greenhouse.value.length_m ? `东端 ${meter}m` : `${meter}m`
}
</script>
