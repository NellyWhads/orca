import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { getDefaultSettings } from '../../../../shared/orca-profiles/constants'
import { claudeLaunchConfigAccountPin } from '../../../../shared/agent-accounts/claude/claude-launch-config-account'
import type { ClaudeManagedAccount } from '../../../../shared/agent-accounts/managed-account-types'
import type { GlobalSettings } from '../../../../shared/settings/global-settings-types'
import { ClaudeProfileRouter } from '../../../claude-accounts/profiles/routing/claude-profile-router'
import {
  getClaudePaneAccountPins,
  installClaudeProfileRouter
} from '../../../claude-accounts/profiles/routing/claude-profile-installed-router'
import { createClaudeProfileReport } from '../../../claude-accounts/profiles/claude-profile-report'
import { applyClaudeSpawnAccount } from './claude-spawn-account'

vi.mock('../../../claude/agent-view/agent-view-service', () => ({
  getClaudeAgentViewService: () => ({ prepareProfile: async () => {} })
}))

const LEAF = '0b5c3a1e-2f4d-4a6b-8c9d-0e1f2a3b4c5d'
const REMOVED = /orca, me@personal\.example, is a removed account/
let root: string
let settings: GlobalSettings
let router: ClaudeProfileRouter

function account(id: string): ClaudeManagedAccount {
  return {
    id,
    email: `me@${id}.example`,
    managedAuthPath: '',
    authMethod: 'subscription-oauth',
    createdAt: 0,
    updatedAt: 0,
    lastAuthenticatedAt: 0
  }
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'orca-spawn-account-'))
  settings = {
    ...getDefaultSettings(root),
    claudeManagedAccounts: [account('personal'), account('work')],
    activeClaudeManagedAccountId: 'work',
    claudeAccountDefaultsByRepo: { repo: 'personal' },
    claudeAccountDefaultNames: { personal: 'me@personal.example' }
  }
  router = new ClaudeProfileRouter({
    getSettings: () => settings,
    dataRoot: join(root, 'data'),
    userHome: join(root, 'user'),
    env: {},
    refreshWaitMs: 0,
    runSetup: async () => ({ ...createClaudeProfileReport(), outcome: 'prepared' })
  })
  for (const id of ['personal', 'work']) {
    mkdirSync(router.accountHome(id), { recursive: true })
  }
  installClaudeProfileRouter(router)
})

afterEach(() => {
  installClaudeProfileRouter(undefined)
  rmSync(root, { recursive: true, force: true })
})

type State = Parameters<typeof applyClaudeSpawnAccount>[0]

function spawn(args: State['args'], state: Partial<State> = {}): State {
  return {
    args: { worktreeId: 'repo::/checkouts/orca', ...args },
    deps: { getSettings: () => settings, store: { getRepo: () => ({ displayName: 'orca' }) } },
    preAdoptedStablePane: null,
    codexSelectionTarget: { runtime: 'host' },
    isClaudeLaunch: args.command === 'claude',
    ...state
  }
}

it("keeps a terminal on the default it first started on after the project's default changes", async () => {
  const personal = { accountId: 'personal', source: 'workspace' }
  const first = spawn({
    command: 'claude',
    leafId: LEAF,
    launchConfig: { agentArgs: '', agentEnv: {} }
  })
  expect(await applyClaudeSpawnAccount(first)).toEqual(personal)
  expect(claudeLaunchConfigAccountPin(first.args.launchConfig)).toEqual(personal)
  await getClaudePaneAccountPins()?.savePaneAccount(LEAF, first.claudeAccountChoice!)
  settings.claudeAccountDefaultsByRepo = { repo: 'work' }
  // An app restart reads the pane's account back from disk.
  installClaudeProfileRouter(router)
  // A resume elsewhere replays the recipe; a restarted or cold-restored shell has only its pane.
  const resumed = spawn({ command: 'claude', env: first.args.launchConfig?.agentEnv })
  expect(await applyClaudeSpawnAccount(resumed)).toEqual(personal)
  expect(await applyClaudeSpawnAccount(spawn({ leafId: LEAF }))).toEqual(personal)
  expect(await applyClaudeSpawnAccount(spawn({}))).toEqual({
    accountId: 'work',
    source: 'workspace'
  })
})

it('refuses new terminals on a removed default, by name, unless they name an account', async () => {
  settings.claudeManagedAccounts = [account('work')]
  await expect(applyClaudeSpawnAccount(spawn({}))).rejects.toThrow(REMOVED)
  await expect(applyClaudeSpawnAccount(spawn({ command: 'claude' }))).rejects.toThrow(REMOVED)
  const explicit = spawn({ command: 'claude', env: { ORCA_CLAUDE_ACCOUNT_ID: 'explicit:work' } })
  expect(await applyClaudeSpawnAccount(explicit)).toEqual({ accountId: 'work', source: 'explicit' })
})

it('starts setup scripts and restored shells on a removed default with claude refusing inside', async () => {
  settings.claudeManagedAccounts = [account('work')]
  for (const state of [
    spawn({ command: './setup.sh' }),
    spawn({ leafId: LEAF }, { paneSpawnOperation: { mustExist: true } })
  ]) {
    await applyClaudeSpawnAccount(state)
    const pointer = state.args.env?.ORCA_CLAUDE_PROFILE_POINTER
    await vi.waitFor(() => expect(readFileSync(pointer!, 'utf8')).toBe('account-removed'))
    // Not saved, so choosing another default fixes the pane.
    expect(state.claudeAccountChoice).toBeUndefined()
  }
})
