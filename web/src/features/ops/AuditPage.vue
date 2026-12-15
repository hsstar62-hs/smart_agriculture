<template>
  <section class="duties">
    <p>{{ message }}</p>
    <article v-for="(item, i) in logs" :key="i" class="job-row">
      <time>{{ new Date(item.happened).toLocaleString('zh-CN') }}</time>
      <strong>{{ describe(item.action) }}</strong><span>操作人 {{ item.actor }}</span
      ><span>对象 {{ item.subject }}</span>
    </article>
  </section>
</template>
<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { supabase } from '@/lib/supabase/client'
import { jobNames, type EventRow, type Job } from './jobs'
import { actionLabels } from './drills'
const logs = ref<EventRow[]>([]),
  message = ref('正在读取记录…')
function describe(key: string) {
  const [kind, value] = key.split(':')
  if (kind === 'assign') return '授权 ' + jobNames[value as Job]
  if (kind === 'drill') return '演练 ' + actionLabels[value!]
  return kind === 'resolved' ? '解决告警' : '确认告警'
}
onMounted(async () => {
  const { data, error } = await supabase.rpc('ops_audit')
  logs.value = data ?? []
  message.value = error
    ? '日志读取失败'
    : logs.value.length
      ? '最近 100 条岗位、告警和演练操作'
      : '暂无操作记录'
})
</script>
