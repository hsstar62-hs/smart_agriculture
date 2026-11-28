<template>
  <div class="greenhouse-scene">
    <canvas
      ref="canvas"
      aria-label="可旋转缩放的番茄温室三维模型"
      class="greenhouse-scene-canvas"
      role="img"
      @click="selectDevice"
      @pointerleave="clearHover"
      @pointermove="hoverDevice"
    />
    <div v-if="hoveredDevice" class="greenhouse-device-tooltip" role="tooltip">
      <strong>{{ hoveredDevice.name }}</strong>
      <span>{{
        hoveredDevice.device_type === 'gateway'
          ? '汇聚棚内 ZigBee 节点数据'
          : hoveredDevice.device_type === 'actuator'
            ? '控制设备（模拟）'
            : channelPurpose(hoveredDevice.id)
      }}</span>
      <small>{{ hoveredDevice.hardware_model }} · 模拟/未接入</small>
    </div>
    <div v-if="error" class="greenhouse-scene-fallback" role="status">
      三维场景暂不可用，设备与空间样例仍可查看。
    </div>
    <span v-else class="greenhouse-scene-unit">单位：米 · 参数估算模型</span>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import {
  greenhousePreviewModel,
  previewSceneLayers,
} from '@/features/preview/GreenhousePreviewModel'
import type { SimulatedDeviceState } from '@/features/greenhouse/types'
import {
  createGreenhouseScene,
  type GreenhouseSceneHandle,
} from '@/features/greenhouse/sceneFactory'

const emit = defineEmits<{ selectDevice: [id: string] }>()
const canvas = ref<HTMLCanvasElement | null>(null)
const hoveredDevice = ref<(typeof greenhousePreviewModel.devices)[number] | null>(null)
const error = ref(false)
let scene: GreenhouseSceneHandle | null = null
const simulatedDeviceStates: SimulatedDeviceState[] = greenhousePreviewModel.devices.map(
  (device) => ({
    device_id: device.id,
    status: device.status === 'offline' ? 'offline' : 'online',
    simulated_at: '2026-11-25T10:42:08+08:00',
    minutes_since_seen: device.status === 'offline' ? 21 : 0,
    source: 'simulated',
  }),
)

onMounted(() => {
  if (!canvas.value) return
  try {
    scene = createGreenhouseScene(canvas.value, greenhousePreviewModel, {
      reducedDetail: true,
      visibleLayers: previewSceneLayers,
      simulatedDeviceStates,
    })
  } catch {
    error.value = true
  }
})

onBeforeUnmount(() => {
  scene?.dispose()
  scene = null
})

function channelPurpose(deviceId: string) {
  const channels = greenhousePreviewModel.sensorChannels.filter(
    (channel) => channel.device_id === deviceId,
  )
  const labels: Record<string, string> = {
    air_temperature: '空气温度',
    air_humidity: '相对湿度',
    light_intensity: '冠层照度',
    soil_moisture: '土壤水分',
  }
  return (
    channels
      .map((channel) => labels[channel.metric])
      .filter(Boolean)
      .join('、') || '采集温室环境数据'
  )
}

function hoverDevice(event: PointerEvent) {
  if (event.pointerType === 'touch' || event.buttons > 0) {
    hoveredDevice.value = null
    return
  }
  const id = scene?.pickDeviceAt(event.clientX, event.clientY)
  hoveredDevice.value = greenhousePreviewModel.devices.find((device) => device.id === id) ?? null
}

function selectDevice(event: MouseEvent) {
  const id = scene?.pickDeviceAt(event.clientX, event.clientY)
  if (id) emit('selectDevice', id)
}

function clearHover() {
  hoveredDevice.value = null
}
</script>
