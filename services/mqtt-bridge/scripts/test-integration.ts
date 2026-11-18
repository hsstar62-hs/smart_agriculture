import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { createServer } from 'node:net'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createLocalIntegrationConfig } from '../src/integration/localFlow.js'

const packageDirectory = resolve(dirname(fileURLToPath(import.meta.url)), '..')

function sleep(duration: number) {
  return new Promise((resolveSleep) => setTimeout(resolveSleep, duration))
}

async function assertHealthPortAvailable() {
  const server = createServer()
  await new Promise<void>((resolveListen, reject) => {
    server.once('error', reject)
    server.listen(1880, '127.0.0.1', () => resolveListen())
  }).catch(() => {
    throw new Error(
      '127.0.0.1:1880 is already occupied; stop the existing bridge before integration testing',
    )
  })
  await new Promise<void>((resolveClose, reject) => {
    server.close((error) => (error ? reject(error) : resolveClose()))
  })
}

async function waitForBridge(child: ChildProcess, healthUrl: string) {
  const deadline = Date.now() + 15_000
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error('MQTT bridge exited during local integration startup')
    }
    try {
      const response = await fetch(healthUrl, { signal: AbortSignal.timeout(1_000) })
      if (response.ok) {
        const state = (await response.json()) as {
          brokerConnected?: unknown
          ingestDegraded?: unknown
        }
        if (state.brokerConnected === true && state.ingestDegraded === false) return
      }
    } catch {
      // Wait for the local bridge health endpoint while the child process starts.
    }
    await sleep(150)
  }
  throw new Error('local bridge did not connect to the configured loopback broker in time')
}

function waitForExit(child: ChildProcess) {
  if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve()
  return new Promise<void>((resolveExit) => child.once('exit', () => resolveExit()))
}

async function stopBridge(child: ChildProcess) {
  if (child.exitCode !== null || child.signalCode !== null) return
  const exited = waitForExit(child)
  child.kill('SIGTERM')
  const stoppedInTime = await Promise.race([
    exited.then(() => true),
    sleep(5_000).then(() => false),
  ])
  if (!stoppedInTime) {
    child.kill('SIGKILL')
    await exited
  }
}

async function main() {
  const configuration = createLocalIntegrationConfig(process.env)
  console.info(configuration.diagnostic)
  await assertHealthPortAvailable()

  const build = spawnSync('npm', ['run', 'build'], {
    cwd: packageDirectory,
    stdio: 'inherit',
    env: process.env,
  })
  if (build.error || build.status !== 0) {
    throw new Error('bridge build failed; local integration was not started')
  }

  const bridge = spawn(process.execPath, ['dist/src/main.js'], {
    cwd: packageDirectory,
    env: process.env,
    stdio: 'inherit',
  })
  try {
    await waitForBridge(bridge, configuration.healthUrl)
    const testRun = spawnSync(
      process.execPath,
      ['--import=tsx', '--test', 'src/integration/localFlow.e2e.test.ts'],
      {
        cwd: packageDirectory,
        env: { ...process.env, MQTT_RUN_LOCAL_E2E: 'true' },
        stdio: 'inherit',
      },
    )
    if (testRun.error || testRun.status !== 0) {
      throw new Error('local MQTT-to-Supabase integration assertions failed')
    }
  } finally {
    await stopBridge(bridge)
  }
}

if (
  process.argv[1]?.endsWith('/test-integration.ts') ||
  process.argv[1]?.endsWith('/test-integration.js')
) {
  void main().catch(() => {
    console.error(
      'Local MQTT integration failed; verify the loopback Supabase, broker and ignored credentials.',
    )
    process.exitCode = 1
  })
}
