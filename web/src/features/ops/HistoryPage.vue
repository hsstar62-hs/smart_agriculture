<template>
  <section class="duties">
    <div class="dr-controls">
      <label
        >指标
        <select v-model="metric">
          <option v-for="(label, key) in labels" :key="key" :value="key">{{ label }}</option>
        </select></label
      >
      <label
        >时间
        <select v-model="hours">
          <option :value="6">最近 6 小时</option>
          <option :value="24">最近 24 小时</option>
        </select></label
      >
      <button :disabled="!page" @click="page--">上一页</button><span>第 {{ page + 1 }} 页</span
      ><button :disabled="rows.length < 21" @click="page++">下一页</button>
    </div>
    <p role="status">{{ status }}</p>
    <article v-for="row in rows.slice(0, 20)" :key="row.id" class="job-row">
      <time>{{ new Date(row.recorded_at).toLocaleString('zh-CN') }}</time
      ><strong>{{ row.value }} {{ row.unit }}</strong
      ><span>{{ row.quality }}</span
      ><span>{{ row.ingest_source }}</span>
    </article>
  </section>
</template>
<script setup lang="ts">
import { inject, ref, watch } from 'vue'
import { supabase } from '@/lib/supabase/client'
import { opsWorkspaceKey } from './opsVueKeys'
import type { Metric, SensorReading } from '../dashboard/types'
const { greenhouseId } = inject(opsWorkspaceKey)!
const labels = {
  air_temperature: '空气温度',
  air_humidity: '空气湿度',
  soil_moisture: '土壤水分',
  light_intensity: '光照强度',
}
const metric = ref<Metric>('air_temperature'),
  page = ref(0),
  hours = ref(6),
  rows = ref<SensorReading[]>([]),
  status = ref('')
const until = ref(Date.now())
watch([greenhouseId, metric, hours], () => {
  page.value = 0
  until.value = Date.now()
})
watch(
  [greenhouseId, metric, hours, page],
  async (_, __, cleanup) => {
    let active = true
    cleanup(() => {
      active = false
    })
    rows.value = []
    status.value = '读取历史数据…'
    if (!greenhouseId.value) return
    const devices = await supabase
      .from('devices')
      .select('id')
      .eq('greenhouse_id', greenhouseId.value)
    if (!active) return
    if (!devices.data?.length) {
      status.value = devices.error ? '设备读取失败' : '暂无设备'
      return
    }
    const { data, error } = await supabase
      .from('sensor_readings')
      .select('*')
      .in(
        'device_id',
        devices.data.map((d) => d.id),
      )
      .eq('metric', metric.value)
      .gte('recorded_at', new Date(until.value - hours.value * 3600000).toISOString())
      .lte('recorded_at', new Date(until.value).toISOString())
      .order('recorded_at', { ascending: false })
      .order('id')
      .range(page.value * 20, page.value * 20 + 20)
    if (!active) return
    rows.value = data ?? []
    status.value = error
      ? '历史查询失败'
      : rows.value.length
        ? '采集时间、读数、质量与来源'
        : '该时段暂无记录'
  },
  { immediate: true },
)
</script>
