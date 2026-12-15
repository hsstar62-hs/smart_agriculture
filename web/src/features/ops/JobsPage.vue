<template>
  <section class="duties">
    <p>
      授权温室　{{
        workspace.greenhouses.value.find((g) => g.id === workspace.greenhouseId.value)?.name
      }}
    </p>
    <p role="status">{{ message }}</p>
    <article v-for="m in members" :key="m.id" class="job-row">
      <div>
        <strong>{{ m.name || m.email }}</strong
        ><small v-if="m.name">{{ m.email }}</small>
      </div>
      <span>{{ jobNames[m.job!] }}</span>
      <template v-if="m.job !== 'admin'">
        <select v-model="jobs[m.id]" :aria-label="m.email + ' 的岗位'">
          <option value="viewer">待分岗（只读）</option>
          <option v-for="j in applicants" :key="j" :value="j">{{ jobNames[j] }}</option>
        </select>
        <button type="button" :disabled="busy || jobs[m.id] === m.job" @click="save(m)">
          保存岗位
        </button>
      </template>
    </article>
  </section>
</template>
<script setup lang="ts">
import { inject, ref, onMounted } from 'vue'
import { opsWorkspaceKey } from './opsVueKeys'
import { jobNames, applicants, roster, assign, type Member, type Job } from './jobs'
const workspace = inject(opsWorkspaceKey)!
const members = ref<Member[]>([]),
  jobs = ref<Record<string, Job>>({}),
  message = ref('正在读取岗位…'),
  busy = ref(false)
onMounted(async () => {
  try {
    members.value = (await roster()).filter((m) => m.job)
    for (const m of members.value) jobs.value[m.id] = m.job!
    message.value = ''
  } catch {
    message.value = '岗位列表读取失败，请刷新重试。'
  }
})
async function save(m: Member) {
  const selected = jobs.value[m.id]
  if (!selected || !workspace.greenhouseId.value) return
  busy.value = true
  try {
    await assign(m.id, selected, workspace.greenhouseId.value)
    m.job = selected
    message.value = '岗位已更新'
  } catch {
    message.value = '岗位保存失败，请检查温室与管理员权限。'
  } finally {
    busy.value = false
  }
}
</script>
