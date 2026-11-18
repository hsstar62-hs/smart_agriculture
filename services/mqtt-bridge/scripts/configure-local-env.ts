import { chmod, open, unlink } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import { tmpdir } from 'node:os'

export interface LocalSupabaseCredentials {
  url: string
  serviceRoleKey: string
}

function parseAssignment(value: string): string {
  const trimmed = value.trim()
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return trimmed.slice(1, -1).replaceAll('\\"', '"').replaceAll('\\\\', '\\')
  }
  if (trimmed.length >= 2 && trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1)
  }
  return trimmed
}

export function parseLocalSupabaseStatus(output: string): LocalSupabaseCredentials {
  const values = new Map<string, string>()
  for (const line of output.split(/\r?\n/)) {
    const match = /^(?:export\s+)?([A-Z_]+)=(.*)$/.exec(line.trim())
    if (match) values.set(match[1], parseAssignment(match[2]))
  }

  const url = values.get('API_URL') ?? ''
  const serviceRoleKey = values.get('SERVICE_ROLE_KEY') ?? ''
  let parsedUrl: URL
  try {
    parsedUrl = new URL(url)
  } catch {
    throw new Error('local Supabase status did not contain valid credentials')
  }
  if (
    parsedUrl.protocol !== 'http:' ||
    !['localhost', '127.0.0.1', '[::1]'].includes(parsedUrl.hostname) ||
    parsedUrl.username !== '' ||
    parsedUrl.password !== '' ||
    parsedUrl.search !== '' ||
    parsedUrl.hash !== '' ||
    parsedUrl.pathname !== '/' ||
    !serviceRoleKey ||
    /[\r\n]/.test(serviceRoleKey)
  ) {
    throw new Error('local Supabase status did not contain valid credentials')
  }

  return { url, serviceRoleKey }
}

export async function writeLocalBridgeEnvironment(
  statusOutput: string,
  targetPath: string,
): Promise<void> {
  const credentials = parseLocalSupabaseStatus(statusOutput)
  const content = [
    `SUPABASE_URL=${credentials.url}`,
    `SUPABASE_SERVICE_ROLE_KEY=${credentials.serviceRoleKey}`,
    'MQTT_URL=mqtt://127.0.0.1:1883',
    'MQTT_USERNAME=bridge',
    'MQTT_PASSWORD=',
    'MQTT_GATEWAY_USERNAME=gateway',
    'MQTT_GATEWAY_PASSWORD=',
    'MQTT_ALLOW_TEST_WRITE=false',
    '',
  ].join('\n')

  const file = await open(targetPath, 'wx', 0o600)
  try {
    await file.writeFile(content, { encoding: 'utf8' })
    await file.sync()
    await chmod(targetPath, 0o600)
  } catch (error) {
    await file.close()
    await unlink(targetPath).catch(() => {})
    throw error
  }
  await file.close()
}

async function main() {
  const directory = process.cwd()
  const repositoryRoot = resolve(directory, '../..')
  const cliCache = process.env.SUPABASE_CLI_CACHE?.trim()
  const cliEnvironment = { ...process.env }
  for (const name of Object.keys(cliEnvironment)) {
    if (name.toLowerCase().startsWith('npm_')) delete cliEnvironment[name]
  }
  const result = spawnSync(
    'npx',
    [
      '--yes',
      ...(cliCache
        ? ['--cache', resolve(cliCache)]
        : ['--cache', resolve(tmpdir(), 'tomato-mqtt-supabase-cli-cache')]),
      'supabase@latest',
      'status',
      '-o',
      'env',
    ],
    {
      cwd: repositoryRoot,
      encoding: 'utf8',
      env: cliEnvironment,
      timeout: 30_000,
      maxBuffer: 1024 * 1024,
    },
  )

  if (result.error || result.status !== 0) {
    const npmCode = /npm ERR! code ([A-Z]+)/.exec(result.stderr ?? '')?.[1]
    const npmSyscall = /npm ERR! syscall ([^\s]+)/.exec(result.stderr ?? '')?.[1]
    const npmPath = /npm ERR! path ([^\r\n]+)/.exec(result.stderr ?? '')?.[1]
    const detail = result.error
      ? result.error.message
      : [npmCode, npmSyscall, npmPath].filter(Boolean).join(' ') ||
        `exit ${result.status ?? 'unknown'}`
    throw new Error(`local Supabase status command failed (${detail})`)
  }

  const targetPath = resolve(directory, '.env')
  await writeLocalBridgeEnvironment(result.stdout, targetPath)
  console.info('Created services/mqtt-bridge/.env with local Supabase settings (permissions 0600).')
  console.info(
    'Set both MQTT password values in that ignored file to match your local broker credentials.',
  )
}

if (
  process.argv[1]?.endsWith('/configure-local-env.ts') ||
  process.argv[1]?.endsWith('/configure-local-env.js')
) {
  void main().catch((error: unknown) => {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code: unknown }).code)
        : ''
    const reason =
      code === 'EEXIST'
        ? 'services/mqtt-bridge/.env already exists; refusing to overwrite it'
        : code === 'EACCES' || code === 'EPERM'
          ? 'permission denied while creating the ignored environment file'
          : code === 'ENOENT'
            ? 'the target directory does not exist'
            : error instanceof Error &&
                error.message === 'local Supabase status did not contain valid credentials'
              ? 'the local CLI status did not contain loopback credentials'
              : error instanceof Error &&
                  error.message.startsWith('local Supabase status command failed')
                ? error.message
                : 'verify local Supabase is running and the ignored environment file is absent'
    console.error(`Local bridge environment was not created: ${reason}.`)
    process.exitCode = 1
  })
}
