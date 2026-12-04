import { expect, it } from 'vitest'
import {
  claudeWorkspaceDefaultChoice,
  withClaudeWorkspaceAccountDefault
} from './claude-workspace-account-defaults'

const settings = {
  claudeAccountDefaultsByRepo: { 'git-repo': 'personal', 'folder-repo': 'personal', wsl: 'guest' },
  claudeManagedAccounts: [{ id: 'personal' }, { id: 'guest', managedAuthRuntime: 'wsl' as const }]
}

it("maps a git worktree and a folder project's workspace to their project's default", () => {
  const choice = { accountId: 'personal', source: 'workspace' }
  expect(claudeWorkspaceDefaultChoice(settings, 'git-repo::/checkouts/feature')).toEqual(choice)
  expect(
    claudeWorkspaceDefaultChoice(
      settings,
      'folder-repo::/notes::workspace:0b5c3a1e-2f4d-4a6b-8c9d-0e1f2a3b4c5d'
    )
  ).toEqual(choice)
  // A WSL account runs in its lane, never as a host session's account; no default is no choice.
  expect(claudeWorkspaceDefaultChoice(settings, 'wsl::/home/me/repo')).toBeUndefined()
  expect(claudeWorkspaceDefaultChoice(settings, 'other::/repo')).toBeUndefined()
})

it('sets and clears one project default without touching the others', () => {
  const set = withClaudeWorkspaceAccountDefault({ a: 'x' }, 'b', 'y')
  expect(set).toEqual({ a: 'x', b: 'y' })
  expect(withClaudeWorkspaceAccountDefault(set, 'b', null)).toEqual({ a: 'x' })
})
