import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import AsyncState from './AsyncState.vue'

describe('AsyncState', () => {
  it('announces loading and empty states without showing an action', () => {
    const loading = mount(AsyncState, { props: { kind: 'loading' } })
    expect(loading.get('[role="status"]').text()).toContain('正在加载监测数据')
    expect(loading.find('button').exists()).toBe(false)

    const empty = mount(AsyncState, { props: { kind: 'empty' } })
    expect(empty.get('[role="status"]').text()).toBe('暂无传感器读数')
  })

  it('announces errors and emits a retry request', async () => {
    const wrapper = mount(AsyncState, {
      props: { kind: 'error', message: '数据服务不可用' },
    })

    expect(wrapper.get('[role="alert"]').text()).toContain('数据服务不可用')
    await wrapper.get('button[aria-label="重试"]').trigger('click')
    expect(wrapper.emitted('retry')).toHaveLength(1)
  })
})
