import { useEffect, useState, type ReactNode } from 'react'
import { loadMqttHealth } from './mqttHealth'
import { MqttHealthContext } from './MqttHealthContext'

export function MqttHealthProvider({ children }: { children: ReactNode }) {
  const [health, setHealth] = useState<Awaited<ReturnType<typeof loadMqttHealth>> | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)

  useEffect(() => {
    let active = true
    let inFlight = false

    const poll = async () => {
      if (inFlight) return
      inFlight = true
      try {
        const nextHealth = await loadMqttHealth()
        if (active) {
          setHealth(nextHealth)
          setError(null)
        }
      } catch (loadError: unknown) {
        if (active) {
          setError(loadError instanceof Error ? loadError : new Error('MQTT 健康检查失败'))
        }
      } finally {
        inFlight = false
        if (active) setIsLoading(false)
      }
    }

    void poll()
    const interval = window.setInterval(() => void poll(), 10_000)

    return () => {
      active = false
      window.clearInterval(interval)
    }
  }, [])

  return (
    <MqttHealthContext.Provider value={{ health, isLoading, error }}>
      {children}
    </MqttHealthContext.Provider>
  )
}
