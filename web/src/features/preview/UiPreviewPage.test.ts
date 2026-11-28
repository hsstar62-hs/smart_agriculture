import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import UiPreviewPage from './UiPreviewPage.vue'

describe('UiPreviewPage', () => {
  it('lists six design directions and opens the selected workbench', async () => {
    const wrapper = mount(UiPreviewPage)

    expect(wrapper.get('[aria-label="六套工作台设计方案"]').findAll('button')).toHaveLength(6)
    await wrapper.get('button[aria-label="进入方案 A：Omarchy Dark"]').trigger('click')

    expect(wrapper.get('[data-testid="preview-workbench"]').attributes('data-design-id')).toBe(
      'omarchy',
    )
    expect(wrapper.get('button[aria-label="返回六套方案"]')).toBeTruthy()
  })

  it('returns to the chooser and switches designs without navigating away', async () => {
    const wrapper = mount(UiPreviewPage)

    await wrapper.get('button[aria-label="进入方案 C：Industrial SCADA"]').trigger('click')
    await wrapper.get('button[aria-label="切换到 Apple Minimal"]').trigger('click')
    expect(wrapper.get('[data-testid="preview-workbench"]').attributes('data-design-id')).toBe(
      'apple',
    )

    await wrapper.get('button[aria-label="返回六套方案"]').trigger('click')
    expect(wrapper.find('[aria-label="六套工作台设计方案"]').exists()).toBe(true)
  })
})
