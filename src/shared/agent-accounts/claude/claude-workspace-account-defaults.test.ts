import { expect, it } from 'vitest'
import {
  claudeWorkspaceDefault,
  withClaudeWorkspaceAccountDefault
} from './claude-workspace-account-defaults'

const settings = {
  claudeAccountDefaultsByRepo: { 'git-repo': 'personal', 'folder-repo': 'personal', wsl: 'guest' },
  claudeManagedAccounts: [
    { id: 'personal', email: 'me@example.com' },
    { id: 'guest', managedAuthRuntime: 'wsl' as const }
  ]
}

it("maps a git worktree and a folder project's workspace to their project's default", () => {
  const found = { accountId: 'personal', removed: false }
  expect(claudeWorkspaceDefault(settings, 'git-repo::/checkouts/feature')).toMatchObject(found)
  expect(
    claudeWorkspaceDefault(
      settings,
      'folder-repo::/notes::workspace:0b5c3a1e-2f4d-4a6b-8c9d-0e1f2a3b4c5d'
    )
  ).toMatchObject(found)
  // A WSL account can't run a host session, so it refuses as a removed one does.
  expect(claudeWorkspaceDefault(settings, 'wsl::/home/me/repo')).toMatchObject({ removed: true })
  expect(claudeWorkspaceDefault(settings, 'other::/repo')).toBeUndefined()
})

it('sets and clears one project default, and still names its account once removed', () => {
  const set = { ...settings, ...withClaudeWorkspaceAccountDefault(settings, 'b', 'personal') }
  expect(set.claudeAccountDefaultsByRepo).toEqual({
    ...settings.claudeAccountDefaultsByRepo,
    b: 'personal'
  })
  const removed = { ...set, claudeManagedAccounts: [] }
  expect(claudeWorkspaceDefault(removed, 'b')).toMatchObject({
    accountName: 'me@example.com',
    removed: true
  })
  expect(withClaudeWorkspaceAccountDefault(removed, 'b', null).claudeAccountDefaultsByRepo).toEqual(
    settings.claudeAccountDefaultsByRepo
  )
})
