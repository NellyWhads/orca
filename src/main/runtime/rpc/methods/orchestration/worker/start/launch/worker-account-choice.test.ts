import { expect, it } from 'vitest'
import type { OrchestrationDb } from '../../../../../../orchestration/db/orchestration-db'
import { withRetryWorkerLaunchDefaults } from '../worker-retry-launch-defaults'
import { resolveWorkerAccountChoice } from './worker-account-choice'
import { resolveWorkerRepo } from '../placement/folder-worktree-placement'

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

const settings = () => ({
  claudeManagedAccounts: [account('personal'), account('work')],
  activeClaudeManagedAccountId: 'work'
})

it('refuses --account for a worktree on another computer and records no account there', () => {
  const remote = { agent: 'claude' as const, followUp: false, remote: true }
  expect(() => resolveWorkerAccountChoice(settings, { ...remote, account: 'personal' })).toThrow(
    /another computer/
  )
  expect(resolveWorkerAccountChoice(settings, remote)).toBeUndefined()
  expect(resolveWorkerAccountChoice(settings, { ...remote, remote: false })).toEqual({
    accountId: 'work',
    source: 'selection'
  })
})

it('retries a worker on its account as it was chosen, so a WSL selection pin is not refused', () => {
  const startOptions = JSON.stringify({
    agent: 'claude',
    account: { accountId: 'personal', source: 'selection' }
  })
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: a retry reads only these two rows' task_id and start_options.
  const db = {
    getDispatchContextById: () => ({ task_id: 'task' }),
    getWorkerDispatch: () => ({ start_options: startOptions })
  } as unknown as OrchestrationDb
  const retry = withRetryWorkerLaunchDefaults({}, db, 'task', { retryOf: 'ctx', agent: 'claude' })
  expect(retry).toMatchObject({ account: 'personal', inheritedAccountSource: 'selection' })
  // A reused terminal no longer refuses an account the caller never passed.
  expect(
    resolveWorkerAccountChoice(settings, {
      ...retry,
      agent: 'claude',
      terminal: 'term_1',
      followUp: false
    })
  ).toEqual({ accountId: 'personal', source: 'selection' })
})

it('picks a worker account as --account, then the project default, then the selection', () => {
  const settings = {
    claudeManagedAccounts: [account('personal'), account('work'), account('other')],
    activeClaudeManagedAccountId: 'work',
    claudeAccountDefaultsByRepo: { 'public-repo': 'personal' },
    claudeAccountDefaultNames: { personal: 'me@personal.example' }
  }
  const resolve = (overrides: { account?: string; workspaceId?: string; projectName?: string }) =>
    resolveWorkerAccountChoice(() => settings, { agent: 'claude', followUp: false, ...overrides })
  const inPublic = { workspaceId: 'public-repo::/checkouts/public' }
  expect(resolve({ ...inPublic, account: 'other@example.com' })).toEqual({
    accountId: 'other',
    source: 'explicit'
  })
  expect(resolve(inPublic)).toEqual({ accountId: 'personal', source: 'workspace' })
  expect(resolve({ workspaceId: 'private-repo::/checkouts/private' })).toEqual({
    accountId: 'work',
    source: 'selection'
  })
  // A removed project default refuses, naming both; it never falls back to the selection.
  settings.claudeManagedAccounts = [account('work')]
  expect(() => resolve({ ...inPublic, projectName: 'orca' })).toThrow(/orca, me@personal\.example,/)
  expect(resolve({ ...inPublic, account: 'work' })).toEqual({
    accountId: 'work',
    source: 'explicit'
  })
})

it('gives a worker in a new worktree its project default, however the repo was named', async () => {
  const repo = { id: 'public-repo', path: '/checkouts/public', displayName: 'orca' }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the repo lookup reads only showRepo.
  const runtime = {
    showRepo: async (selector: string) =>
      [repo.id, `id:${repo.id}`, 'name:orca'].includes(selector)
        ? repo
        : Promise.reject(new Error('repo_not_found'))
  } as unknown as Parameters<typeof resolveWorkerRepo>[0]
  const defaults = {
    ...settings(),
    claudeAccountDefaultsByRepo: { 'public-repo': 'personal' }
  }
  // new-child with no --repo names the caller's repo by its bare id; --repo name: names it by name.
  for (const repoSelector of ['public-repo', 'name:orca']) {
    const workerRepo = await resolveWorkerRepo(runtime, { repoSelector }, undefined)
    expect(
      resolveWorkerAccountChoice(() => defaults, {
        agent: 'claude',
        followUp: false,
        workspaceId: workerRepo?.id
      })
    ).toEqual({ accountId: 'personal', source: 'workspace' })
  }
})
