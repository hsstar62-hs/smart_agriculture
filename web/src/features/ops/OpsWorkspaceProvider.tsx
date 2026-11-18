import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { listGreenhouses } from '../dashboard/api'
import { OpsWorkspaceContext } from './OpsWorkspaceContext'
import type { GreenhouseSummary } from '../dashboard/types'

export function OpsWorkspaceProvider({ children }: { children: ReactNode }) {
  const [greenhouses, setGreenhouses] = useState<GreenhouseSummary[]>([])
  const [greenhouseId, setGreenhouseId] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true

    void listGreenhouses()
      .then((result) => {
        if (!active) return
        setGreenhouses(result)
        setGreenhouseId((current) =>
          result.some(({ id }) => id === current) ? current : (result[0]?.id ?? ''),
        )
      })
      .catch((loadError: unknown) => {
        if (!active) return
        setError(loadError instanceof Error ? loadError : new Error('温室列表加载失败'))
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [attempt])

  const retry = useCallback(() => {
    setIsLoading(true)
    setError(null)
    setAttempt((value) => value + 1)
  }, [])
  const value = useMemo(
    () => ({
      greenhouses,
      greenhouseId,
      setGreenhouseId,
      isLoading,
      error,
      retry,
    }),
    [greenhouses, greenhouseId, isLoading, error, retry],
  )

  return <OpsWorkspaceContext.Provider value={value}>{children}</OpsWorkspaceContext.Provider>
}
