import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_OPS_APPEARANCE,
  OPS_APPEARANCE_STORAGE_KEY,
  opsAppearanceThemes,
  readOpsAppearance,
  readOpsSceneMotion,
  writeOpsAppearance,
  writeOpsSceneMotion,
} from './opsAppearance'

beforeEach(() => {
  localStorage.clear()
  vi.restoreAllMocks()
})

describe('operations appearance preferences', () => {
  it('stores motion separately without changing existing appearance preferences', () => {
    writeOpsAppearance({ theme: 'night-shift', fontSize: 16 })
    expect(readOpsSceneMotion()).toBe(true)
    writeOpsSceneMotion(false)
    expect(readOpsSceneMotion()).toBe(false)
    expect(readOpsAppearance()).toEqual({ theme: 'night-shift', fontSize: 16 })
    writeOpsSceneMotion(true)
    expect(readOpsSceneMotion()).toBe(true)
  })
  it('shows the updated field-workspace palette in the appearance control', () => {
    expect(opsAppearanceThemes[0].swatches).toEqual([
      '#EEF3F6',
      '#FFFFFF',
      '#2F7958',
      '#E1E9EE',
    ])
  })

  it('uses the greenhouse SCADA default when no local preference exists', () => {
    expect(readOpsAppearance()).toEqual({ theme: 'field', fontSize: 14 })
  })

  it('persists only supported theme and font-size preferences', () => {
    writeOpsAppearance({ theme: 'night-shift', fontSize: 18 })

    expect(localStorage.getItem(OPS_APPEARANCE_STORAGE_KEY)).toBe(
      JSON.stringify({ theme: 'night-shift', fontSize: 18 }),
    )
    expect(readOpsAppearance()).toEqual({ theme: 'night-shift', fontSize: 18 })
  })

  it('falls back safely when the stored preference is malformed or unsupported', () => {
    localStorage.setItem(OPS_APPEARANCE_STORAGE_KEY, '{broken json')
    expect(readOpsAppearance()).toEqual(DEFAULT_OPS_APPEARANCE)

    localStorage.setItem(
      OPS_APPEARANCE_STORAGE_KEY,
      JSON.stringify({ theme: 'purple', fontSize: 40 }),
    )
    expect(readOpsAppearance()).toEqual(DEFAULT_OPS_APPEARANCE)
  })

  it('keeps the workbench usable when browser storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage disabled')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('storage disabled')
    })

    expect(readOpsAppearance()).toEqual(DEFAULT_OPS_APPEARANCE)
    expect(() => writeOpsAppearance({ theme: 'field', fontSize: 14 })).not.toThrow()
  })
})
