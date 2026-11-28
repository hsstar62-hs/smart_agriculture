import { flushPromises } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createGreenhouseSummary } from '@/test/factories'

const apiMocks = vi.hoisted(() => ({ listGreenhouses: vi.fn() }))
vi.mock('@/features/dashboard/api', () => apiMocks)

import { useOpsWorkspaceVue } from './useOpsWorkspaceVue'

function probe() {
  return defineComponent({
    setup() {
      const state = useOpsWorkspaceVue()
      return () =>
        h('section', [
          h('output', { 'aria-label': '加载状态' }, state.isLoading.value ? '加载中' : '已加载'),
          h('output', { 'aria-label': '当前温室' }, state.greenhouseId.value || '无'),
          h('output', { 'aria-label': '温室数量' }, String(state.greenhouses.value.length)),
          state.error.value ? h('p', { role: 'alert' }, state.error.value.message) : null,
          ...state.greenhouses.value.map((item) =>
            h('button', { onClick: () => state.setGreenhouseId(item.id) }, `选择 ${item.name}`),
          ),
          h('button', { onClick: state.retry }, '重试'),
        ])
    },
  })
}

const first = createGreenhouseSummary()
const second = createGreenhouseSummary({ id: 'greenhouse-2', name: '运城二号温室' })

beforeEach(() => {
  vi.clearAllMocks()
  apiMocks.listGreenhouses.mockResolvedValue([first, second])
})

describe('useOpsWorkspaceVue', () => {
  it('loads the greenhouse list and selects the first greenhouse', async () => {
    const wrapper = mount(probe())
    expect(wrapper.get('[aria-label="加载状态"]').text()).toBe('加载中')
    await flushPromises()
    expect(wrapper.get('[aria-label="当前温室"]').text()).toBe(first.id)
    expect(wrapper.get('[aria-label="温室数量"]').text()).toBe('2')
    wrapper.unmount()
  })

  it('retains a valid selection, handles empty/error responses, and retries', async () => {
    apiMocks.listGreenhouses.mockResolvedValueOnce([first, second])
    const wrapper = mount(probe())
    await flushPromises()
    await wrapper.get('button:nth-of-type(2)').trigger('click')
    expect(wrapper.get('[aria-label="当前温室"]').text()).toBe(second.id)

    apiMocks.listGreenhouses
      .mockRejectedValueOnce(new Error('数据库暂不可用'))
      .mockResolvedValueOnce([])
    await wrapper.get('button:last-child').trigger('click')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toBe('数据库暂不可用')
    await wrapper.get('button:last-child').trigger('click')
    await flushPromises()
    expect(wrapper.get('[aria-label="温室数量"]').text()).toBe('0')
    expect(apiMocks.listGreenhouses).toHaveBeenCalledTimes(3)
    wrapper.unmount()
  })
})
