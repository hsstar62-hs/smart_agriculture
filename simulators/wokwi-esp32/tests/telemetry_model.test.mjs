import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { after, before, test } from 'node:test'

const testsDirectory = dirname(fileURLToPath(import.meta.url))
const projectDirectory = dirname(testsDirectory)
const repositoryRoot = dirname(dirname(testsDirectory))
const fixturePath = join(testsDirectory, 'telemetry_model_fixture.cpp')
let buildDirectory
let fixtureBinary

before(() => {
  buildDirectory = mkdtempSync(join(tmpdir(), 'tomato-esp32-model-'))
  fixtureBinary = join(buildDirectory, 'telemetry-model-fixture')
  const compile = spawnSync(
    'g++',
    ['-std=c++17', '-Wall', '-Wextra', '-Werror', fixturePath, '-o', fixtureBinary],
    { cwd: repositoryRoot, encoding: 'utf8' },
  )

  if (compile.status !== 0) {
    throw new Error(`C++ telemetry fixture did not compile:\n${compile.stderr || compile.stdout}`)
  }
})

after(() => {
  if (buildDirectory) rmSync(buildDirectory, { recursive: true, force: true })
})

test('serializes the four project telemetry metrics with exact units and UTC time', () => {
  const payload = JSON.parse(execFileSync(fixtureBinary, ['valid'], { encoding: 'utf8' }))

  assert.equal(payload.schema_version, 1)
  assert.equal(payload.message_id, 'SIM-ESP32-01-0042')
  assert.equal(payload.recorded_at, '2026-11-27T08:30:00Z')
  assert.deepEqual(
    payload.measurements.map(({ metric }) => metric),
    ['air_temperature', 'air_humidity', 'soil_moisture', 'light_intensity'],
  )
  assert.deepEqual(
    payload.measurements.map(({ unit }) => unit),
    ['°C', '%', '%', 'lx'],
  )
  assert.ok(payload.measurements.every(({ quality, value }) => quality === 'good' && Number.isFinite(value)))
})

test('MQTT buffer fits the serialized telemetry payload and publish topic', () => {
  const sketch = readFileSync(join(projectDirectory, 'wokwi-esp32.ino'), 'utf8')
  const payload = execFileSync(fixtureBinary, ['valid'], { encoding: 'utf8' })
  const bufferSizeMatch = sketch.match(/constexpr\s+uint16_t\s+kMqttBufferSize\s*=\s*(\d+)/)
  const topicMatch = sketch.match(/kTelemetryTopic\[\]\s*=\s*"([^"]+)"/)

  assert.ok(bufferSizeMatch, 'firmware must declare its MQTT packet buffer size')
  assert.ok(topicMatch, 'firmware must declare the telemetry topic used for publishing')
  assert.match(sketch, /mqttClient\.setBufferSize\(kMqttBufferSize\)/)
  assert.match(sketch, /mqttBufferReady\s*=\s*mqttClient\.setBufferSize\(kMqttBufferSize\)/)
  assert.match(sketch, /if \(!mqttBufferReady\) return/)

  // Five bytes conservatively cover MQTT's fixed header and topic-length field.
  const packetUpperBound = 5 + Buffer.byteLength(topicMatch[1]) + Buffer.byteLength(payload)
  assert.ok(
    packetUpperBound <= Number(bufferSizeMatch[1]),
    `MQTT packet needs at least ${packetUpperBound} bytes, configured buffer is ${bufferSizeMatch[1]}`,
  )
})

test('clamps analog inputs and rejects invalid DHT values and unsafe serialization', () => {
  const result = JSON.parse(execFileSync(fixtureBinary, ['edges'], { encoding: 'utf8' }))

  assert.equal(result.soilMin, 0)
  assert.equal(result.soilMax, 100)
  assert.equal(result.lightMin, 0)
  assert.equal(result.lightMax, 50000)
  assert.equal(result.invalidDhtRejected, true)
  assert.equal(result.invalidHumidityRejected, true)
  assert.equal(result.invalidCalendarDateRejected, true)
  assert.equal(result.shortBufferRejected, true)
  assert.equal(result.unsafeIdRejected, true)
})
