import { onUnmounted, ref, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'
import { loadDashboard } from '@/features/dashboard/api'
import type { DashboardSnapshot, TimeRangeHours } from '@/features/dashboard/types'

export interface DashboardVueState {
  snapshot: Readonly<Ref<DashboardSnapshot | null>>
  error: Readonly<Ref<Error | null>>
  isLoading: Readonly<Ref<boolean>>
  refresh(): void
}

function normalizeError(error: unknown): Error {
  return error instanceof Error ? error : new Error('数据加载失败')
}

export function useDashboardVue(
  greenhouseId: MaybeRefOrGetter<string>,
  rangeHours: Ref<TimeRangeHours>,
): DashboardVueState {
  const snapshot = ref<DashboardSnapshot | null>(null)
  const error = ref<Error | null>(null)
  const isLoading = ref(true)
  const refreshToken = ref(0)
  let currentKey = ''

  const stop = watch(
    () => [toValue(greenhouseId), rangeHours.value, refreshToken.value] as const,
    ([currentGreenhouseId, range], _previous, onCleanup) => {
      let active = true
      let inFlight = false
      const queryKey = `${currentGreenhouseId}:${range}`
      const changedKey = currentKey !== queryKey
      currentKey = queryKey

      if (changedKey) {
        snapshot.value = null
        error.value = null
        isLoading.value = true
      }

      if (!currentGreenhouseId) {
        snapshot.value = null
        error.value = null
        isLoading.value = false
        return
      }

      const fetchSnapshot = async () => {
        if (inFlight) return
        inFlight = true
        try {
          const sinceIso = new Date(Date.now() - range * 60 * 60 * 1000).toISOString()
          const nextSnapshot = await loadDashboard(currentGreenhouseId, sinceIso)
          if (active) {
            snapshot.value = nextSnapshot
            error.value = null
          }
        } catch (loadError) {
          if (active) error.value = normalizeError(loadError)
        } finally {
          inFlight = false
          if (active) isLoading.value = false
        }
      }

      void fetchSnapshot()
      const interval = window.setInterval(() => void fetchSnapshot(), 60_000)

      onCleanup(() => {
        active = false
        window.clearInterval(interval)
      })
    },
    { immediate: true },
  )

  onUnmounted(stop)

  return {
    snapshot,
    error,
    isLoading,
    refresh: () => {
      refreshToken.value += 1
    },
  }
}
