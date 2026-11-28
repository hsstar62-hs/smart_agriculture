import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import PreviewWorkbench from './PreviewWorkbench.vue'

describe('PreviewWorkbench', () => {
  it('emits design switches and updates workbench sections', async () => {
    const wrapper = mount(PreviewWorkbench, { props: { designId: 'scada' } })

    await wrapper.get('button[aria-label="切换到 Apple Minimal"]').trigger('click')
    expect(wrapper.emitted('selectDesign')?.[0]).toEqual(['apple'])

    await wrapper
      .get('nav[aria-label="运维工作区模块"] button[aria-label="系统设置 设置"]')
      .trigger('click')
    expect(wrapper.text()).toContain('工作台偏好')
    expect(wrapper.find('[role="group"][aria-label="温室主题配色"]').exists()).toBe(true)
  })

  it('keeps local search and simulated alert acknowledgement interactive', async () => {
    const wrapper = mount(PreviewWorkbench, { props: { designId: 'apple' } })

    await wrapper
      .get('nav[aria-label="运维工作区模块"] button[aria-label="设备管理 设备"]')
      .trigger('click')
    await wrapper.get('button[aria-label="搜索"]').trigger('click')
    await wrapper.get('input[aria-label="搜索设备"]').setValue('STM-AIR-E')
    expect(wrapper.text()).toContain('东侧空气温湿度节点')
    expect(wrapper.text()).not.toContain('循环风机 2 号')

    await wrapper
      .get('nav[aria-label="运维工作区模块"] button[aria-label="告警中心 告警"]')
      .trigger('click')
    await wrapper.get('button[aria-label="确认"]').trigger('click')
    expect(wrapper.text()).toContain('已确认')
  })
})
