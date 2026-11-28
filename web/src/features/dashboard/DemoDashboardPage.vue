<template>
  <DashboardPage
    v-if="!isLoading && !error && selectedGreenhouse"
    :greenhouse-id="selectedGreenhouse.id"
    mode="demo"
  />
  <main v-else class="dashboard-page">
    <DashboardMasthead />
    <section class="dashboard-content">
      <AsyncState v-if="isLoading" kind="loading" message="正在加载温室列表" />
      <AsyncState v-else-if="error" kind="error" :message="error.message" @retry="retry" />
      <AsyncState v-else kind="empty" message="暂无可展示的演示温室" />
    </section>
  </main>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import AsyncState from '../../components/AsyncState.vue'
import DashboardMasthead from '../../components/DashboardMasthead.vue'
import { listGreenhouses } from '@/features/dashboard/api'
import type { GreenhouseSummary } from '@/features/dashboard/types'
import DashboardPage from './DashboardPage.vue'
import '@/features/dashboard/styles.css'

const greenhouses = ref<GreenhouseSummary[]>([])
const isLoading = ref(true)
const error = ref<Error | null>(null)
const attempt = ref(0)
const selectedGreenhouse = computed(() => greenhouses.value[0] ?? null)

watch(
  attempt,
  async (_attempt, _previous, onCleanup) => {
    let active = true
    onCleanup(() => {
      active = false
    })
    isLoading.value = true
    error.value = null

    try {
      greenhouses.value = await listGreenhouses()
    } catch (loadError) {
      if (active) {
        error.value = loadError instanceof Error ? loadError : new Error('温室列表加载失败')
      }
    } finally {
      if (active) isLoading.value = false
    }
  },
  { immediate: true },
)

function retry() {
  attempt.value += 1
}
</script>
