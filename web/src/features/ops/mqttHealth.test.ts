import { describe, expect, it, vi } from 'vitest'
import { loadMqttHealth, parseMqttHealth } from './mqttHealth'

const validHealth = {
  status: 'ok',
  brokerConnected: true,
  ingestDegraded: false,
  startedAt: '2026-11-12T08:00:00Z',
  lastMessageAt: '2026-11-12T09:00:00+00:00',
  lastMessageDeviceCode: 'STM32-T01',
  acceptedCount: 12,
  rejectedCount: 2,
}

function makeResponse(body: unknown, options: { ok?: boolean; status?: number } = {}) {
  return {
    ok: options.ok ?? true,
    status: options.status ?? 200,
    json: async () => body,
  } as Response
}

describe('MQTT health contract', () => {
  it('parses a valid bridge health response', () => {
    expect(parseMqttHealth(validHealth)).toEqual(validHealth)
  })

  it('preserves disconnected and ingestion-degraded states without calling them healthy', () => {
    expect(
      parseMqttHealth({ ...validHealth, status: 'degraded', brokerConnected: false })
        .brokerConnected,
    ).toBe(false)
    expect(
      parseMqttHealth({ ...validHealth, status: 'degraded', ingestDegraded: true }).ingestDegraded,
    ).toBe(true)
  })

  it('rejects missing fields, invalid timestamps and invalid counts', () => {
    expect(() => parseMqttHealth({ ...validHealth, rejectedCount: undefined })).toThrow()
    expect(() => parseMqttHealth({ ...validHealth, startedAt: 'not-a-date' })).toThrow()
    expect(() => parseMqttHealth({ ...validHealth, lastMessageAt: '2026-11-12 09:00' })).toThrow()
    expect(() => parseMqttHealth({ ...validHealth, acceptedCount: -1 })).toThrow()
    expect(() => parseMqttHealth({ ...validHealth, acceptedCount: 1.2 })).toThrow()
  })

  it('returns only documented fields and discards credential-like extras', () => {
    const parsed = parseMqttHealth({
      ...validHealth,
      password: 'must-not-escape',
      service_role_key: 'must-not-escape',
      token: 'must-not-escape',
    })

    expect(parsed).not.toHaveProperty('password')
    expect(JSON.stringify(parsed)).not.toMatch(/must-not-escape|service_role_key|token/)
  })

  it('fetches same-origin health with a timeout signal', async () => {
    const fetcher = vi.fn().mockResolvedValue(makeResponse(validHealth))

    await expect(loadMqttHealth(fetcher)).resolves.toEqual(validHealth)

    expect(fetcher).toHaveBeenCalledWith('/api/mqtt/healthz', {
      signal: expect.any(AbortSignal),
    })
  })

  it('rejects HTTP errors and network failures', async () => {
    await expect(
      loadMqttHealth(vi.fn().mockResolvedValue(makeResponse({}, { ok: false, status: 503 }))),
    ).rejects.toThrow('MQTT 健康接口返回 HTTP 503')
    await expect(loadMqttHealth(vi.fn().mockRejectedValue(new Error('network')))).rejects.toThrow(
      'MQTT 健康接口不可用',
    )
  })
})
