import { createContext, useContext } from 'react'
import type { MqttHealth } from './mqttHealth'

export interface MqttHealthContextValue {
  health: MqttHealth | null
  isLoading: boolean
  error: Error | null
}

export const MqttHealthContext = createContext<MqttHealthContextValue | null>(null)

export function useMqttHealth(): MqttHealthContextValue {
  const context = useContext(MqttHealthContext)
  if (!context) {
    throw new Error('useMqttHealth must be used within MqttHealthProvider')
  }
  return context
}
