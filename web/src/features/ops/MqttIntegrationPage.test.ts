import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { MqttHealth } from '@/features/ops/mqttHealth'
import { opsMqttKey } from './opsVueKeys'

import MqttIntegrationPage from './MqttIntegrationPage.vue'

const topic = 'yc/tomato/v1/greenhouses/YC-TOMATO-01/devices/STM32-T01/telemetry'

function createHealth(overrides: Partial<MqttHealth> = {}): MqttHealth {
  return {
    status: 'ok',
    brokerConnected: true,
    ingestDegraded: false,
    startedAt: '2026-11-25T08:00:00.000Z',
    lastMessageAt: null,
    lastMessageDeviceCode: null,
    acceptedCount: 0,
    rejectedCount: 0,
    ...overrides,
  }
}

function renderPage({
  health = createHealth(),
  isLoading = false,
  error = null,
}: { health?: MqttHealth | null; isLoading?: boolean; error?: Error | null } = {}) {
  const state = { health: ref(health), isLoading: ref(isLoading), error: ref(error) }
  const wrapper = mount(MqttIntegrationPage, {
    global: { provide: { [opsMqttKey as symbol]: state } },
  })
  return { state, wrapper }
}

beforeEach(() => vi.clearAllMocks())

describe('MqttIntegrationPage', () => {
  it('shows the existing topic and safe example while waiting for first telemetry', () => {
    const { wrapper } = renderPage()
    expect(wrapper.get('.mqtt-status-copy strong').text()).toBe('等待首条遥测')
    expect(wrapper.text()).toContain(topic)
    expect(wrapper.get('[aria-label="MQTT 示例 payload"]').text()).toContain('schema_version')
    expect(wrapper.get('[aria-label="MQTT 示例 payload"]').text()).toContain('air_temperature')
    expect(wrapper.text()).toContain('不含连接凭证')
    expect(wrapper.text()).not.toMatch(/password|username|service_role|密钥/i)
    wrapper.unmount()
  })

  it('renders the current broker activity and counters without claiming gateway online', () => {
    const { wrapper } = renderPage({
      health: createHealth({
        lastMessageAt: new Date().toISOString(),
        lastMessageDeviceCode: 'STM32-T01',
        acceptedCount: 12,
        rejectedCount: 2,
      }),
    })
    expect(wrapper.get('.mqtt-status-copy strong').text()).toBe('Broker在线')
    expect(wrapper.get('[aria-label="最近消息设备"]').text()).toContain('STM32-T01')
    expect(wrapper.get('[aria-label="成功入库"]').text()).toContain('12')
    expect(wrapper.get('[aria-label="拒收消息"]').text()).toContain('2')
    expect(wrapper.text()).toContain('不代表实体网关在线')
    wrapper.unmount()
  })

  it('shows the original disconnected and stale state mapping', () => {
    const { wrapper } = renderPage({ health: createHealth({ brokerConnected: false }) })
    expect(wrapper.get('.mqtt-status-copy strong').text()).toBe('未连接')
    wrapper.unmount()

    const stale = renderPage({
      health: createHealth({ lastMessageAt: '2000-01-01T00:00:00.000Z' }),
    })
    expect(stale.wrapper.get('.mqtt-status-copy strong').text()).toBe('数据陈旧')
    stale.wrapper.unmount()
  })

  it('labels loading and error states, keeping a previous successful health result visible', () => {
    const loading = renderPage({ health: null, isLoading: true })
    expect(loading.wrapper.get('[role="status"]').text()).toContain('正在检查 MQTT 桥接')
    expect(loading.wrapper.get('.mqtt-status-copy strong').text()).toBe('未知/未连接')
    loading.wrapper.unmount()

    const error = renderPage({
      health: createHealth({ acceptedCount: 7 }),
      error: new Error('MQTT 健康接口不可用'),
    })
    expect(error.wrapper.get('[role="alert"]').text()).toContain('MQTT 健康接口不可用')
    expect(error.wrapper.get('[role="alert"]').text()).toContain('仍显示最近一次成功状态')
    expect(error.wrapper.get('[aria-label="成功入库"]').text()).toContain('7')
    error.wrapper.unmount()
  })

  it('copies the displayed topic and payload with an accessible confirmation', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    const { wrapper } = renderPage()
    await wrapper.get('button[aria-label="复制主题"]').trigger('click')
    expect(writeText).toHaveBeenNthCalledWith(1, topic)
    expect(wrapper.get('[aria-live="polite"]').text()).toContain('主题已复制')

    await wrapper.get('button[aria-label="复制示例"]').trigger('click')
    expect(writeText.mock.calls[1]?.[0]).toContain('"schema_version": 1')
    expect(wrapper.get('[aria-live="polite"]').text()).toContain('示例 payload 已复制')
    wrapper.unmount()
  })
})
