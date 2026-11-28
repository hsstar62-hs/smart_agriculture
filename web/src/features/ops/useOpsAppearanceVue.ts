import { ref, watch } from 'vue'
import {
  readOpsAppearance,
  writeOpsAppearance,
  type OpsThemeId,
} from '@/features/ops/opsAppearance'

export function useOpsAppearanceVue() {
  const initial = readOpsAppearance()
  const theme = ref<OpsThemeId>(initial.theme)
  const fontSize = ref(initial.fontSize)

  watch(
    [theme, fontSize],
    ([nextTheme, nextFontSize]) => {
      writeOpsAppearance({ theme: nextTheme, fontSize: nextFontSize })
    },
    { immediate: true },
  )

  return {
    theme,
    fontSize,
    setTheme(nextTheme: OpsThemeId) {
      theme.value = nextTheme
    },
    setFontSize(nextFontSize: number) {
      fontSize.value = Math.min(18, Math.max(12, Math.round(nextFontSize)))
    },
  }
}
