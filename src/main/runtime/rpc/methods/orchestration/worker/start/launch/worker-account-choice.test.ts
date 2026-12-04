import { expect, it } from 'vitest'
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
