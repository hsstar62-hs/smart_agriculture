import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import type { MqttHealth } from './mqttHealth'
import { MqttHealthContext } from './MqttHealthContext'
import { MqttIntegrationPage } from './MqttIntegrationPage'

const topic = 'yc/tomato/v1/greenhouses/YC-TOMATO-01/devices/STM32-T01/telemetry'

function createHealth(overrides: Partial<MqttHealth> = {}): MqttHealth {
  return {
    status: 'ok',
    brokerConnected: true,
    ingestDegraded: false,
    startedAt: '2026-11-13T00:00:00.000Z',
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
}: {
  health?: MqttHealth | null
  isLoading?: boolean
  error?: Error | null
} = {}) {
  return render(
    <MqttHealthContext.Provider value={{ health, isLoading, error }}>
      <MemoryRouter>
        <MqttIntegrationPage />
      </MemoryRouter>
    </MqttHealthContext.Provider>,
  )
}

describe('MQTT integration page', () => {
  it('shows waiting for the first telemetry message while the broker is connected', () => {
    renderPage()

    expect(screen.getByText('等待首条遥测')).toBeInTheDocument()
    expect(screen.getByText(topic)).toBeInTheDocument()
    expect(screen.getByText(/schema_version/)).toBeInTheDocument()
    expect(screen.queryByText(/password|username|service_role|密钥/i)).not.toBeInTheDocument()
  })

  it('shows recent accepted message metadata as broker activity', () => {
    renderPage({
      health: createHealth({
        lastMessageAt: new Date().toISOString(),
        lastMessageDeviceCode: 'STM32-T01',
        acceptedCount: 12,
      }),
    })

    expect(screen.getByText('Broker在线')).toBeInTheDocument()
    expect(screen.getByText('STM32-T01')).toBeInTheDocument()
    expect(screen.getByText('12')).toBeInTheDocument()
    expect(
      screen.getByText('该状态表示本地桥接服务的 MQTT 活动，不代表实体网关在线。'),
    ).toBeInTheDocument()
  })

  it('marks a message older than two hours as stale', () => {
    renderPage({
      health: createHealth({ lastMessageAt: '2000-01-01T00:00:00.000Z' }),
    })

    expect(screen.getByText('数据陈旧')).toBeInTheDocument()
  })

  it('prioritizes an ingest retry state', () => {
    renderPage({ health: createHealth({ ingestDegraded: true, status: 'degraded' }) })

    expect(screen.getByText('入库重试中')).toBeInTheDocument()
  })

  it('shows disconnected when the broker is not connected', () => {
    renderPage({ health: createHealth({ brokerConnected: false }) })

    expect(screen.getByText('未连接')).toBeInTheDocument()
  })

  it('shows an unknown state while loading or after a health error', () => {
    const { rerender } = renderPage({ health: null, isLoading: true })

    expect(screen.getByRole('status')).toHaveTextContent('正在检查 MQTT 桥接')
    expect(screen.getByText('未知/未连接')).toBeInTheDocument()

    rerender(
      <MqttHealthContext.Provider
        value={{ health: null, isLoading: false, error: new Error('bridge timeout') }}
      >
        <MemoryRouter>
          <MqttIntegrationPage />
        </MemoryRouter>
      </MqttHealthContext.Provider>,
    )

    expect(screen.getByText('未知/未连接')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('bridge timeout')
  })

  it('copies the displayed topic and payload with an accessible confirmation', async () => {
    const user = userEvent.setup()
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })
    renderPage()

    await user.click(screen.getByRole('button', { name: '复制主题' }))
    expect(writeText).toHaveBeenNthCalledWith(1, topic)
    expect(await screen.findByText('主题已复制')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '复制示例' }))
    const copiedPayload = writeText.mock.calls[1][0] as string
    expect(copiedPayload).toContain('"schema_version": 1')
    expect(copiedPayload).toContain('"metric": "air_temperature"')
    expect(copiedPayload).toContain('"quality": "good"')
    expect(await screen.findByText('示例 payload 已复制')).toBeInTheDocument()
  })
})
