import { ref, watch, type Ref } from 'vue'
import { loadMqttHealth, type MqttHealth } from '@/features/ops/mqttHealth'

export interface MqttHealthState {
  health: Ref<MqttHealth | null>
  isLoading: Ref<boolean>
  error: Ref<Error | null>
}

export function useMqttHealthVue(enabled: Readonly<Ref<boolean>>): MqttHealthState {
  const health = ref<MqttHealth | null>(null)
  const isLoading = ref(true)
  const error = ref<Error | null>(null)

  watch(
    enabled,
    (isEnabled, _wasEnabled, onCleanup) => {
      if (!isEnabled) {
        health.value = null
        error.value = null
        isLoading.value = false
        return
      }

      let active = true
      let inFlight = false
      isLoading.value = true

      const poll = async () => {
        if (inFlight) return
        inFlight = true
        try {
          const next = await loadMqttHealth()
          if (active) {
            health.value = next
            error.value = null
          }
        } catch (loadError) {
          if (active)
            error.value = loadError instanceof Error ? loadError : new Error('MQTT 健康检查失败')
        } finally {
          inFlight = false
          if (active) isLoading.value = false
        }
      }

      const timer = window.setInterval(() => void poll(), 10_000)
      onCleanup(() => {
        active = false
        window.clearInterval(timer)
      })
      void poll()
    },
    { immediate: true },
  )

  return { health, isLoading, error }
}
