import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import {
  CLAUDE_ACCOUNT_REMOVED_MESSAGE,
  CLAUDE_ACCOUNT_REQUEST_UNREADABLE_MESSAGE
} from '../../../../shared/agent-accounts/claude/claude-profile-routing'
import { ClaudeProfileRouter } from './claude-profile-router'
import { pinClaudeLaunchPointer, pinnedClaudePointerPath } from './claude-profile-account-choice'
import { takeClaudeAccountRequest } from './claude-profile-installed-router'
import type * as AccountFolder from '../../sign-in/claude-account-folder'
import type { ClaudeProfileSetupReport } from '../setup/claude-profile-setup'
import { createClaudeProfileReport } from '../claude-profile-report'

const PREPARED: ClaudeProfileSetupReport = { ...createClaudeProfileReport(), outcome: 'prepared' }

vi.mock('../../../claude/agent-view/agent-view-service', () => ({
  getClaudeAgentViewService: () => ({ prepareProfile: async () => {} })
}))
// Removal deletes Keychain items on macOS; the test never touches the real Keychain.
vi.mock('../../sign-in/claude-account-folder', async (importOriginal) => ({
  ...(await importOriginal<typeof AccountFolder>()),
  removeClaudeAccountFolder: vi.fn(async () => {})
}))

const roots: string[] = []

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true })
  }
})

function account(id: string) {
  return {
    id,
    email: `${id}@example.com`,
    managedAuthPath: `/accounts/${id}`,
    authMethod: 'subscription-oauth' as const,
    createdAt: 1,
    updatedAt: 1,
    lastAuthenticatedAt: 1
  }
}

function routerWith(accountIds: string[], selected: string) {
  const root = mkdtempSync(join(tmpdir(), 'orca-claude-router-'))
  roots.push(root)
  const dataRoot = join(root, 'data')
  const settings = {
    claudeManagedAccounts: accountIds.map(account),
    activeClaudeManagedAccountId: selected,
    activeClaudeManagedAccountIdsByRuntime: undefined,
    agentStatusHooksEnabled: false,
    disabledTuiAgents: []
  }
  const router = new ClaudeProfileRouter({
    getSettings: () => settings,
    dataRoot,
    userHome: join(root, 'user'),
    env: {},
    refreshWaitMs: 0,
    runSetup: async () => PREPARED
  })
  for (const id of accountIds) {
    mkdirSync(router.accountHome(id), { recursive: true })
  }
  return { router, settings }
}

it('launches a session on the account it chose, not the selection', async () => {
  const { router } = routerWith(['personal', 'work'], 'work')
  const choice = { accountId: 'personal', source: 'explicit' } as const
  const preparation = await router.prepareLaunch(choice)
  expect(preparation.provenance).toBe('profile:personal')
  expect(preparation.envPatch.CLAUDE_CONFIG_DIR).toBe(router.accountHome('personal'))
  // A pinned terminal re-reads a pointer that names only its own account.
  const pointer = preparation.envPatch.ORCA_CLAUDE_PROFILE_POINTER
  expect(pointer).toBe(pinnedClaudePointerPath(router.pointerPath, 'personal'))
  expect(readFileSync(pointer!, 'utf8')).toBe(router.accountHome('personal'))
  expect((await router.prepareLaunch()).provenance).toBe('profile:work')
})

it('refuses a chosen account that was removed instead of running the selection', async () => {
  const { router, settings } = routerWith(['personal', 'work'], 'work')
  const choice = { accountId: 'personal', source: 'selection' } as const
  await router.prepareLaunch(choice)
  settings.claudeManagedAccounts = [account('work')]
  await router.removeAccount('personal')
  await expect(router.prepareLaunch(choice)).rejects.toThrow(CLAUDE_ACCOUNT_REMOVED_MESSAGE)
  // The shell function refuses a relative pointer; an empty one would run System default.
  const pointer = router.terminalEnv({ runtime: 'host' }, choice).ORCA_CLAUDE_PROFILE_POINTER
  expect(readFileSync(pointer!, 'utf8')).not.toMatch(/^\/|^$/)
})

it('refuses a spawn whose account request cannot be read instead of running the selection', () => {
  expect(takeClaudeAccountRequest({ PATH: '/bin' })).toEqual({
    env: { PATH: '/bin' },
    accountChoice: undefined
  })
  expect(takeClaudeAccountRequest({ ORCA_CLAUDE_ACCOUNT_ID: 'pin:personal' })).toEqual({
    env: {},
    accountChoice: { accountId: 'personal', source: 'explicit' }
  })
  expect(() => takeClaudeAccountRequest({ ORCA_CLAUDE_ACCOUNT_ID: '../personal' })).toThrow(
    CLAUDE_ACCOUNT_REQUEST_UNREADABLE_MESSAGE
  )
})

it('never leaves a pinned pane pointer empty or missing, which the shell reads as System default', async () => {
  const { router, settings } = routerWith(['personal', 'work'], 'work')
  let routed: () => void = () => {}
  const pinPointer = async (accountId: string) => {
    const choice = { accountId, source: 'explicit' } as const
    await pinClaudeLaunchPointer(router, choice, new Promise<void>((resolve) => (routed = resolve)))
    return pinnedClaudePointerPath(router.pointerPath, accountId)
  }
  const pinned = await pinPointer('personal')
  // Before routing settles, a shell that reads the pin refuses instead of running System default.
  expect(readFileSync(pinned, 'utf8')).toBe('account-pending')
  routed()
  await vi.waitFor(() => expect(readFileSync(pinned, 'utf8')).toBe(router.accountHome('personal')))
  settings.claudeManagedAccounts = [account('work')]
  const removed = await pinPointer('gone')
  routed()
  await vi.waitFor(() => expect(readFileSync(removed, 'utf8')).toBe('account-removed'))
})

it("takes the project's default only for a spawn that names no account", () => {
  const projectDefault = { accountId: 'personal', source: 'workspace' } as const
  expect(takeClaudeAccountRequest({}, projectDefault).accountChoice).toEqual(projectDefault)
  expect(
    takeClaudeAccountRequest({ ORCA_CLAUDE_ACCOUNT_ID: 'explicit:work' }, projectDefault)
      .accountChoice
  ).toEqual({ accountId: 'work', source: 'explicit' })
})
