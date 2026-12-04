import { expect, it } from 'vitest'
import { claudeTerminalAccountEnv } from './claude-account-selector'

const settings = {
  claudeManagedAccounts: [
    {
      id: 'personal',
      email: 'me@example.com',
      managedAuthPath: '/accounts/personal',
      authMethod: 'subscription-oauth' as const,
      createdAt: 1,
      updatedAt: 1,
      lastAuthenticatedAt: 1
    }
  ],
  managedAccountDisplayNames: { claude: { personal: 'Personal' } }
}

it('pins a local terminal to the named account and refuses one on another machine', () => {
  const local = { connectionId: null, path: '/repo' }
  expect(claudeTerminalAccountEnv(settings, 'me@example.com', local)).toEqual({
    ORCA_CLAUDE_ACCOUNT_ID: 'explicit:personal'
  })
  expect(claudeTerminalAccountEnv(settings, 'personal', local)).toEqual(
    claudeTerminalAccountEnv(settings, 'PERSONAL', local)
  )
  expect(() =>
    claudeTerminalAccountEnv(settings, 'personal', { connectionId: 'ssh-box', path: '/repo' })
  ).toThrow(/WSL or remote/)
})
