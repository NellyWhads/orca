import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import type * as Os from 'node:os'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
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

it('leaves the official Orca hook entries in user-wide agent files alone', async () => {
  const settings = join(home.path, '.claude', 'settings.json')
  const official = `${JSON.stringify({
    hooks: {
      Stop: [
        {
          hooks: [
            { type: 'command', command: `/bin/sh ${home.path}/.orca/agent-hooks/claude-hook.sh` }
          ]
        }
      ]
    }
  })}\n`
  mkdirSync(join(home.path, '.claude'))
  writeFileSync(settings, official)
  await installManagedAgentHooks(null, { agents: ['claude'], skipCliCheck: true })
  await removeManagedAgentHooks({ agents: ['claude'] })
  expect(readFileSync(settings, 'utf8')).toBe(official)
  expect(readdirSync(join(home.path, '.claude'))).toEqual(['settings.json'])
})

it('leaves the official Orca Claude shortcut in place when its own is off', async () => {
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
