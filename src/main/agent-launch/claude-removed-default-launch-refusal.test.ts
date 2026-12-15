import { expect, it } from 'vitest'
import type { AgentLaunchIntent } from '../../shared/agent-launch/contracts/agent-launch-intent'
import { admitClaudeDefaultLaunch } from './claude-removed-default-launch-refusal'
import { AgentLaunchSurfaceUnavailableError } from './agent-launch-surface-refusal'

it('refuses a Claude launch on a removed project default before it creates anything', async () => {
  const repo = { id: 'public-repo', path: '/checkouts/public', displayName: 'orca' }
  const settings = {
    claudeAccountDefaultsByRepo: { 'public-repo': 'personal' },
    claudeAccountDefaultNames: { personal: 'me@personal.example' },
    claudeManagedAccounts: [{ id: 'work' }]
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the check reads only these.
  const runtime = {
    requireStore: () => ({ getSettings: () => settings, getRepo: () => repo }),
    showRepo: async () => repo
  } as unknown as Parameters<typeof admitClaudeDefaultLaunch>[0]
  const existing: AgentLaunchIntent = {
    agent: 'claude',
    target: { kind: 'existing', worktree: 'public-repo::/checkouts/public' }
  }
  const created: AgentLaunchIntent = {
    agent: 'claude',
    target: { kind: 'create-worktree', create: { repo: 'name:orca' } }
  }
  if (process.platform !== 'win32') {
    for (const intent of [existing, created]) {
      const refused = admitClaudeDefaultLaunch(runtime, intent)
      await expect(refused).rejects.toBeInstanceOf(AgentLaunchSurfaceUnavailableError)
      await expect(refused).rejects.toThrow(/orca, me@personal\.example, is a removed account/)
    }
  }
  const codex: AgentLaunchIntent = { ...existing, agent: 'codex' }
  await expect(admitClaudeDefaultLaunch(runtime, codex)).resolves.toBe(codex)
})
