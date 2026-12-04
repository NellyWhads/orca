import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { CLAUDE_ACCOUNT_REMOVED_MESSAGE } from '../../../shared/agent-accounts/claude/claude-profile-routing'
import type { AgentAccountChoice } from '../../../shared/agent-accounts/agent-account-choice'
import { agentSessionRecordFixture } from '../../../shared/agent-session/lifecycle/records/agent-session-record.test-fixture'
import { ClaudeProfileRouter } from '../../claude-accounts/profiles/routing/claude-profile-router'
import { createClaudeProfileReport } from '../../claude-accounts/profiles/claude-profile-report'
import { CLAUDE_FAMILY_PROFILE } from '../structured/claude-family-profile'
import { claudeNamingInvocation } from './claude-naming-invocation'

vi.mock('../../claude/agent-view/agent-view-service', () => ({
  getClaudeAgentViewService: () => ({ prepareProfile: async () => {} })
}))

const roots: string[] = []

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true })
  }
})

function routerSelecting(selected: string, accountIds: string[]) {
  const root = mkdtempSync(join(tmpdir(), 'orca-claude-naming-'))
  roots.push(root)
  const router = new ClaudeProfileRouter({
    getSettings: () => ({
      claudeManagedAccounts: accountIds.map((id) => ({
        id,
        email: `${id}@example.com`,
        managedAuthPath: `/accounts/${id}`,
        authMethod: 'subscription-oauth' as const,
        createdAt: 1,
        updatedAt: 1,
        lastAuthenticatedAt: 1
      })),
      activeClaudeManagedAccountId: selected,
      activeClaudeManagedAccountIdsByRuntime: undefined,
      agentStatusHooksEnabled: false,
      disabledTuiAgents: []
    }),
    dataRoot: join(root, 'data'),
    userHome: join(root, 'user'),
    env: {},
    refreshWaitMs: 0,
    runSetup: async () => ({ ...createClaudeProfileReport(), outcome: 'prepared' })
  })
  for (const id of ['personal', 'work']) {
    mkdirSync(router.accountHome(id), { recursive: true })
  }
  return { router, root }
}

function namingInputs(router: ClaudeProfileRouter, root: string, choice?: AgentAccountChoice) {
  const invoke = claudeNamingInvocation(
    { resolveWorkspacePath: async () => root, resolveBaseEnvironment: async () => ({}) },
    () => [],
    () => ({ command: 'claude', prefixArgs: [] }),
    { ...CLAUDE_FAMILY_PROFILE, launchRouter: () => router }
  )
  return invoke({
    ...agentSessionRecordFixture(),
    accountHome: { variable: 'CLAUDE_CONFIG_DIR', path: join(root, 'record-home') },
    ...(choice ? { accountChoice: choice } : {})
  })
}

it('names a pinned chat on its own account, not the selection', async () => {
  const { router, root } = routerSelecting('work', ['personal', 'work'])
  const pinned = await namingInputs(router, root, { accountId: 'personal', source: 'explicit' })
  expect(pinned.env.CLAUDE_CONFIG_DIR).toBe(router.accountHome('personal'))
  const unpinned = await namingInputs(router, root)
  expect(unpinned.env.CLAUDE_CONFIG_DIR).toBe(router.accountHome('work'))
})

it('refuses to name a chat pinned to a removed account', async () => {
  const { router, root } = routerSelecting('work', ['work'])
  await expect(
    namingInputs(router, root, { accountId: 'personal', source: 'explicit' })
  ).rejects.toThrow(CLAUDE_ACCOUNT_REMOVED_MESSAGE)
})
