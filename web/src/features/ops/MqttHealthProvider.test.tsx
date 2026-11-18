import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MqttHealth } from './mqttHealth'

const healthMocks = vi.hoisted(() => ({ loadMqttHealth: vi.fn() }))

vi.mock('./mqttHealth', () => ({ loadMqttHealth: healthMocks.loadMqttHealth }))

import { MqttHealthProvider } from './MqttHealthProvider'
import { useMqttHealth } from './MqttHealthContext'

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

function HealthProbe({ label }: { label: string }) {
  const { health: current, error, isLoading } = useMqttHealth()
  return (
    <section>
      <span>{label}</span>
      <output aria-label={`${label}状态`}>
        {isLoading ? '加载中' : current?.brokerConnected ? 'Broker在线' : '未连接'}
      </output>
      <output aria-label={`${label}设备`}>{current?.lastMessageDeviceCode ?? '无'}</output>
      {error && <p role="alert">{error.message}</p>}
    </section>
  )
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  healthMocks.loadMqttHealth.mockResolvedValue(health)
})

afterEach(() => {
  vi.useRealTimers()
})

describe('shared MQTT health provider', () => {
  it('loads once for multiple consumers, retains the last health on error and stops polling after unmount', async () => {
    healthMocks.loadMqttHealth
      .mockResolvedValueOnce(health)
      .mockRejectedValueOnce(new Error('bridge timeout'))
    const view = render(
      <MqttHealthProvider>
        <HealthProbe label="header" />
        <HealthProbe label="page" />
      </MqttHealthProvider>,
    )

    expect(screen.getByLabelText('header状态')).toHaveTextContent('加载中')
    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(screen.getByLabelText('header状态')).toHaveTextContent('Broker在线')
    expect(screen.getByLabelText('page设备')).toHaveTextContent('STM32-T01')
    expect(healthMocks.loadMqttHealth).toHaveBeenCalledOnce()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000)
    })
    expect(screen.getByLabelText('header状态')).toHaveTextContent('Broker在线')
    expect(screen.getByLabelText('page设备')).toHaveTextContent('STM32-T01')
    expect(screen.getAllByRole('alert')).toHaveLength(2)
    screen.getAllByRole('alert').forEach((alert) => {
      expect(alert).toHaveTextContent('bridge timeout')
    })
    expect(healthMocks.loadMqttHealth).toHaveBeenCalledTimes(2)

    view.unmount()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000)
    })
    expect(healthMocks.loadMqttHealth).toHaveBeenCalledTimes(2)
  })
})
