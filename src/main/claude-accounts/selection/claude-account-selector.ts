import {
  CLAUDE_ACCOUNT_REQUEST_ENV,
  encodeAgentAccountRequest,
  matchManagedAccountId,
  type ManagedAccountIdMatch
} from '../../../shared/agent-accounts/agent-account-choice'
import {
  getManagedAccountDisplayName,
  type ManagedAccountNameSettings
} from '../../../shared/agent-accounts/managed-account-display-names'
import type { ClaudeManagedAccount } from '../../../shared/agent-accounts/managed-account-types'

export type ClaudeAccountSelectorSettings = {
  claudeManagedAccounts?: readonly ClaudeManagedAccount[]
} & ManagedAccountNameSettings

/** This computer's saved Claude account named by id, email or label, as `orca account select`
 *  resolves it; WSL accounts run in their lane, never as one session's account here. */
export function matchSavedClaudeAccount(
  settings: ClaudeAccountSelectorSettings,
  query: string
): ManagedAccountIdMatch {
  const accounts = (settings.claudeManagedAccounts ?? [])
    .filter((account) => account.managedAuthRuntime !== 'wsl')
    .map(({ id, email }) => ({
      id,
      names: [
        email,
        getManagedAccountDisplayName(settings.managedAccountDisplayNames, 'claude', id)
      ]
    }))
  return matchManagedAccountId(accounts, query)
}

/** `terminal create --account`: the spawn-env request its host pins the terminal with. */
export function claudeTerminalAccountEnv(
  settings: ClaudeAccountSelectorSettings,
  query: string
): Record<string, string> {
  const match = matchSavedClaudeAccount(settings, query)
  if (match.kind !== 'match') {
    throw new Error(
      match.kind === 'ambiguous'
        ? `Several Claude accounts match "${query}"; pass one of their ids: ${match.ids.join(', ')}.`
        : `No saved Claude account matches "${query}". Run \`orca account list --agent claude\` to see the saved accounts.`
    )
  }
  const request = encodeAgentAccountRequest({ accountId: match.id, source: 'explicit' })
  return { [CLAUDE_ACCOUNT_REQUEST_ENV]: request }
}
