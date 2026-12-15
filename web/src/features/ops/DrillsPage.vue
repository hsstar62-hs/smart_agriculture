<template>
  <section class="duties">
    <div class="dr-controls">
      <strong>{{ jobNames[job] }}</strong
      ><span>{{ editable ? '独立演练，不影响业务告警和设备' : '只读观察' }}</span>
      <button :disabled="busy" @click="refresh">刷新记录</button>
    </div>
    <p v-if="error" role="alert">{{ error }}</p>
    <div class="dr-grid">
      <div class="dr-config">
        <h2>演练场景</h2>
        <label
          >选择异常
          <select v-model="selected" :disabled="!!current || busy">
            <option v-for="[k, s] in available" :key="k" :value="k">{{ s.title }}</option>
          </select>
        </label>
        <p>{{ scenario.advice }}</p>
        <p v-if="editable && current && stage < 3 && !current.paused">
          本页可见时，每 5 秒推进一阶段
        </p>
        <div v-if="editable" class="dr-controls">
          <button
            v-if="!current"
            class="go"
            :disabled="busy || !site"
            @click="act('start', selected)"
          >
            开始模拟
          </button>
          <template v-else>
            <template v-if="stage < 3">
              <button :disabled="busy" @click="act(current.paused ? 'resume' : 'pause')">
                {{ current.paused ? '继续' : '暂停' }}
              </button>
              <button class="go" :disabled="busy || current.paused" @click="act('advance')">
                下一阶段
              </button>
            </template>
            <button v-if="stage === 3" class="go" :disabled="busy" @click="act('ack')">
              确认告警
            </button>
            <button v-if="stage === 4" class="go" :disabled="busy" @click="act('recover')">
              模拟恢复
            </button>
            <template v-if="stage === 5">
              <label
                >处理措施<input
                  v-model.trim="note"
                  maxlength="200"
                  placeholder="填写本次演练处置措施"
              /></label>
              <button class="go" :disabled="busy || !note" @click="act('finish', '', note)">
                解决并归档
              </button>
            </template>
            <button :disabled="busy" @click="stop">终止演练</button>
          </template>
        </div>
      </div>
      <div class="dr-chart">
        <div class="dr-controls">
          <h2>{{ scenario.title }}</h2>
          <span>{{ current ? (current.paused ? '暂停中' : steps[stage]) : '场景预览' }}</span>
        </div>
        <strong>{{ valueAt(selected, stage) }}</strong>
        <svg viewBox="0 0 600 160" role="img" :aria-label="scenario.title + '模拟曲线'">
          <path d="M10 25H590M10 80H590M10 135H590" stroke="currentColor" opacity=".15" />
          <polyline
            :points="points.join(' ')"
            fill="none"
            stroke="currentColor"
            stroke-dasharray="7 6"
            opacity=".45"
            stroke-width="3"
          />
          <polyline
            :points="points.slice(0, stage + 1).join(' ')"
            fill="none"
            stroke="var(--ops-green)"
            stroke-width="4"
          />
          <circle
            :cx="pos(stage)"
            :cy="height(stage)"
            r="8"
            :fill="stage === 3 ? 'var(--ops-red)' : 'var(--ops-green)'"
          />
        </svg>
        <div class="dr-track">
          <span v-for="(v, i) in steps" :key="v" :class="{ now: i === stage }">{{ v }}</span>
        </div>
      </div>
    </div>
    <h2>演练记录</h2>
    <p v-if="!records.length">当前岗位暂无演练记录</p>
    <details v-for="d in records" :key="d.id" :open="!d.closed">
      <summary>
        {{ scenarios[d.scenario].title }}　{{ new Date(d.started).toLocaleString('zh-CN') }}　{{
          d.closed && d.stage !== 6 ? '已终止' : steps[d.stage]
        }}
      </summary>
      <ol>
        <li v-for="(event, i) in d.history" :key="i">
          {{ new Date(event.at).toLocaleTimeString('zh-CN') }}　{{ jobNames[event.job] }}　{{
            actionLabels[event.action]
          }}　{{ steps[event.stage] }}　{{ valueAt(d.scenario, event.stage) }}　{{ event.note }}
        </li>
      </ol>
    </details>
  </section>
</template>
<script setup lang="ts">
import { computed, inject, ref, watch, onBeforeUnmount } from 'vue'
import { drillsKey, scenarios, steps, valueAt, actionLabels } from './drills'
import { useJob, jobNames } from './jobs'
import { opsWorkspaceKey } from './opsVueKeys'
const { greenhouseId: site } = inject(opsWorkspaceKey)!
const { current, records, act, refresh, editable, busy, error } = inject(drillsKey)!
const job = useJob(),
  note = ref('')
const available = computed(() =>
  Object.entries(scenarios).filter(
    ([, s]) =>
      !editable.value || job.value === 'admin' || s.team === job.value || s.team === 'joint',
  ),
)
const selected = ref(available.value[0][0])
const scenario = computed(() => scenarios[selected.value])
const stage = computed(() => current.value?.stage ?? 0)
const pos = (i: number) => 10 + (i * 580) / 6
function height(i: number) {
  const v = scenario.value.values
  return 135 - (110 * (v[i] - Math.min(...v))) / (Math.max(...v) - Math.min(...v))
}
const points = computed(() => scenario.value.values.map((_, i) => pos(i) + ',' + height(i)))
watch(
  [() => current.value?.id, job, site],
  () => {
    note.value = ''
    if (current.value) selected.value = current.value.scenario
    else if (!available.value.some(([k]) => k === selected.value))
      selected.value = available.value[0][0]
  },
  { immediate: true },
)
const tabActive = ref(!document.hidden)
function syncVisibility() {
  tabActive.value = !document.hidden
}
document.addEventListener('visibilitychange', syncVisibility)
onBeforeUnmount(() => document.removeEventListener('visibilitychange', syncVisibility))
watch(
  [tabActive, () => current.value?.history.length, () => current.value?.id, editable, busy, error],
  (_, __, clean) => {
    if (
      !tabActive.value ||
      !editable.value ||
      !current.value ||
      current.value.paused ||
      stage.value >= 3 ||
      busy.value ||
      error.value
    )
      return
    const timer = setTimeout(() => {
      if (!document.hidden) void act('advance')
    }, 5000)
    clean(() => clearTimeout(timer))
  },
  { immediate: true },
)
function stop() {
  if (window.confirm('终止本次演练并保留记录？')) void act('stop')
}
</script>
