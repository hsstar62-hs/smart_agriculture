<template>
  <section
    aria-labelledby="alarms-heading"
    class="data-panel alarm-panel"
    :class="{ 'alarm-panel-compact': compact }"
  >
    <div class="section-heading">
      <div class="alarm-heading-title">
        <h2 id="alarms-heading">
          {{ title ?? '告警记录' }}
        </h2>
        <span class="section-caption">{{ countLabel }}</span>
      </div>
      <RouterLink v-if="viewAllHref" class="alarm-view-all" :to="viewAllHref">
        查看全部告警
      </RouterLink>
    </div>

    <div v-if="alarms.length === 0" class="panel-empty">暂无告警记录</div>
    <div v-else class="alarm-list">
      <article v-for="alarm in alarms" :key="alarm.id" class="alarm-row">
        <span class="severity-mark" :class="`severity-${alarm.severity}`">{{
          severityLabels[alarm.severity]
        }}</span>
        <div class="alarm-main">
          <div class="alarm-title-line">
            <h3>{{ alarm.title }}</h3>
            <span class="alarm-status" :class="`alarm-status-${alarm.status}`">{{
              statusLabels[alarm.status]
            }}</span>
            <span v-if="alarm.source === 'simulated'" class="alarm-source">模拟生成</span>
          </div>
          <p>{{ alarm.details }}</p>
          <p v-if="deviceNames" class="alarm-device-name">
            {{ alarm.device_id ? (deviceNames[alarm.device_id] ?? '设备未登记') : '未关联设备' }}
          </p>
          <div class="alarm-meta">
            <span>{{ alarm.actual_value }} / {{ alarm.threshold_value }}</span>
            <time :datetime="alarm.opened_at">{{ formatOpenedAt(alarm.opened_at) }}</time>
          </div>
          <p v-if="errors[alarm.id]" class="alarm-error" role="alert">
            {{ errors[alarm.id] }}
          </p>
        </div>
        <div
          v-if="(mode === 'ops' && actionLabel(alarm) && onAlarmAction) || canDeleteAlarm(alarm)"
          class="alarm-row-actions"
        >
          <button
            v-if="mode === 'ops' && actionLabel(alarm) && onAlarmAction"
            class="alarm-action"
            :disabled="pendingId === alarm.id"
            type="button"
            @click="handleAction(alarm)"
          >
            <component
              :is="alarm.status === 'open' ? Check : CircleCheck"
              aria-hidden="true"
              class="dashboard-icon dashboard-icon-small"
            />
            {{ pendingId === alarm.id ? '处理中' : actionLabel(alarm) }}
          </button>
          <button
            v-if="canDeleteAlarm(alarm)"
            class="alarm-action alarm-delete"
            :aria-label="`删除模拟告警 ${alarm.id}`"
            :title="`删除模拟告警：${alarm.title}`"
            :disabled="pendingId === alarm.id"
            type="button"
            @click="handleDelete(alarm)"
          >
            {{ pendingId === alarm.id ? '删除中' : '删除' }}
          </button>
        </div>
      </article>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { Check, CircleCheck } from '@element-plus/icons-vue'
import { RouterLink } from 'vue-router'
import type { Alarm } from '@/features/dashboard/types'

const props = withDefaults(
  defineProps<{
    alarms: Alarm[]
    mode: 'demo' | 'ops'
    onAlarmAction?: (alarm: Alarm) => Promise<void>
    onAlarmDelete?: (alarm: Alarm) => Promise<void>
    allowSimulatedDeletion?: boolean
    deviceNames?: Record<string, string>
    title?: string
    compact?: boolean
    totalCount?: number
    viewAllHref?: string
  }>(),
  {
    compact: false,
    onAlarmAction: undefined,
    onAlarmDelete: undefined,
    allowSimulatedDeletion: false,
    deviceNames: undefined,
    title: undefined,
    totalCount: undefined,
    viewAllHref: undefined,
  },
)

const pendingId = ref<string | null>(null)
const errors = ref<Record<string, string>>({})

const severityLabels: Record<Alarm['severity'], string> = {
  info: '提示',
  warning: '预警',
  critical: '严重',
}

const statusLabels: Record<Alarm['status'], string> = {
  open: '待确认',
  acknowledged: '处理中',
  resolved: '已处理',
}

const countLabel = computed(() => {
  if (props.totalCount === undefined || props.totalCount === props.alarms.length) {
    return `${props.alarms.length} 条`
  }
  return `显示 ${props.alarms.length} / 共 ${props.totalCount} 条`
})

function actionLabel(alarm: Alarm) {
  if (alarm.status === 'open') return '确认告警'
  if (alarm.status === 'acknowledged') return '处理完成'
  return null
}

function formatOpenedAt(value: string) {
  return new Date(value).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
}

function formatActionError(error: unknown, action = '操作'): string {
  const prefix = `告警${action}失败`
  if (typeof error === 'object' && error !== null) {
    const fields = error as Record<string, unknown>
    const message =
      error instanceof Error
        ? error.message.trim()
        : typeof fields.message === 'string'
          ? fields.message.trim()
          : ''
    const details = typeof fields.details === 'string' ? fields.details.trim() : ''
    const hint = typeof fields.hint === 'string' ? fields.hint.trim() : ''
    const code = typeof fields.code === 'string' ? fields.code.trim() : ''
    const reason = [message, details, hint].filter(Boolean).join('；')

    if (reason) return `${prefix}：${reason}${code ? `（错误码 ${code}）` : ''}`
    if (code) return `${prefix}（错误码 ${code}）`
  }

  if (error instanceof Error && error.message) return `${prefix}：${error.message}`

  return `${prefix}：请检查权限或告警状态后重试`
}

async function handleAction(alarm: Alarm) {
  if (!props.onAlarmAction) return
  pendingId.value = alarm.id
  errors.value = { ...errors.value, [alarm.id]: '' }
  try {
    await props.onAlarmAction(alarm)
  } catch (error) {
    errors.value = {
      ...errors.value,
      [alarm.id]: formatActionError(error),
    }
  } finally {
    pendingId.value = null
  }
}

function canDeleteAlarm(alarm: Alarm): boolean {
  return Boolean(
    props.allowSimulatedDeletion &&
      props.onAlarmDelete &&
      props.mode === 'ops' &&
      alarm.status === 'resolved' &&
      alarm.source === 'simulated',
  )
}

async function handleDelete(alarm: Alarm) {
  if (!canDeleteAlarm(alarm) || !props.onAlarmDelete) return
  const confirmed = window.confirm(`确定删除模拟告警“${alarm.title}”吗？删除后可在 5 分钟内撤销。`)
  if (!confirmed) return
  pendingId.value = alarm.id
  errors.value = { ...errors.value, [alarm.id]: '' }
  try {
    await props.onAlarmDelete(alarm)
  } catch (error) {
    errors.value = {
      ...errors.value,
      [alarm.id]: formatActionError(error, '删除'),
    }
  } finally {
    pendingId.value = null
  }
}
</script>
