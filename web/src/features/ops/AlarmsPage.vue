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
      :message="dashboardError?.message ?? '告警数据暂不可用'"
      @retry="refresh"
    />
  </section>
  <section v-else aria-label="告警管理" class="ops-data-page alarm-management-page">
    <AsyncState
      v-if="dashboardError"
      kind="stale"
      :message="`温室信息更新失败，继续显示上次成功的数据：${dashboardError.message}`"
      @retry="refresh"
    />
    <div v-if="alarmError" class="alarm-page-error" role="alert">
      告警列表更新失败：{{ alarmError.message }}
      <button type="button" @click="reloadAlarmPage">重试</button>
    </div>
    <p v-if="actionError" class="alarm-page-error" role="alert">{{ actionError }}</p>
    <p v-if="adminAccessError" class="alarm-page-error" role="alert">
      暂时无法验证管理员权限，模拟告警管理操作已隐藏。
    </p>

    <div class="ops-list-toolbar">
      <div class="ops-list-heading">
        <h2>告警处置</h2>
        <span>{{ total }} 条</span>
      </div>
      <div class="ops-alarm-toolbar-actions">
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
        <button
          v-if="canGenerate"
          class="ops-alarm-generate"
          type="button"
          aria-label="生成模拟告警"
          :disabled="isGenerating"
          @click="generateSimulatedAlarm"
        >
          <Plus aria-hidden="true" class="dashboard-icon dashboard-icon-small" />
          {{ isGenerating ? '正在生成' : '生成模拟告警' }}
        </button>
      </div>
    </div>

    <div v-if="undoEntry" class="ops-alarm-undo" role="status" aria-live="polite">
      <span>
        已删除“{{ undoEntry.title }}”。还可撤销 {{ undoRemainingSeconds }} 秒。
        <template v-if="pendingUndoCount > 0">另有 {{ pendingUndoCount }} 条撤销待处理。</template>
      </span>
      <button
        type="button"
        aria-label="撤销删除模拟告警"
        :disabled="isRestoring || undoRemainingSeconds <= 0"
        @click="restoreDeletedAlarm"
      >
        {{ isRestoring ? '正在恢复' : '撤销' }}
      </button>
    </div>

    <div v-if="isAlarmLoading && alarmRows.length === 0" class="ops-empty-state" role="status">
      正在加载告警
    </div>
    <div v-else-if="alarmRows.length === 0" class="ops-empty-state" role="status">
      没有匹配的告警
    </div>
    <AlarmList
      v-else
      :alarms="alarmRows"
      mode="ops"
      :device-names="deviceNames"
      :total-count="total"
      :on-alarm-action="handlesEnvironment(job)?handleAlarmAction:undefined"
      :on-alarm-delete="handleAlarmDelete"
      :allow-simulated-deletion="isAdmin"
      title="告警记录"
    />
    <nav v-if="pageCount > 1" class="ops-alarm-pagination" aria-label="告警分页">
      <button
        type="button"
        aria-label="上一页告警"
        :disabled="page <= 1 || isAlarmLoading"
        @click="page -= 1"
      >
        上一页
      </button>
      <span aria-label="告警分页信息">第 {{ page }} / {{ pageCount }} 页</span>
      <button
        type="button"
        aria-label="下一页告警"
        :disabled="page >= pageCount || isAlarmLoading"
        @click="page += 1"
      >
        下一页
      </button>
    </nav>
  </section>
</template>

<script setup lang="ts">
import { computed, inject, onBeforeUnmount, ref, watch } from 'vue'
import { Plus } from '@element-plus/icons-vue'
import AlarmList from '../../components/AlarmList.vue'
import AsyncState from '../../components/AsyncState.vue'
import '@/features/dashboard/styles.css'
import {
  acknowledgeAlarm,
  createSimulatedAlarm,
  isCurrentUserOperatorAdmin,
  loadAlarmPage,
  resolveAlarm,
  restoreSimulatedAlarm,
  softDeleteSimulatedAlarm,
} from '@/features/dashboard/api'
import type { Alarm } from '@/features/dashboard/types'
import { authServiceKey } from '../auth/authServiceKey'
import { opsWorkspaceKey } from './opsVueKeys'
import { useDashboardVue } from '../dashboard/useDashboardVue'

const workspace = inject(opsWorkspaceKey)
if (!workspace) throw new Error('AlarmsPage must be rendered inside OpsLayout')
const auth = inject(authServiceKey, null)

const rangeHours = ref<6 | 24>(24)
const { snapshot, error: dashboardError, isLoading, refresh } = useDashboardVue(
  () => workspace.greenhouseId.value,
  rangeHours,
  { includeReadings: false, includeAlarms: false },
)
const status = ref<'all' | Alarm['status']>('all')
const severity = ref<'all' | Alarm['severity']>('all')
const page = ref(1)
const alarmRows = ref<Alarm[]>([])
const total = ref(0)
const alarmError = ref<Error | null>(null)
const isAlarmLoading = ref(false)
const isGenerating = ref(false)
const isRestoring = ref(false)
const actionError = ref('')
const adminAccessError = ref(false)
const pageRefreshToken = ref(0)
const now = ref(Date.now())
const undoEntries = ref<Array<{ id: string; title: string; deletedAt: string; page: number }>>([])
const undoEntry = computed(() => undoEntries.value.at(-1) ?? null)
const pendingUndoCount = computed(() => Math.max(0, undoEntries.value.length - 1))
const pageCount = computed(() => Math.max(1, Math.ceil(total.value / 7)))
import {useJob,handlesEnvironment} from './jobs'
import {drillsKey} from '../ops/drills'
const drillService=inject(drillsKey,null)
const job=useJob()
const isAdmin = ref(false)
const canGenerate = computed(() => isAdmin.value && snapshot.value?.greenhouse.is_demo === true)
const undoRemainingSeconds = computed(() => {
  if (!undoEntry.value) return 0
  const expiresAt = Date.parse(undoEntry.value.deletedAt) + 5 * 60_000
  return Math.max(0, Math.ceil((expiresAt - now.value) / 1000))
})
const deviceNames = computed(() =>
  Object.fromEntries(
    (snapshot.value?.devices ?? []).map((device) => [device.id, `${device.name} · ${device.code}`]),
  ),
)

let alarmRequestRevision = 0
let undoClockTimer: number | undefined

watch(
  () => auth?.session.value?.user.id ?? null,
  (userId, _previous, onCleanup) => {
    let active = true
    isAdmin.value = false
    adminAccessError.value = false
    onCleanup(() => {
      active = false
    })
    if (!userId) return
    void isCurrentUserOperatorAdmin()
      .then((isAdministrator) => {
        if (active) isAdmin.value = isAdministrator
      })
      .catch(() => {
        if (!active) return
        isAdmin.value = false
        adminAccessError.value = true
      })
  },
  { immediate: true },
)

watch(
  [() => workspace.greenhouseId.value, status, severity],
  () => {
    page.value = 1
  },
)

async function loadVisibleAlarms() {
  const requestRevision = ++alarmRequestRevision
  const greenhouseId = workspace?.greenhouseId.value ?? ''
  if (!greenhouseId) {
    alarmRows.value = []
    total.value = 0
    isAlarmLoading.value = false
    return
  }

  isAlarmLoading.value = true
  alarmError.value = null
  try {
    const result = await loadAlarmPage(greenhouseId, {
      page: page.value,
      status: status.value === 'all' ? undefined : status.value,
      severity: severity.value === 'all' ? undefined : severity.value,
    })
    if (requestRevision !== alarmRequestRevision) return
    total.value = result.total
    const lastPage = Math.max(1, Math.ceil(result.total / 7))
    if (page.value > lastPage) {
      page.value = lastPage
      return
    }
    alarmRows.value = result.rows
  } catch (loadError) {
    if (requestRevision === alarmRequestRevision) {
      alarmError.value = loadError instanceof Error ? loadError : new Error('告警列表加载失败')
    }
  } finally {
    if (requestRevision === alarmRequestRevision) isAlarmLoading.value = false
  }
}

watch(
  [() => workspace.greenhouseId.value, status, severity, page, pageRefreshToken],
  (_values, _previous, onCleanup) => {
    void loadVisibleAlarms()
    const pollTimer = window.setInterval(() => void loadVisibleAlarms(), 60_000)
    onCleanup(() => window.clearInterval(pollTimer))
  },
  { immediate: true },
)

async function handleAlarmAction(alarm: Alarm) {
  if (alarm.status === 'open') await acknowledgeAlarm(alarm.id)
  else if (alarm.status === 'acknowledged') await resolveAlarm(alarm.id)
  void drillService?.refreshCritical()
  refresh()
  pageRefreshToken.value += 1
}

async function generateSimulatedAlarm() {
  const greenhouse = snapshot.value?.greenhouse
  if (!greenhouse || !isAdmin.value || !greenhouse.is_demo || isGenerating.value) return
  isGenerating.value = true
  actionError.value = ''
  try {
    await createSimulatedAlarm(greenhouse.id)
    void drillService?.refreshCritical()
    status.value = 'all'
    severity.value = 'all'
    page.value = 1
    refresh()
    pageRefreshToken.value += 1
  } catch (error) {
    actionError.value = error instanceof Error ? error.message : '模拟告警生成失败'
  } finally {
    isGenerating.value = false
  }
}

function clearUndoTimers() {
  if (undoClockTimer !== undefined) window.clearInterval(undoClockTimer)
  undoClockTimer = undefined
}

function updateUndoEntries() {
  now.value = Date.now()
  undoEntries.value = undoEntries.value.filter(
    (entry) => Date.parse(entry.deletedAt) + 5 * 60_000 > now.value,
  )
  if (undoEntries.value.length === 0) clearUndoTimers()
}

async function handleAlarmDelete(alarm: Alarm) {
  if (!isAdmin.value || alarm.status !== 'resolved' || alarm.source !== 'simulated') return
  const deletedAt = await softDeleteSimulatedAlarm(alarm.id)
  updateUndoEntries()
  undoEntries.value.push({ id: alarm.id, title: alarm.title, deletedAt, page: page.value })
  if (undoClockTimer === undefined) {
    undoClockTimer = window.setInterval(updateUndoEntries, 1000)
  }
  pageRefreshToken.value += 1
}

async function restoreDeletedAlarm() {
  const deletedAlarm = undoEntry.value
  if (!deletedAlarm || undoRemainingSeconds.value <= 0 || isRestoring.value) return
  isRestoring.value = true
  actionError.value = ''
  try {
    await restoreSimulatedAlarm(deletedAlarm.id)
    undoEntries.value = undoEntries.value.filter((entry) => entry.id !== deletedAlarm.id)
    if (undoEntries.value.length === 0) clearUndoTimers()
    page.value = deletedAlarm.page
    pageRefreshToken.value += 1
  } catch (error) {
    actionError.value = error instanceof Error ? error.message : '模拟告警恢复失败'
  } finally {
    isRestoring.value = false
  }
}

function reloadAlarmPage() {
  pageRefreshToken.value += 1
}

onBeforeUnmount(clearUndoTimers)
</script>
