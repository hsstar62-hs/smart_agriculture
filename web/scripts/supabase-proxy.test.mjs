import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { onRequest } from '../functions/api/supabase/[[path]].js'

test('forwards only to configured Supabase and retains auth/RLS headers and body', async () => {
  let forwarded
  const fetchMock = mock.method(globalThis, 'fetch', async request => {
    forwarded = request
    return new Response('{"code":"invalid_credentials"}', { status: 400, headers: { 'set-cookie': 'unwanted=1' } })
  })
  try {
    const request = new Request('https://site.example/api/supabase/auth/v1/token?grant_type=password', {
      method: 'POST', headers: { apikey: 'public-key', Authorization: 'Bearer user-token', cookie: 'private=1', 'x-forwarded-for': 'spoofed', 'cf-connecting-ip': '203.0.113.1' }, body: '{"captcha":"fresh"}',
    })
    const result = await onRequest({ request, env: { VITE_SUPABASE_URL: 'https://project.supabase.co' } })
    assert.equal(forwarded.url, 'https://project.supabase.co/auth/v1/token?grant_type=password')
    assert.equal(forwarded.headers.get('apikey'), 'public-key')
    assert.equal(forwarded.headers.get('authorization'), 'Bearer user-token')
    assert.equal(forwarded.headers.get('cookie'), null)
    assert.equal(forwarded.headers.get('x-forwarded-for'), '203.0.113.1')
    assert.equal(await forwarded.text(), '{"captcha":"fresh"}')
    assert.equal(result.status, 400)
    assert.equal(result.headers.get('set-cookie'), null)
    assert.match(result.headers.get('cache-control'), /no-store/)
    assert.equal(fetchMock.mock.callCount(), 1)
  } finally { fetchMock.mock.restore() }
})

test('rejects arbitrary destinations and unsupported services without fetching', async () => {
  const fetchMock = mock.method(globalThis, 'fetch', async () => { throw new Error('must not fetch') })
  try {
    const invalid = await onRequest({ request: new Request('https://site.example/api/supabase/rest/v1/devices'), env: { VITE_SUPABASE_URL: 'https://other.example' } })
    const service = await onRequest({ request: new Request('https://site.example/api/supabase/storage/v1/objects'), env: {} })
    assert.equal(invalid.status, 503)
    assert.equal(service.status, 404)
    assert.equal(fetchMock.mock.callCount(), 0)
  } finally { fetchMock.mock.restore() }
})

test('returns a retryable noncached error on upstream network failure', async () => {
  const fetchMock = mock.method(globalThis, 'fetch', async () => { throw new Error('private network details') })
  try {
    const response = await onRequest({ request: new Request('https://site.example/api/supabase/rest/v1/devices'), env: {} })
    assert.equal(response.status, 502)
    assert.doesNotMatch(await response.text(), /private network details/)
  } finally { fetchMock.mock.restore() }
})
