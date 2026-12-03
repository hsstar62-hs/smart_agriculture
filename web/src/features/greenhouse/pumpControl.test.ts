import { describe, expect, it } from 'vitest'
import { derivePumpStatus } from './pumpControl'

describe('derivePumpStatus', () => {
  it('starts watering below the lower threshold', () => {
    expect(derivePumpStatus(34.9, null)).toEqual({ state: 'running', isObserving: false })
  })

  it('stops watering above the upper threshold', () => {
    expect(derivePumpStatus(40.1, 'running')).toEqual({ state: 'standby', isObserving: false })
  })

  it('retains a running pump and flags the hysteresis band for observation', () => {
    expect(derivePumpStatus(37.5, 'running')).toEqual({ state: 'running', isObserving: true })
  })

  it('retains a standby pump and flags the hysteresis band for observation', () => {
    expect(derivePumpStatus(37.5, 'standby')).toEqual({ state: 'standby', isObserving: true })
  })

  it('starts in standby with an observation note when the first reading is inside the band', () => {
    expect(derivePumpStatus(37.5, null)).toEqual({ state: 'standby', isObserving: true })
  })

  it('treats both thresholds as part of the hysteresis band', () => {
    expect(derivePumpStatus(35, 'running')).toEqual({ state: 'running', isObserving: true })
    expect(derivePumpStatus(40, 'standby')).toEqual({ state: 'standby', isObserving: true })
  })

  it('marks the pump state unknown when the reading is missing or invalid', () => {
    expect(derivePumpStatus(null, null)).toEqual({ state: 'unknown', isObserving: false })
    expect(derivePumpStatus(Number.NaN, 'running')).toEqual({ state: 'unknown', isObserving: false })
  })
})
