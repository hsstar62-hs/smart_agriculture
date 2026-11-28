import { mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  DEFAULT_OPS_APPEARANCE,
  OPS_APPEARANCE_STORAGE_KEY,
  type OpsThemeId,
} from '@/features/ops/opsAppearance'

import { useOpsAppearanceVue } from './useOpsAppearanceVue'

const Probe = defineComponent({
  setup() {
    const appearance = useOpsAppearanceVue()
    return () =>
      h('section', [
        h('output', { 'aria-label': '当前主题' }, appearance.theme.value),
        h('output', { 'aria-label': '当前字号' }, String(appearance.fontSize.value)),
        ...(['field', 'daylight', 'night-shift'] as OpsThemeId[]).map((theme) =>
          h('button', { onClick: () => appearance.setTheme(theme) }, theme),
        ),
        h('input', {
          type: 'range',
          'aria-label': '工作台字号',
          min: '12',
          max: '18',
          value: appearance.fontSize.value,
          onInput: (event: Event) =>
            appearance.setFontSize(Number((event.target as HTMLInputElement).value)),
        }),
      ])
  },
})

beforeEach(() => localStorage.clear())

describe('useOpsAppearanceVue', () => {
  it('reads, normalizes, and persists theme and font preferences with the existing key', async () => {
    localStorage.setItem(
      OPS_APPEARANCE_STORAGE_KEY,
      JSON.stringify({ theme: 'night-shift', fontSize: 18 }),
    )
    const wrapper = mount(Probe)
    expect(wrapper.get('[aria-label="当前主题"]').text()).toBe('night-shift')
    expect(wrapper.get('[aria-label="当前字号"]').text()).toBe('18')

    await wrapper.get('button:nth-of-type(2)').trigger('click')
    await wrapper.get('input[type="range"]').setValue('12')
    const saved = JSON.parse(localStorage.getItem(OPS_APPEARANCE_STORAGE_KEY) ?? '{}')
    expect(saved).toEqual({ theme: 'daylight', fontSize: 12 })
    wrapper.unmount()
  })

  it('falls back to safe defaults for malformed persisted values', () => {
    localStorage.setItem(OPS_APPEARANCE_STORAGE_KEY, '{broken')
    const wrapper = mount(Probe)
    expect(wrapper.get('[aria-label="当前主题"]').text()).toBe(DEFAULT_OPS_APPEARANCE.theme)
    expect(wrapper.get('[aria-label="当前字号"]').text()).toBe(
      String(DEFAULT_OPS_APPEARANCE.fontSize),
    )
    wrapper.unmount()
  })
})
