<template>
  <div :class="['greenhouse-scene', className]">
    <canvas
      ref="canvas"
      aria-label="可旋转缩放的番茄温室三维模型"
      class="greenhouse-scene-canvas"
      data-testid="greenhouse-canvas"
      :data-scene-error="sceneDiagnostic ?? undefined"
      role="img"
      @click="selectDevice"
      @pointerleave="clearHover"
      @pointermove="hoverDevice"
    />
    <div
      v-if="hoveredDevice && hoveredPlacement"
      :aria-label="`${hoveredDevice.name}点位说明`"
      class="greenhouse-device-tooltip"
      data-testid="greenhouse-device-tooltip"
      role="tooltip"
      :style="{ left: `${hover?.x ?? 0}px`, top: `${hover?.y ?? 0}px` }"
    >
      <strong>{{ hoveredDevice.name }}</strong>
      <span>{{ purpose(hoveredDevice.id) }}</span>
      <small
        >{{ hoveredZone?.name ?? hoveredPlacement.zone_code ?? '未关联区域' }} ·
        {{ hoveredPlacement.x_m }}m / {{ hoveredPlacement.y_m?.toFixed(2) }}m /
        {{ hoveredPlacement.z_m?.toFixed(2) }}m</small
      >
      <small
        >型号参考：{{ hoveredDevice.hardware_model }} ·
        {{ deviceStateLabel(hoveredDevice.id) }}</small
      >
    </div>
    <div v-if="sceneError" class="greenhouse-scene-fallback" role="status">
      <p>{{ sceneError }}</p>
    </div>
    <span v-else class="greenhouse-scene-unit">单位：米 · 参数估算模型</span>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type {
  DevicePlacementRecord,
  GreenhouseModel,
  SimulatedDeviceState,
} from '@/features/greenhouse/types'
import {
  createGreenhouseScene,
  type GreenhouseSceneHandle,
  type SceneLayerVisibility,
} from '@/features/greenhouse/sceneFactory'

const props = withDefaults(
  defineProps<{
    model: GreenhouseModel
    visibleLayers: SceneLayerVisibility
    simulatedDeviceStates: SimulatedDeviceState[]
    selectedDeviceId: string | null
    reducedDetail?: boolean
    className?: string
  }>(),
  {
    reducedDetail: false,
    className: '',
  },
)
const emit = defineEmits<{
  deviceSelect: [deviceId: string]
  deviceHover: [deviceId: string | null, cursor: { x: number; y: number } | null]
}>()

const canvas = ref<HTMLCanvasElement | null>(null)
const hover = ref<{ deviceId: string; x: number; y: number } | null>(null)
const sceneError = ref<string | null>(null)
const sceneDiagnostic = ref<string | null>(null)
let scene: GreenhouseSceneHandle | null = null

const metricLabels: Record<string, string> = {
  air_temperature: '空气温度',
  air_humidity: '相对湿度',
  soil_moisture: '土壤水分',
  light_intensity: '冠层照度',
}

const hoveredDevice = computed(() => {
  const deviceId = hover.value?.deviceId
  return deviceId ? (props.model.devices.find(({ id }) => id === deviceId) ?? null) : null
})
const hoveredPlacement = computed<DevicePlacementRecord | null>(() => {
  const deviceId = hover.value?.deviceId
  return deviceId
    ? (props.model.placements.find(({ device_id }) => device_id === deviceId) ?? null)
    : null
})
const hoveredZone = computed(() => {
  const zoneId = hoveredPlacement.value?.zone_id
  const zoneCode = hoveredPlacement.value?.zone_code
  return props.model.zones.find((zone) => zone.id === zoneId || zone.code === zoneCode)
})

onMounted(() => {
  if (!canvas.value) return
  try {
    scene = createGreenhouseScene(canvas.value, props.model, {
      reducedDetail: props.reducedDetail,
      visibleLayers: props.visibleLayers,
      simulatedDeviceStates: props.simulatedDeviceStates,
    })
  } catch (error) {
    sceneDiagnostic.value =
      error instanceof Error ? error.message : 'unknown WebGL initialization error'
    sceneError.value = '此浏览器无法创建 WebGL 场景。可继续使用下方尺寸、模拟情境和设备清单。'
  }
})

watch(
  () => props.model,
  (model) => scene?.updateModel(model),
)
watch(
  () => props.visibleLayers,
  (layers) => scene?.setVisibleLayers(layers),
  { deep: true },
)
watch(
  () => props.simulatedDeviceStates,
  (states) => scene?.updateOperationalStates(states),
  { deep: true },
)
watch(
  () => props.selectedDeviceId,
  (deviceId) => scene?.setSelectedDevice(deviceId),
)

onBeforeUnmount(() => {
  scene?.dispose()
  scene = null
})

function purpose(deviceId: string): string {
  const device = props.model.devices.find(({ id }) => id === deviceId)
  if (!device) return '温室设备'
  if (device.device_type === 'gateway') return '汇聚棚内 ZigBee 节点数据'
  if (device.actuator_type === 'irrigation_valve') return '控制灌溉支路（模拟）'
  if (device.actuator_type === 'water_pump') return '提供灌溉水源（模拟）'
  if (device.actuator_type === 'vent_drive') return '驱动放风机构（模拟）'
  if (device.actuator_type === 'circulation_fan') return '改善棚内空气流动（模拟）'
  const metrics = [
    ...new Set(
      props.model.sensorChannels
        .filter(({ device_id }) => device_id === deviceId)
        .map(({ metric }) => metric),
    ),
  ]
  return metrics.length > 0
    ? metrics.map((metric) => metricLabels[metric] ?? metric).join('、')
    : '采集温室环境数据'
}

function deviceStateLabel(deviceId: string): string {
  const state = props.simulatedDeviceStates.find(({ device_id }) => device_id === deviceId)
  return state ? `${state.status === 'offline' ? '离线' : '在线'}（模拟）` : '模拟/未接入'
}

function hoverDevice(event: PointerEvent) {
  if (event.pointerType === 'touch' || event.buttons > 0) {
    clearHover()
    return
  }
  const deviceId = scene?.pickDeviceAt(event.clientX, event.clientY)
  const target = event.currentTarget as HTMLCanvasElement | null
  if (!target) return
  const rect = target.getBoundingClientRect()
  if (!deviceId || !props.model.placements.some(({ device_id }) => device_id === deviceId)) {
    clearHover()
    return
  }
  const x = event.clientX - rect.left
  const y = event.clientY - rect.top
  hover.value = {
    deviceId,
    x: Math.max(8, Math.min(x + 14, rect.width - 284)),
    y: Math.max(8, Math.min(y + 14, rect.height - 150)),
  }
  emit('deviceHover', deviceId, { x, y })
}

function selectDevice(event: MouseEvent) {
  const deviceId = scene?.pickDeviceAt(event.clientX, event.clientY)
  if (deviceId) emit('deviceSelect', deviceId)
}

function clearHover() {
  hover.value = null
  emit('deviceHover', null, null)
}
</script>
