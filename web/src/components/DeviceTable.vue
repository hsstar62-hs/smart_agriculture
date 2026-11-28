<template>
  <section
    aria-labelledby="devices-heading"
    class="data-panel device-panel"
    :class="{ 'device-panel-compact': maxRows !== undefined }"
  >
    <div class="section-heading">
      <h2 id="devices-heading">设备状态</h2>
      <div class="device-heading-actions">
        <span class="section-caption">共 {{ devices.length }} 台</span>
        <RouterLink v-if="viewAllHref" :to="viewAllHref"> 查看全部设备 </RouterLink>
      </div>
    </div>

    <div v-if="devices.length === 0" class="panel-empty">暂无设备记录</div>
    <div v-else class="device-table-wrap" tabindex="0" aria-label="设备状态表，可横向滚动">
      <table>
        <thead>
          <tr>
            <th scope="col">设备</th>
            <th class="device-type-column" scope="col">类型</th>
            <th scope="col">状态</th>
            <th class="device-signal-column" scope="col">信号 / 最近上报</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="device in visibleDevices" :key="device.id">
            <td>
              <span class="device-name">{{ device.name }}</span>
              <span class="device-code">{{ device.code }}</span>
            </td>
            <td class="device-type-column">
              {{ deviceTypeLabels[device.device_type] }}
            </td>
            <td>
              <span
                class="status-badge"
                :class="`status-${device.status_source === 'inventory' ? 'unconnected' : device.status}`"
              >
                <span aria-hidden="true" class="status-dot" />
                {{ deviceStatusLabel(device) }}
              </span>
            </td>
            <td class="device-signal-column">
              <span>{{
                device.signal_strength_dbm === null ? '—' : `${device.signal_strength_dbm} dBm`
              }}</span>
              <span class="device-last-seen">{{ formatLastSeen(device.last_seen_at) }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Device } from '@/features/dashboard/types'

const props = defineProps<{
  devices: Device[]
  maxRows?: number
  viewAllHref?: string
}>()

const visibleDevices = computed(() =>
  props.maxRows === undefined ? props.devices : props.devices.slice(0, props.maxRows),
)

const statusLabels: Record<Device['status'], string> = {
  online: '在线',
  offline: '离线',
  maintenance: '维护中',
}

const deviceTypeLabels: Record<Device['device_type'], string> = {
  gateway: '网关',
  sensor_node: '采集节点',
  actuator: '执行器',
}

function deviceStatusLabel(device: Device) {
  if (device.status_source === 'inventory') return '未接入'
  return `${statusLabels[device.status]}${device.status_source === 'simulated' ? '（模拟）' : ''}`
}

function formatLastSeen(value: string | null) {
  if (!value) return '暂无记录'
  return new Date(value).toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
}
</script>
