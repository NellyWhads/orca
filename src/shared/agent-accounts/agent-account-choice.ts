/** Where a session's account came from: named for it, its workspace's default, or the selection at its start. */
export type AgentAccountChoiceSource = 'explicit' | 'workspace' | 'selection'

/** The account one session launches on, whatever the global selection says later. */
export type AgentAccountChoice = { accountId: string; source: AgentAccountChoiceSource }

/** Spawn-env request for one Claude account, as ORCA_DATA_ACCOUNT_ID is for OpenCode and Devin;
 *  the host validates it and refuses a removed account rather than run another. */
export const CLAUDE_ACCOUNT_REQUEST_ENV = 'ORCA_CLAUDE_ACCOUNT_ID'

const ACCOUNT_ID_PATTERN = /^[a-zA-Z0-9_-]{1,512}$/
const SOURCES: readonly AgentAccountChoiceSource[] = ['explicit', 'workspace', 'selection']

/** `<source>:<id>`; ids never contain a colon, and a bare id is an explicit choice. */
export function encodeAgentAccountRequest(choice: AgentAccountChoice): string {
  return `${choice.source}:${choice.accountId}`
}

export function decodeAgentAccountRequest(
  value: string | undefined
): AgentAccountChoice | undefined {
  const [source, accountId] = value?.includes(':') ? value.split(':', 2) : ['explicit', value]
  const choice = { accountId, source }
  return isAgentAccountChoice(choice) ? choice : undefined
}

export function isAgentAccountId(value: unknown): value is string {
  return typeof value === 'string' && ACCOUNT_ID_PATTERN.test(value)
}

export function isAgentAccountChoice(value: unknown): value is AgentAccountChoice {
  return (
    typeof value === 'object' &&
    value !== null &&
    'accountId' in value &&
    'source' in value &&
    isAgentAccountId(value.accountId) &&
    SOURCES.some((source) => source === value.source)
  )
}

/** The `source=` a launch logs: a stored choice is a pin unless a workspace default made it. */
export function agentAccountLaunchSource(
  choice: AgentAccountChoice | undefined
): 'pin' | 'workspace' | 'selection' {
  return !choice ? 'selection' : choice.source === 'workspace' ? 'workspace' : 'pin'
}

export type ManagedAccountIdMatch =
  | { kind: 'match'; id: string }
  | { kind: 'ambiguous'; ids: string[] }
  | { kind: 'none' }

/** An id, or a case-insensitive email or label; a name several accounts share is never guessed. */
export function matchManagedAccountId(
  accounts: readonly { id: string; names: readonly (string | null | undefined)[] }[],
  query: string
): ManagedAccountIdMatch {
  const byId = accounts.find((account) => account.id === query)
  if (byId) {
    return { kind: 'match', id: byId.id }
  }
  const needle = query.toLowerCase()
  const byName = accounts.filter((account) =>
    account.names.some((name) => name?.toLowerCase() === needle)
  )
  if (byName.length === 1) {
    return { kind: 'match', id: byName[0].id }
  }
  return byName.length > 1
    ? { kind: 'ambiguous', ids: byName.map((account) => account.id) }
    : { kind: 'none' }
}

/** The spawn-env request a Claude terminal's host honours as that terminal's account. */
export function claudeAccountRequestEnv(choice: AgentAccountChoice): Record<string, string> {
  return { [CLAUDE_ACCOUNT_REQUEST_ENV]: encodeAgentAccountRequest(choice) }
}
