import { onUnmounted, ref, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'
import { loadDashboard, type DashboardLoadOptions } from '@/features/dashboard/api'
import type { DashboardSnapshot, TimeRangeHours } from '@/features/dashboard/types'

export interface DashboardVueState {
  snapshot: Readonly<Ref<DashboardSnapshot | null>>
  error: Readonly<Ref<Error | null>>
  isLoading: Readonly<Ref<boolean>>
  refresh(): void
}

const dashboardRequestTimeoutMs = 15_000
const defaultDashboardPollIntervalMs = 60_000
const dashboardTimeoutMessage = '温室监测数据请求超时，请检查网络后重试。'

export interface DashboardVueOptions extends Pick<DashboardLoadOptions, 'includeReadings' | 'includeAlarms'> {
  pollIntervalMs?: number
}

function normalizeError(error: unknown): Error {
  if (
    (error instanceof Error && error.name === 'AbortError') ||
    (typeof error === 'object' && error !== null && 'name' in error && error.name === 'AbortError')
  ) {
    return new Error('温室监测数据请求已中断，请检查网络后重试。')
  }
  return error instanceof Error ? error : new Error('数据加载失败')
}

export function useDashboardVue(
  greenhouseId: MaybeRefOrGetter<string>,
  rangeHours: Ref<TimeRangeHours>,
  loadOptions: DashboardVueOptions = {},
): DashboardVueState {
  const snapshot = ref<DashboardSnapshot | null>(null)
  const error = ref<Error | null>(null)
  const isLoading = ref(true)
  const refreshToken = ref(0)
  const pollIntervalMs = loadOptions.pollIntervalMs ?? defaultDashboardPollIntervalMs
  const dashboardLoadOptions: Pick<DashboardLoadOptions, 'includeReadings' | 'includeAlarms'> = {
    ...(loadOptions.includeReadings === undefined
      ? {}
      : { includeReadings: loadOptions.includeReadings }),
    ...(loadOptions.includeAlarms === undefined
      ? {}
      : { includeAlarms: loadOptions.includeAlarms }),
  }
  let currentKey = ''

  const stop = watch(
    () => [toValue(greenhouseId), rangeHours.value, refreshToken.value] as const,
    ([currentGreenhouseId, range, currentRefreshToken], _previous, onCleanup) => {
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

      const fetchSnapshot = async (forceRefresh = false) => {
        if (inFlight) return
        inFlight = true
        if (active) {
          error.value = null
          isLoading.value = snapshot.value === null
        }
        const controller = new AbortController()
        let timedOut = false
        let requestTimeout: number | undefined
        const timeoutPromise = new Promise<never>((_resolve, reject) => {
          requestTimeout = window.setTimeout(() => {
            timedOut = true
            controller.abort()
            reject(new Error(dashboardTimeoutMessage))
          }, dashboardRequestTimeoutMs)
        })
        try {
          const sinceIso = new Date(Date.now() - range * 60 * 60 * 1000).toISOString()
          const nextSnapshot = await Promise.race([
            loadDashboard(currentGreenhouseId, sinceIso, {
              ...dashboardLoadOptions,
              forceRefresh: forceRefresh || currentRefreshToken > 0,
              signal: controller.signal,
            }),
            timeoutPromise,
          ])
          if (active) {
            snapshot.value = nextSnapshot
            error.value = null
          }
        } catch (loadError) {
          if (active)
            error.value = timedOut ? new Error(dashboardTimeoutMessage) : normalizeError(loadError)
        } finally {
          if (requestTimeout !== undefined) window.clearTimeout(requestTimeout)
          inFlight = false
          if (active) isLoading.value = false
        }
      }

      void fetchSnapshot(currentRefreshToken > 0)
      const interval = window.setInterval(
        () => void fetchSnapshot(true),
        pollIntervalMs,
      )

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
