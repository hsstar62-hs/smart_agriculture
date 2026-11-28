import { ref, watch, type Ref } from 'vue'
import { listGreenhouses } from '@/features/dashboard/api'
import type { GreenhouseSummary } from '@/features/dashboard/types'

export interface OpsWorkspaceState {
  greenhouses: Ref<GreenhouseSummary[]>
  greenhouseId: Ref<string>
  isLoading: Ref<boolean>
  error: Ref<Error | null>
  retry(): void
  setGreenhouseId(id: string): void
}

export function useOpsWorkspaceVue(): OpsWorkspaceState {
  const greenhouses = ref<GreenhouseSummary[]>([])
  const greenhouseId = ref('')
  const isLoading = ref(true)
  const error = ref<Error | null>(null)
  const attempt = ref(0)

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
        const result = await listGreenhouses()
        if (!active) return
        greenhouses.value = result
        greenhouseId.value = result.some(({ id }) => id === greenhouseId.value)
          ? greenhouseId.value
          : (result[0]?.id ?? '')
      } catch (loadError) {
        if (active)
          error.value = loadError instanceof Error ? loadError : new Error('温室列表加载失败')
      } finally {
        if (active) isLoading.value = false
      }
    },
    { immediate: true },
  )

  return {
    greenhouses,
    greenhouseId,
    isLoading,
    error,
    retry() {
      isLoading.value = true
      error.value = null
      attempt.value += 1
    },
    setGreenhouseId(id) {
      greenhouseId.value = id
    },
  }
}
