import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { parseLocalSupabaseStatus, writeLocalBridgeEnvironment } from './configure-local-env.js'

const statusOutput = [
  'API_URL="http://127.0.0.1:54321"',
  'SERVICE_ROLE_KEY="local-test-key"',
  'ANON_KEY="local-anon-key"',
].join('\n')

test('extracts only loopback API URL and service role key from local CLI output', () => {
  assert.deepEqual(parseLocalSupabaseStatus(statusOutput), {
    url: 'http://127.0.0.1:54321',
    serviceRoleKey: 'local-test-key',
  })
  assert.throws(
    () =>
      parseLocalSupabaseStatus('API_URL="https://example.supabase.co"\nSERVICE_ROLE_KEY="secret"'),
    /valid credentials/,
  )
})

test('writes an ignored-ready environment with restrictive permissions and refuses overwrite', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'tomato-bridge-env-test-'))
  const target = join(directory, '.env')
  try {
    await writeLocalBridgeEnvironment(statusOutput, target)
    const contents = await readFile(target, 'utf8')
    assert.match(contents, /SUPABASE_URL=http:\/\/127\.0\.0\.1:54321/)
    assert.match(contents, /MQTT_USERNAME=bridge/)
    assert.match(contents, /MQTT_GATEWAY_USERNAME=gateway/)
    assert.match(contents, /MQTT_ALLOW_TEST_WRITE=false/)
    assert.equal((await stat(target)).mode & 0o777, 0o600)
    await assert.rejects(writeLocalBridgeEnvironment(statusOutput, target), /EEXIST/)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})
