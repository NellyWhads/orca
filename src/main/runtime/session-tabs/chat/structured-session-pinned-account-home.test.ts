import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { agentSessionRecordFixture } from '../../../../shared/agent-session/lifecycle/records/agent-session-record.test-fixture'
import { createClaudeProfileReport } from '../../../claude-accounts/profiles/claude-profile-report'
import { ClaudeProfileRouter } from '../../../claude-accounts/profiles/routing/claude-profile-router'
import { installClaudeProfileRouter } from '../../../claude-accounts/profiles/routing/claude-profile-installed-router'
import { prepareClaudeLaunchAccount } from '../../../claude/structured/launch/claude-launch-account'
import { pinnedClaudeLaunchAccountHome } from './structured-session-pinned-account-home'

vi.mock('../../../claude/agent-view/agent-view-service', () => ({
  getClaudeAgentViewService: () => ({ prepareProfile: async () => {} })
}))

let root: string | undefined

afterEach(() => {
  installClaudeProfileRouter(undefined)
  if (root) {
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

it('reads a pinned chat on its own account through a switch, and not after a removal', async () => {
  root = mkdtempSync(join(tmpdir(), 'orca-pinned-chat-'))
  const settings = {
    claudeManagedAccounts: [account('personal'), account('work')],
    activeClaudeManagedAccountId: 'work',
    activeClaudeManagedAccountIdsByRuntime: undefined,
    agentStatusHooksEnabled: false,
    disabledTuiAgents: []
  }
  const router = new ClaudeProfileRouter({
    getSettings: () => settings,
    dataRoot: join(root, 'data'),
    userHome: join(root, 'user'),
    env: {},
    refreshWaitMs: 0,
    runSetup: async () => ({ ...createClaudeProfileReport(), outcome: 'prepared' })
  })
  mkdirSync(router.accountHome('personal'), { recursive: true })
  installClaudeProfileRouter(router)
  const record = { ...agentSessionRecordFixture(), provider: 'claude' }
  expect(await pinnedClaudeLaunchAccountHome(record, 'read')).toBeUndefined()
  const pinned = {
    ...record,
    accountChoice: { accountId: 'personal', source: 'explicit' as const }
  }
  // The kept agent compares against this home, so a switch to work must not move it.
  expect(await pinnedClaudeLaunchAccountHome(pinned, 'read')).toMatchObject({
    path: router.accountHome('personal')
  })
  // A launch records this home; if the identity read named another, a switch would replace the agent.
  const launched = await prepareClaudeLaunchAccount(
    router,
    {},
    {
      recordHome: '/home/user/.claude',
      choice: pinned.accountChoice
    }
  )
  expect(await pinnedClaudeLaunchAccountHome(pinned, 'identity')).toMatchObject({
    path: launched.home
  })
  settings.claudeManagedAccounts = [account('work')]
  expect(await pinnedClaudeLaunchAccountHome(pinned, 'read')).toBeNull()
})
