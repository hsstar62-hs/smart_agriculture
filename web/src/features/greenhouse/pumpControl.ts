export type PumpOperationalState = 'running' | 'standby'
export type PumpDisplayState = PumpOperationalState | 'unknown'

export interface PumpStatus {
  state: PumpDisplayState
  isObserving: boolean
}

const START_WATERING_BELOW = 35
const STOP_WATERING_ABOVE = 40

export function derivePumpStatus(
  soilMoisture: number | null | undefined,
  previousState: PumpOperationalState | null,
): PumpStatus {
  if (typeof soilMoisture !== 'number' || !Number.isFinite(soilMoisture)) {
    return { state: 'unknown', isObserving: false }
  }

  if (soilMoisture < START_WATERING_BELOW) {
    return { state: 'running', isObserving: false }
  }
  if (soilMoisture > STOP_WATERING_ABOVE) {
    return { state: 'standby', isObserving: false }
  }

  return { state: previousState ?? 'standby', isObserving: true }
}
