<template>
  <section v-if="workspace.isLoading.value" class="ops-data-page">
    <AsyncState kind="loading" message="正在加载运维温室" />
  </section>
  <section v-else-if="workspace.error.value" class="ops-data-page">
    <AsyncState kind="error" :message="workspace.error.value.message" @retry="workspace.retry" />
  </section>
  <section v-else-if="!workspace.greenhouseId.value" class="ops-data-page">
    <AsyncState kind="empty" message="暂无可管理温室" />
  </section>
  <section v-else-if="!snapshot" class="ops-data-page">
    <AsyncState v-if="isLoading" kind="loading" message="正在加载告警记录" />
    <AsyncState
      v-else
      kind="error"
      :message="error?.message ?? '告警数据暂不可用'"
      @retry="refresh"
    />
  </section>
  <section v-else aria-label="告警管理" class="ops-data-page">
    <AsyncState
      v-if="error"
      kind="stale"
      :message="`告警数据更新失败，继续显示上次成功的数据：${error.message}`"
      @retry="refresh"
    />
    <div class="ops-list-toolbar">
      <div class="ops-list-heading">
        <h2>告警处置</h2>
          <span>筛选结果 {{ alarms.length }} / {{ snapshot.alarms.length }} 条</span>
      </div>
      <div class="ops-list-filters">
        <label class="ops-filter-field">
          <span>状态</span>
          <select v-model="status" aria-label="告警状态">
            <option value="all">全部状态</option>
            <option value="open">待确认</option>
            <option value="acknowledged">处理中</option>
            <option value="resolved">已处理</option>
          </select>
        </label>
        <label class="ops-filter-field">
          <span>严重程度</span>
          <select v-model="severity" aria-label="告警严重程度">
            <option value="all">全部级别</option>
            <option value="info">提示</option>
            <option value="warning">预警</option>
            <option value="critical">严重</option>
          </select>
        </label>
      </div>
    </div>
    <div v-if="alarms.length === 0" class="ops-empty-state" role="status">没有匹配的告警</div>
    <AlarmList
      v-else
      :alarms="visibleAlarms"
      mode="ops"
      :device-names="deviceNames"
      :on-alarm-action="handleAlarmAction"
      :on-alarm-delete="handleAlarmDelete"
      :total-count="alarms.length"
      title="告警记录"
    />
    <nav v-if="alarms.length > pageSize" aria-label="告警分页" class="alarm-pagination">
      <span>每页 {{ pageSize }} 条 · 第 {{ page }} / {{ pageCount }} 页</span>
      <div>
        <button
          aria-label="上一页告警"
          :disabled="page <= 1"
          type="button"
          @click="page -= 1"
        >
          上一页
        </button>
        <button
          aria-label="下一页告警"
          :disabled="page >= pageCount"
          type="button"
          @click="page += 1"
        >
          下一页
        </button>
      </div>
    </nav>
  </section>
</template>

<script setup lang="ts">
import { computed, inject, ref, watch } from 'vue'
import AlarmList from '../../components/AlarmList.vue'
import AsyncState from '../../components/AsyncState.vue'
import { acknowledgeAlarm, deleteResolvedAlarm, resolveAlarm } from '@/features/dashboard/api'
import {
  filterAlarms,
  type AlarmSeverityFilter,
  type AlarmStatusFilter,
} from '@/features/ops/alarmSelectors'
import type { Alarm } from '@/features/dashboard/types'
import { opsWorkspaceKey } from './opsVueKeys'
import { useDashboardVue } from '../dashboard/useDashboardVue'

const workspace = inject(opsWorkspaceKey)
if (!workspace) throw new Error('AlarmsPage must be rendered inside OpsLayout')

const rangeHours = ref<6 | 24>(24)
const { snapshot, error, isLoading, refresh } = useDashboardVue(
  () => workspace.greenhouseId.value,
  rangeHours,
  { includeReadings: false },
)
const status = ref<AlarmStatusFilter>('all')
const severity = ref<AlarmSeverityFilter>('all')
const alarms = computed(() =>
  filterAlarms(snapshot.value?.alarms ?? [], {
    status: status.value,
    severity: severity.value,
  }),
)
const pageSize = 7
const page = ref(1)
const pageCount = computed(() => Math.max(1, Math.ceil(alarms.value.length / pageSize)))
const visibleAlarms = computed(() =>
  alarms.value.slice((page.value - 1) * pageSize, page.value * pageSize),
)
watch([status, severity, () => workspace.greenhouseId.value], () => {
  page.value = 1
})
watch(pageCount, (count) => {
  if (page.value > count) page.value = count
})
const deviceNames = computed(() =>
  Object.fromEntries(
    (snapshot.value?.devices ?? []).map((device) => [device.id, `${device.name} · ${device.code}`]),
  ),
)

async function handleAlarmAction(alarm: Alarm) {
  if (alarm.status === 'open') await acknowledgeAlarm(alarm.id)
  else if (alarm.status === 'acknowledged') await resolveAlarm(alarm.id)
  refresh()
}

async function handleAlarmDelete(alarm: Alarm) {
  if (alarm.status !== 'resolved') return
  await deleteResolvedAlarm(alarm.id)
  refresh()
}
</script>
