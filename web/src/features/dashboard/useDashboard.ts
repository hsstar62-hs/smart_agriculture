import { useCallback, useEffect, useRef, useState } from 'react'
import { loadDashboard } from './api'
import type { DashboardSnapshot, TimeRangeHours } from './types'

interface DashboardState {
  snapshot: DashboardSnapshot | null
  error: Error | null
  isLoading: boolean
  refresh(): void
}

function normalizeError(error: unknown): Error {
  return error instanceof Error ? error : new Error('数据加载失败')
}

export function useDashboard(greenhouseId: string, rangeHours: TimeRangeHours): DashboardState {
  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(null)
  const [error, setError] = useState<Error | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [refreshToken, setRefreshToken] = useState(0)
  const currentKey = useRef('')

  useEffect(() => {
    let active = true
    let inFlight = false
    const queryKey = `${greenhouseId}:${rangeHours}`
    const changedKey = currentKey.current !== queryKey
    currentKey.current = queryKey

    if (changedKey) {
      setSnapshot(null)
      setError(null)
      setIsLoading(true)
    }

    const fetchSnapshot = async () => {
      if (inFlight) return
      inFlight = true

      try {
        const sinceIso = new Date(Date.now() - rangeHours * 60 * 60 * 1000).toISOString()
        const nextSnapshot = await loadDashboard(greenhouseId, sinceIso)
        if (!active) return
        setSnapshot(nextSnapshot)
        setError(null)
      } catch (loadError) {
        if (active) setError(normalizeError(loadError))
      } finally {
        inFlight = false
        if (active) setIsLoading(false)
      }
    }

    void fetchSnapshot()
    const interval = window.setInterval(() => void fetchSnapshot(), 60_000)

    return () => {
      active = false
      window.clearInterval(interval)
    }
  }, [greenhouseId, rangeHours, refreshToken])

  const refresh = useCallback(() => {
    setRefreshToken((token) => token + 1)
  }, [])

  return { snapshot, error, isLoading, refresh }
}
