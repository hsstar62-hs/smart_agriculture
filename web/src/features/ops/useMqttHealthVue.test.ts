import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h, toRef } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MqttHealth } from '@/features/ops/mqttHealth'

const healthMocks = vi.hoisted(() => ({ loadMqttHealth: vi.fn() }))
vi.mock('@/features/ops/mqttHealth', () => ({ loadMqttHealth: healthMocks.loadMqttHealth }))

import { useMqttHealthVue } from './useMqttHealthVue'

const health: MqttHealth = {
  status: 'ok',
  brokerConnected: true,
  ingestDegraded: false,
  startedAt: '2026-11-12T08:00:00Z',
  lastMessageAt: '2026-11-12T09:00:00Z',
  lastMessageDeviceCode: 'STM32-T01',
  acceptedCount: 1,
  rejectedCount: 0,
}

const Probe = defineComponent({
  props: { enabled: { type: Boolean, default: true } },
  setup(props) {
    const state = useMqttHealthVue(toRef(props, 'enabled'))
    return () =>
      h('section', [
        h('output', { 'aria-label': '加载状态' }, state.isLoading.value ? '加载中' : '已检查'),
        h(
          'output',
          { 'aria-label': '连接状态' },
          state.health.value?.brokerConnected ? 'Broker在线' : '未连接',
        ),
        h(
          'output',
          { 'aria-label': '最近设备' },
          state.health.value?.lastMessageDeviceCode ?? '无',
        ),
        state.error.value ? h('p', { role: 'alert' }, state.error.value.message) : null,
      ])
  },
})

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  healthMocks.loadMqttHealth.mockResolvedValue(health)
})
afterEach(() => vi.useRealTimers())

describe('useMqttHealthVue', () => {
  it('polls every ten seconds, prevents overlap, and stops on the simulation-only route', async () => {
    const wrapper = mount(Probe)
    await flushPromises()
    expect(wrapper.get('[aria-label="连接状态"]').text()).toBe('Broker在线')
    expect(wrapper.get('[aria-label="最近设备"]').text()).toBe('STM32-T01')
    expect(healthMocks.loadMqttHealth).toHaveBeenCalledOnce()

    let finishRequest!: (value: MqttHealth) => void
    healthMocks.loadMqttHealth.mockReturnValueOnce(
      new Promise((resolve) => {
        finishRequest = resolve
      }),
    )
    await vi.advanceTimersByTimeAsync(10_000)
    await vi.advanceTimersByTimeAsync(20_000)
    expect(healthMocks.loadMqttHealth).toHaveBeenCalledTimes(2)
    finishRequest(health)
    await flushPromises()

    await wrapper.setProps({ enabled: false })
    const callsWhenDisabled = healthMocks.loadMqttHealth.mock.calls.length
    await vi.advanceTimersByTimeAsync(30_000)
    expect(healthMocks.loadMqttHealth).toHaveBeenCalledTimes(callsWhenDisabled)
    expect(wrapper.get('[aria-label="连接状态"]').text()).toBe('未连接')
    wrapper.unmount()
  })

  it('keeps the last known state and surfaces polling failures', async () => {
    const wrapper = mount(Probe)
    await flushPromises()
    healthMocks.loadMqttHealth.mockRejectedValueOnce(new Error('bridge timeout'))
    await vi.advanceTimersByTimeAsync(10_000)
    await flushPromises()
    expect(wrapper.get('[aria-label="连接状态"]').text()).toBe('Broker在线')
    expect(wrapper.get('[role="alert"]').text()).toBe('bridge timeout')
    wrapper.unmount()
  })
})
