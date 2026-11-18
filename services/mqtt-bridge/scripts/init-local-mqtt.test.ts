import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const scriptPath = fileURLToPath(new URL('./init-local-mqtt.sh', import.meta.url))

async function withTempDir(run: (directory: string) => Promise<void>) {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'tomato-mqtt-init-'))
  try {
    await run(directory)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}

test('rejects command-line arguments', () => {
  const result = spawnSync('bash', [scriptPath, 'password'], { encoding: 'utf8' })
  assert.equal(result.status, 2)
  assert.match(result.stderr, /does not accept arguments/)
})

test('requires an available Docker command', async () => {
  await withTempDir(async (directory) => {
    const result = spawnSync('bash', [scriptPath], {
      encoding: 'utf8',
      env: {
        ...process.env,
        DOCKER_BIN: path.join(directory, 'missing-docker'),
        MQTT_CONFIG_DIR: path.join(directory, 'config'),
      },
    })
    assert.equal(result.status, 1)
    assert.match(result.stderr, /Docker is required/)
  })
})

test('uses hidden interactive password entry and never embeds defaults or password arguments', async () => {
  const script = await readFile(scriptPath, 'utf8')
  assert.doesNotMatch(script, /password\s*=\s*['"]/i)
  assert.doesNotMatch(script, /mosquitto_passwd\s+-b\b/)

  await withTempDir(async (directory) => {
    const configDir = path.join(directory, 'config')
    const dockerLog = path.join(directory, 'docker-args.log')
    const fakeDocker = path.join(directory, 'docker')
    await mkdir(configDir)
    await writeFile(
      fakeDocker,
      `#!/usr/bin/env bash
set -euo pipefail
printf '%s\\n' "$*" >> "$DOCKER_LOG"
mount=''
previous=''
for argument in "$@"; do
  if [[ "$previous" == '-v' ]]; then mount="$argument"; fi
  previous="$argument"
done
host_dir="\${mount%%:/mosquitto/config}"
username="\${@: -1}"
if [[ "$*" == *'--entrypoint chgrp'* ]]; then exit 0; fi
if [[ "$*" == *' -c '* ]]; then printf '%s\\n' "$username" > "$host_dir/password_file"; else printf '%s\\n' "$username" >> "$host_dir/password_file"; fi
`,
      { mode: 0o700 },
    )

    const result = spawnSync('bash', [scriptPath], {
      encoding: 'utf8',
      env: {
        ...process.env,
        DOCKER_BIN: fakeDocker,
        DOCKER_LOG: dockerLog,
        MQTT_CONFIG_DIR: configDir,
      },
    })

    assert.equal(result.status, 0, result.stderr)
    const argumentsLog = await readFile(dockerLog, 'utf8')
    assert.match(argumentsLog, /mosquitto_passwd -c \/mosquitto\/config\/password_file gateway/)
    assert.match(argumentsLog, /mosquitto_passwd \/mosquitto\/config\/password_file bridge/)
    assert.match(
      argumentsLog,
      /--user 0:0 .*--entrypoint chgrp eclipse-mosquitto:2 1883 \/mosquitto\/config\/password_file/,
      'the broker group receives read access to the credentials file',
    )
    const hostUid = spawnSync('id', ['-u'], { encoding: 'utf8' }).stdout.trim()
    const hostGid = spawnSync('id', ['-g'], { encoding: 'utf8' }).stdout.trim()
    const hostIdentity = `${hostUid}:${hostGid}`
    assert.equal(
      argumentsLog
        .split('\n')
        .filter((line) => line.length > 0 && line.includes(`--user ${hostIdentity}`)).length,
      2,
      'both Mosquitto helper runs preserve host ownership for generated credentials',
    )
    assert.doesNotMatch(argumentsLog, / -b(?:\s|$)/)
    assert.doesNotMatch(argumentsLog, /secret|password123/i)
    assert.deepEqual(
      (await readFile(path.join(configDir, 'password_file'), 'utf8')).trim().split('\n'),
      ['gateway', 'bridge'],
    )
    assert.equal((await stat(path.join(configDir, 'password_file'))).mode & 0o777, 0o640)
  })
})

test('refuses to overwrite an existing credential file without invoking Docker', async () => {
  await withTempDir(async (directory) => {
    const configDir = path.join(directory, 'config')
    const dockerLog = path.join(directory, 'docker-args.log')
    const fakeDocker = path.join(directory, 'docker')
    await mkdir(configDir)
    await writeFile(path.join(configDir, 'password_file'), 'existing-hash')
    await writeFile(fakeDocker, '#!/bin/sh\nexit 99\n', { mode: 0o700 })

    const result = spawnSync('bash', [scriptPath], {
      encoding: 'utf8',
      env: {
        ...process.env,
        DOCKER_BIN: fakeDocker,
        DOCKER_LOG: dockerLog,
        MQTT_CONFIG_DIR: configDir,
      },
    })

    assert.equal(result.status, 1)
    assert.match(result.stderr, /Refusing to overwrite/)
    assert.equal(await readFile(path.join(configDir, 'password_file'), 'utf8'), 'existing-hash')
  })
})
