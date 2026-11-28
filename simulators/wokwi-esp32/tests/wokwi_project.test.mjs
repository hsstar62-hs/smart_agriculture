import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

const projectDirectory = dirname(dirname(fileURLToPath(import.meta.url)))
const readProjectFile = (name) => readFileSync(join(projectDirectory, name), 'utf8')

test('Wokwi diagram has the required ESP32 and tomato greenhouse sensors wired to firmware pins', () => {
  const diagram = JSON.parse(readProjectFile('diagram.json'))
  const parts = new Map(diagram.parts.map((part) => [part.id, part.type]))
  const connections = diagram.connections.map(([from, to]) => [from, to].sort().join('|'))
  const expectedConnections = [
    ['esp:17', 'dht:SDA'],
    ['esp:33', 'soil:SIG'],
    ['esp:32', 'ldr:AO'],
    ['esp:3V3', 'dht:VCC'],
    ['esp:GND.1', 'dht:GND'],
    ['esp:3V3', 'soil:VCC'],
    ['esp:GND.1', 'soil:GND'],
    ['esp:3V3', 'ldr:VCC'],
    ['esp:GND.1', 'ldr:GND'],
  ].map((connection) => connection.sort().join('|'))

  assert.equal(parts.get('esp'), 'board-esp32-devkit-c-v4')
  assert.equal(parts.get('dht'), 'wokwi-dht22')
  assert.equal(parts.get('soil'), 'wokwi-potentiometer')
  assert.equal(parts.get('ldr'), 'wokwi-photoresistor-sensor')
  for (const connection of expectedConnections) assert.ok(connections.includes(connection), connection)
})

test('firmware uses Wokwi guest Wi-Fi, public test MQTT, safe topic identity and declared libraries', () => {
  const sketch = readProjectFile('wokwi-esp32.ino')
  const libraries = readProjectFile('libraries.txt')

  assert.match(sketch, /Wokwi-GUEST/)
  assert.match(sketch, /broker\.hivemq\.com/)
  assert.match(sketch, /SIM-TOMATO-01/)
  assert.match(sketch, /SIM-ESP32-01/)
  assert.match(sketch, /wokwi-demo/)
  assert.match(sketch, /kDhtPin\s*=\s*17/)
  assert.match(sketch, /kSoilAdcPin\s*=\s*33/)
  assert.match(sketch, /kLightAdcPin\s*=\s*32/)
  assert.match(sketch, /publish\([^;]+,\s*false\)/s)
  assert.match(libraries, /^DHTesp(?:@[^\n]+)?$/m)
  assert.match(libraries, /^PubSubClient(?:@[^\n]+)?$/m)
  assert.doesNotMatch(sketch, /STM32-T01|YC-TOMATO-01|127\.0\.0\.1|localhost|password\s*=/i)
})

test('configures time synchronization whenever Wi-Fi reconnects', () => {
  const sketch = readProjectFile('wokwi-esp32.ino')
  const loop = sketch.slice(sketch.indexOf('void loop()'))

  assert.match(sketch, /bool wifiSessionInitialized\s*=\s*false/)
  assert.match(sketch, /void initializeWifiSession\(\)[\s\S]*?configTime\(/)
  assert.match(loop, /if \(WiFi\.status\(\) != WL_CONNECTED\)[\s\S]*?wifiSessionInitialized\s*=\s*false/)
  assert.match(loop, /initializeWifiSession\(\)/)
})

test('Wokwi project config points to the local Arduino CLI firmware and ELF output', () => {
  const config = readProjectFile('wokwi.toml')

  assert.match(config, /^\[wokwi\]$/m)
  assert.match(config, /^version\s*=\s*1$/m)
  assert.match(config, /^firmware\s*=\s*"build\/wokwi-esp32\.ino\.bin"$/m)
  assert.match(config, /^elf\s*=\s*"build\/wokwi-esp32\.ino\.elf"$/m)
  assert.doesNotMatch(config, /token|password|secret/i)
})

test('local build entry compiles this sketch for the ESP32 DevKit and ignores only its build output', () => {
  const buildScript = readProjectFile('build.sh')
  const ignoreRules = readProjectFile('.gitignore')

  assert.match(buildScript, /--fqbn\s+esp32:esp32:esp32/)
  assert.match(buildScript, /--output-dir[^\n]*build/)
  assert.match(buildScript, /arduino-cli\s+compile/)
  assert.match(ignoreRules, /^\/build\/$/m)
})
