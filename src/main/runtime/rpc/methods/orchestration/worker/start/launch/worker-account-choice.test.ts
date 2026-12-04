import { expect, it } from 'vitest'
import type { OrchestrationDb } from '../../../../../../orchestration/db/orchestration-db'
import { withRetryWorkerLaunchDefaults } from '../worker-retry-launch-defaults'
import { resolveWorkerAccountChoice } from './worker-account-choice'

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
