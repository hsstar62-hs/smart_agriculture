export const OPS_APPEARANCE_STORAGE_KEY = 'tomato-ops-appearance:v1'
export const OPS_SCENE_MOTION_STORAGE_KEY = 'tomato-ops-scene-motion:v1'

export const DEFAULT_OPS_APPEARANCE: OpsAppearance = {
  theme: 'field',
  fontSize: 14,
}

export const opsAppearanceThemes = [
  {
    id: 'field',
    name: '田野青绿',
    description: '明亮工作台 · 叶绿点缀',
    swatches: ['#EEF3F6', '#FFFFFF', '#2F7958', '#E1E9EE'],
  },
  {
    id: 'daylight',
    name: '日光暖白',
    description: '暖白画布 · 柔和绿褐',
    swatches: ['#F8F7F2', '#FFFFFF', '#587C4B', '#E8E4DB'],
  },
  {
    id: 'night-shift',
    name: '夜间墨绿',
    description: '低照度值守 · 清晰薄荷绿',
    swatches: ['#0C1712', '#14231A', '#75D0A8', '#D9B85B'],
  },
] as const

export type OpsThemeId = (typeof opsAppearanceThemes)[number]['id']

export interface OpsAppearance {
  theme: OpsThemeId
  fontSize: number
}

type AppearanceStorage = Pick<Storage, 'getItem' | 'setItem'>

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isOpsTheme(value: unknown): value is OpsThemeId {
  return opsAppearanceThemes.some((theme) => theme.id === value)
}

function normalizeAppearance(value: unknown): OpsAppearance {
  if (!isRecord(value)) return DEFAULT_OPS_APPEARANCE

  const fontSize = value.fontSize
  return {
    theme: isOpsTheme(value.theme) ? value.theme : DEFAULT_OPS_APPEARANCE.theme,
    fontSize:
      typeof fontSize === 'number' && Number.isInteger(fontSize) && fontSize >= 12 && fontSize <= 18
        ? fontSize
        : DEFAULT_OPS_APPEARANCE.fontSize,
  }
}

function browserStorage(): AppearanceStorage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

export function readOpsAppearance(): OpsAppearance {
  try {
    const raw = browserStorage()?.getItem(OPS_APPEARANCE_STORAGE_KEY)
    return raw ? normalizeAppearance(JSON.parse(raw) as unknown) : DEFAULT_OPS_APPEARANCE
  } catch {
    return DEFAULT_OPS_APPEARANCE
  }
}

export function readOpsSceneMotion(): boolean {
  try { return browserStorage()?.getItem(OPS_SCENE_MOTION_STORAGE_KEY) !== 'off' }
  catch { return true }
}

export function writeOpsSceneMotion(enabled: boolean): void {
  try { browserStorage()?.setItem(OPS_SCENE_MOTION_STORAGE_KEY, enabled ? 'on' : 'off') }
  catch { /* Background preferences must not block operations. */ }
}

export function writeOpsAppearance(value: OpsAppearance): void {
  try {
    browserStorage()?.setItem(
      OPS_APPEARANCE_STORAGE_KEY,
      JSON.stringify(normalizeAppearance(value)),
    )
  } catch {
    // Display preferences are optional; disabled browser storage must not block operations.
  }
}
