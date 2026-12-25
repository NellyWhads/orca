import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import type * as Os from 'node:os'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'

// @orca-isolated-worker: names are module constants, so the identity must be on before anything loads.
const home = vi.hoisted(() => {
  process.env.ORCA_FORK_IDENTITY_IN_TESTS = '1'
  return { path: '' }
})
vi.mock('node:os', async (original) => {
  const os = await original<typeof Os>()
  return { ...os, homedir: () => home.path || os.homedir() }
})

import {
  installManagedAgentHooks,
  removeManagedAgentHooks
} from '../agent-hooks/installation/managed-agent-hook-controls'
import { installFakeAppEnvironment } from '../../../config/scripts/test-runtime/environment/vitest-host-ports-setup'
import { profileStateRoot } from '../bots/profile-state-root'
import { reconcileClaudeAgentViewConfig } from '../claude/agent-view/agent-view-config'
import { orcadMachineDataRoot } from '../managed-server/host-state/orcad-machine-home'
import { RELAY_REMOTE_DIR } from '../managed-server/install/remote-install-root'
import { configureOrcadRemoteUpdaterForLaunch } from '../orcad/updates/orcad-remote-updater-eligibility'
import { getRemoteHostPlatform } from '../ssh/remote-host/ssh-remote-platform'
import { listInstalledServeServiceUnits } from '../../shared/remote-runtime/serve-supervisor/serve-service-unit-removal'

beforeAll(() => {
  home.path = mkdtempSync(join(tmpdir(), 'f-orca-separation-'))
  installFakeAppEnvironment({ getPath: () => join(home.path, '.orca-nellywhads') })
})
afterAll(() => {
  rmSync(home.path, { recursive: true, force: true })
  delete process.env.ORCA_FORK_IDENTITY_IN_TESTS
})

it('keeps every host folder apart from the official one', () => {
  const host = getRemoteHostPlatform('linux-x64')
  const machineRoot = orcadMachineDataRoot(host, '/home/me', 'a1b2c3d4e5f60718')
  expect(RELAY_REMOTE_DIR).toBe('.orca-nellywhads-remote')
  expect(machineRoot).toBe('/home/me/.orca-nellywhads-a1b2c3d4')

  const root = (userData: string): string =>
    profileStateRoot({ userData, appData: '/home/me/.config', home: '/home/me' })
  expect(root(machineRoot)).toBe('/home/me/.orca-nellywhads')
  expect(root('/home/me/.orca-nellywhads')).toBe('/home/me/.orca-nellywhads')
  // An official folder handed to F-Orca by mistake never leads it to the official shared state.
  expect(root('/home/me/.orca-a1b2c3d4')).toBe('/home/me/.orca-a1b2c3d4')
})

it('lists only its own systemd services, so an uninstall never stops the official one', async () => {
  const units = join(home.path, '.config', 'systemd', 'user')
  mkdirSync(units, { recursive: true })
  for (const name of [
    'orca-serve.service',
    'orca-serve-0a1b2c3d.service',
    'f-orca-serve.service',
    'f-orca-serve-0a1b2c3d.service'
  ]) {
    writeFileSync(join(units, name), '')
  }
  const listed = await listInstalledServeServiceUnits('linux', home.path, {
    runtimeDir: join(home.path, 'run'),
    run: async () => ({ code: 1, out: '' })
  })
  expect(listed.map((unit) => unit.name).toSorted()).toEqual([
    'f-orca-serve-0a1b2c3d.service',
    'f-orca-serve.service'
  ])
})

const HOOKED = [
  { agent: 'claude', file: '.claude/settings.json', script: 'claude-hook.sh', event: 'Stop' },
  { agent: 'cursor', file: '.cursor/hooks.json', script: 'cursor-hook.sh', event: 'stop' }
] as const

function writeOfficialEntry({ file, script, event }: (typeof HOOKED)[number]): string {
  const command = `/bin/sh ${home.path}/.orca/agent-hooks/${script}`
  const entry = file.startsWith('.claude') ? { hooks: [{ type: 'command', command }] } : { command }
  const text = `${JSON.stringify({ hooks: { [event]: [entry] } })}\n`
  mkdirSync(dirname(join(home.path, file)), { recursive: true })
  writeFileSync(join(home.path, file), text)
  return text
}

it.each(HOOKED)('hooks $agent only where the official Orca does not', async (target) => {
  const path = join(home.path, target.file)
  const read = (): string => readFileSync(path, 'utf8')
  const officialScript = join(home.path, '.orca', 'agent-hooks', target.script)
  const install = () =>
    installManagedAgentHooks(null, { agents: [target.agent], skipCliCheck: true })
  const ownEntries = () => read().split(`/.orca-nellywhads/agent-hooks/${target.script}`).length - 1

  mkdirSync(dirname(officialScript), { recursive: true })
  writeFileSync(officialScript, '')
  const official = writeOfficialEntry(target)
  await install()
  await removeManagedAgentHooks({ agents: [target.agent] })
  expect(read()).toBe(official)

  // Its script is gone, so the entry does nothing: F-Orca adds its own beside it, once.
  rmSync(officialScript)
  await install()
  const installed = ownEntries()
  expect(installed).toBeGreaterThan(0)
  await install()
  expect(ownEntries()).toBe(installed)
  expect(read()).toContain(`${home.path}/.orca/agent-hooks/${target.script}`)

  await removeManagedAgentHooks({ agents: [target.agent] })
  expect(ownEntries()).toBe(0)
  expect(JSON.parse(read()).hooks).toEqual(JSON.parse(official).hooks)

  // The official Orca arrives later: its entry works again, so F-Orca takes its own away.
  await install()
  writeFileSync(officialScript, '')
  await install()
  expect(read()).not.toContain('.orca-nellywhads')
  expect(JSON.parse(read()).hooks).toEqual(JSON.parse(official).hooks)
})

it('adds its Kimi hooks beside a dead official block and takes only its own away', async () => {
  const path = join(home.path, '.kimi-code', 'config.toml')
  const script = join(home.path, '.orca', 'agent-hooks', 'kimi-hook.sh')
  const block = [
    '# >>> orca-managed-kimi-hooks (managed by Orca; do not edit) >>>',
    `[[hooks]]\nevent = "Stop"\ncommand = "/bin/sh '${script}'"\ntimeout = 10`,
    '# <<< orca-managed-kimi-hooks <<<\n'
  ].join('\n')
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, block)
  await installManagedAgentHooks(null, { agents: ['kimi'], skipCliCheck: true })
  expect(readFileSync(path, 'utf8')).toContain('.orca-nellywhads/agent-hooks/kimi-hook.sh')
  expect(readFileSync(path, 'utf8').startsWith(block.trimEnd())).toBe(true)
  await removeManagedAgentHooks({ agents: ['kimi'] })
  expect(readFileSync(path, 'utf8')).toBe(block)
})

it('leaves the official Orca Claude shortcut in place when its own is off', async () => {
  mkdirSync(join(home.path, '.orca', 'agent-hooks'), { recursive: true })
  mkdirSync(join(home.path, '.claude'), { recursive: true })
  const shortcut = join(home.path, '.claude', 'keybindings.json')
  const marker = join(home.path, '.claude', 'orca-agent-view.json')
  const binding = { context: 'Chat', bindings: { 'ctrl+alt+g': 'command:orca-agent-view' } }
  const bindings = `${JSON.stringify({ bindings: [binding] })}\n`
  writeFileSync(shortcut, bindings)
  writeFileSync(
    marker,
    JSON.stringify({
      owner: 'stablyai/orca/claude-agent-view',
      setup: 'attempted',
      binding: { context: 'Chat', chord: 'ctrl+alt+g' }
    })
  )
  await reconcileClaudeAgentViewConfig(join(home.path, '.claude', 'settings.json'), false)
  expect(readFileSync(shortcut, 'utf8')).toBe(bindings)
})

it('never sets up updates for a standalone server, whose only feed is the official Orca', async () => {
  const slot = join(home.path, '.orca-nellywhads', '.orca-nellywhads-remote', 'orcad-1')
  mkdirSync(slot, { recursive: true })
  writeFileSync(join(slot, '..', 'orcad-active.json'), '{}')
  await expect(
    configureOrcadRemoteUpdaterForLaunch(
      { platform: 'linux', arch: 'x64', supervisorOwned: true, managed: false },
      {
        userDataPath: join(home.path, '.orca-nellywhads'),
        installRoot: slot,
        getShutdownTrigger: () => null
      }
    )
  ).resolves.toBe(false)
})
