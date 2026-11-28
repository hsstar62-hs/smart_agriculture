<template>
  <div class="ops-data-page mqtt-page">
    <section aria-label="MQTT 桥接状态" :class="`mqtt-status-band is-${details.tone}`">
      <div class="mqtt-status-icon">
        <Connection class="ops-vue-icon" aria-hidden="true" />
      </div>
      <div class="mqtt-status-copy">
        <span class="mqtt-section-kicker">桥接与消息入库</span>
        <strong>{{ details.label }}</strong>
        <span>该状态表示本地桥接服务的 MQTT 活动，不代表实体网关在线。</span>
      </div>
      <span v-if="healthState.isLoading.value && !health" class="mqtt-checking" role="status">
        <Refresh class="ops-vue-icon" aria-hidden="true" />正在检查 MQTT 桥接
      </span>
    </section>

    <p v-if="healthState.error.value" class="mqtt-health-error" role="alert">
      <Warning class="ops-vue-icon" aria-hidden="true" />
      健康检查失败：{{ healthState.error.value.message }}。
      {{ health ? '当前仍显示最近一次成功状态。' : '当前状态未知。' }}
    </p>

    <section aria-label="最近接入信息" class="mqtt-facts">
      <div>
        <span>最近消息设备</span>
        <strong aria-label="最近消息设备">{{ health?.lastMessageDeviceCode ?? '暂无' }}</strong>
      </div>
      <div>
        <span>最近消息时间</span>
        <strong aria-label="最近消息时间">{{
          health?.lastMessageAt ? formatTimestamp(health.lastMessageAt) : '等待首条消息'
        }}</strong>
      </div>
      <div>
        <span>成功入库</span>
        <strong aria-label="成功入库">{{ health?.acceptedCount ?? '—' }}</strong>
      </div>
      <div>
        <span>拒收消息</span>
        <strong aria-label="拒收消息">{{ health?.rejectedCount ?? '—' }}</strong>
      </div>
    </section>

    <section aria-labelledby="mqtt-contract-title" class="mqtt-contract">
      <div class="mqtt-section-heading">
        <div>
          <span class="mqtt-section-kicker">设备上报合同</span>
          <h2 id="mqtt-contract-title">主题与消息格式</h2>
        </div>
        <span class="mqtt-contract-version">Schema v1</span>
      </div>

      <div class="mqtt-example-block">
        <div class="mqtt-example-heading">
          <div>
            <span>遥测主题</span>
            <code>{{ topic }}</code>
          </div>
          <button
            aria-label="复制主题"
            class="mqtt-copy-button"
            type="button"
            @click="copy('topic', topic)"
          >
            <CopyDocument class="ops-vue-icon" aria-hidden="true" />复制主题
          </button>
        </div>
      </div>

      <div class="mqtt-example-block">
        <div class="mqtt-example-heading">
          <div>
            <span>JSON 示例</span>
            <small>包含番茄温室常用环境测量值，不含连接凭证。</small>
          </div>
          <button
            aria-label="复制示例"
            class="mqtt-copy-button"
            type="button"
            @click="copy('payload', samplePayload)"
          >
            <CopyDocument class="ops-vue-icon" aria-hidden="true" />复制示例
          </button>
        </div>
        <pre aria-label="MQTT 示例 payload"><code>{{ samplePayload }}</code></pre>
      </div>
      <p class="mqtt-copy-feedback" aria-live="polite">
        <Check
          v-if="copyMessage && copyMessage !== '复制失败，请检查浏览器权限'"
          class="ops-vue-icon"
          aria-hidden="true"
        />
        {{ copyMessage }}
      </p>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, inject, ref } from 'vue'
import { Check, Connection, CopyDocument, Refresh, Warning } from '@element-plus/icons-vue'
import { getMqttDisplayState, mqttDisplayStateDetails } from '@/features/ops/mqttHealth'
import { opsMqttKey } from './opsVueKeys'
import './ops-vue.css'
import './mqtt-vue.css'

const topic = 'yc/tomato/v1/greenhouses/YC-TOMATO-01/devices/STM32-T01/telemetry'
const samplePayload = JSON.stringify(
  {
    schema_version: 1,
    message_id: 'GW-01-2026-11-13T08:30:00Z-001',
    recorded_at: '2026-11-13T08:30:00Z',
    measurements: [
      { metric: 'air_temperature', value: 24.6, unit: '°C', quality: 'good' },
      { metric: 'air_humidity', value: 67.2, unit: '%', quality: 'good' },
    ],
  },
  null,
  2,
)

function requireMqttHealth() {
  const value = inject(opsMqttKey)
  if (!value) throw new Error('MqttIntegrationPage must be rendered inside OpsLayout')
  return value
}

const healthState = requireMqttHealth()
const health = computed(() => healthState.health.value)
const details = computed(() => mqttDisplayStateDetails[getMqttDisplayState(health.value)])
const copyMessage = ref('')

function formatTimestamp(value: string) {
  return new Date(value).toLocaleString('zh-CN', { hourCycle: 'h23' })
}

async function copy(target: 'topic' | 'payload', value: string) {
  try {
    if (!navigator.clipboard?.writeText) throw new Error('clipboard unavailable')
    await navigator.clipboard.writeText(value)
    copyMessage.value = target === 'topic' ? '主题已复制' : '示例 payload 已复制'
  } catch {
    copyMessage.value = '复制失败，请检查浏览器权限'
  }
}
</script>
