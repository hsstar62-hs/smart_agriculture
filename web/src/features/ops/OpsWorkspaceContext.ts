import { createContext, useContext } from 'react'
import type { GreenhouseSummary } from '../dashboard/types'

export interface OpsWorkspaceValue {
  greenhouses: GreenhouseSummary[]
  greenhouseId: string
  setGreenhouseId(id: string): void
  isLoading: boolean
  error: Error | null
  retry(): void
}

export const OpsWorkspaceContext = createContext<OpsWorkspaceValue | null>(null)

export function useOpsWorkspace(): OpsWorkspaceValue {
  const context = useContext(OpsWorkspaceContext)
  if (!context) {
    throw new Error('useOpsWorkspace must be used within OpsWorkspaceProvider')
  }
  return context
}
