import { expect, it } from 'vitest'
import { ACCOUNT_WORKSPACE_DEFAULT_METHODS } from './account-workspace-default-methods'

it("sets a project's default by account label and clears only that project", async () => {
  let settings: Record<string, unknown> = {
    claudeManagedAccounts: [{ id: 'personal', email: 'me@example.com' }],
    managedAccountDisplayNames: { claude: { personal: 'Personal' } },
    claudeAccountDefaultsByRepo: { other: 'personal' }
  }
  const runtime = {
    showRepo: async () => ({ id: 'public-repo', displayName: 'orca' }),
    requireStore: () => ({
      getRepo: () => ({ displayName: 'orca' }),
      getSettings: () => settings,
      updateSettings: async (patch: Record<string, unknown>) => {
        settings = { ...settings, ...patch }
      }
    })
  }
  const [list, method] = ACCOUNT_WORKSPACE_DEFAULT_METHODS
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the handler reads only the runtime.
  const ctx = { runtime } as never
  const call = (account: string | null) => method.handler({ repo: 'name:orca', account }, ctx)
  await expect(call('personal')).resolves.toMatchObject({ accountId: 'personal' })
  expect(settings.claudeAccountDefaultsByRepo).toEqual({
    other: 'personal',
    'public-repo': 'personal'
  })
  settings = { ...settings, claudeManagedAccounts: [] }
  await expect(list.handler(undefined, ctx)).resolves.toMatchObject({
    defaults: [
      { repoId: 'other', removed: true },
      { repoId: 'public-repo', repoName: 'orca', accountName: 'Personal (me@example.com)' }
    ]
  })
  await expect(call(null)).resolves.toMatchObject({ accountId: null })
  expect(settings.claudeAccountDefaultsByRepo).toEqual({ other: 'personal' })
  await expect(call('nobody')).rejects.toThrow(/No saved Claude account/)
})
