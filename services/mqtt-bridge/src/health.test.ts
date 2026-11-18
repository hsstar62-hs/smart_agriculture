import assert from 'node:assert/strict'
import test from 'node:test'
import { createHealthState, startHealthServer } from './health.js'

test('starts disconnected with a credential-free health contract', () => {
  const state = createHealthState(() => '2026-11-13T08:00:00.000Z')

  assert.deepEqual(state.snapshot(), {
    status: 'degraded',
    brokerConnected: false,
    ingestDegraded: false,
    startedAt: '2026-11-13T08:00:00.000Z',
    lastMessageAt: null,
    lastMessageDeviceCode: null,
    acceptedCount: 0,
    rejectedCount: 0,
  })
})

test('connection and ingestion state determine healthy status', () => {
  let now = '2026-11-13T08:00:00.000Z'
  const state = createHealthState(() => now)
  state.setBrokerConnected(true)
  assert.equal(state.snapshot().status, 'ok')

  state.setIngestDegraded(true)
  assert.equal(state.snapshot().status, 'degraded')
  state.setIngestDegraded(false)
  assert.equal(state.snapshot().status, 'ok')
  now = '2026-11-13T08:05:00.000Z'
  state.recordAccepted('STM32-T01')
  state.setBrokerConnected(false)

  assert.equal(state.snapshot().status, 'degraded')
  assert.equal(state.snapshot().lastMessageAt, now)
  assert.equal(state.snapshot().lastMessageDeviceCode, 'STM32-T01')
})

test('accepted and rejected counters are separate; only acceptance updates last message', () => {
  let now = '2026-11-13T08:00:00.000Z'
  const state = createHealthState(() => now)
  state.recordRejected()
  assert.equal(state.snapshot().rejectedCount, 1)
  assert.equal(state.snapshot().lastMessageAt, null)

  now = '2026-11-13T08:01:00.000Z'
  state.recordAccepted('GW-01')
  state.recordRejected()
  const snapshot = state.snapshot()
  assert.equal(snapshot.acceptedCount, 1)
  assert.equal(snapshot.rejectedCount, 2)
  assert.equal(snapshot.lastMessageAt, now)
  assert.equal(snapshot.lastMessageDeviceCode, 'GW-01')
})

test('serves only GET /healthz and exactly the public health fields on loopback', async () => {
  const state = createHealthState(() => '2026-11-13T08:00:00.000Z')
  state.setBrokerConnected(true)
  const server = await startHealthServer(state, { host: '127.0.0.1', port: 0 })
  const address = server.address()
  assert.ok(address && typeof address !== 'string')

  try {
    const response = await fetch(`http://127.0.0.1:${address.port}/healthz`)
    assert.equal(response.status, 200)
    const body = (await response.json()) as Record<string, unknown>
    assert.deepEqual(Object.keys(body).sort(), [
      'acceptedCount',
      'brokerConnected',
      'ingestDegraded',
      'lastMessageAt',
      'lastMessageDeviceCode',
      'rejectedCount',
      'startedAt',
      'status',
    ])
    assert.doesNotMatch(JSON.stringify(body), /password|token|secret|key/i)

    const hidden = await fetch(`http://127.0.0.1:${address.port}/other`)
    assert.equal(hidden.status, 404)
    const method = await fetch(`http://127.0.0.1:${address.port}/healthz`, { method: 'POST' })
    assert.equal(method.status, 404)
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()))
    })
  }
})
