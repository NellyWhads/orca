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

/** Undefined only when no account can be read; a source this build doesn't know still pins its
 *  account, as an explicit choice, so a newer request never falls back to the selection. */
export function decodeAgentAccountRequest(
  value: string | undefined
): AgentAccountChoice | undefined {
  const colon = value?.indexOf(':') ?? -1
  return colon < 0
    ? readAgentAccountChoice(value, 'explicit')
    : readAgentAccountChoice(value?.slice(colon + 1), value?.slice(0, colon))
}

/** Never pins an account; a launch that carries it refuses as for a removed account. */
export const UNREADABLE_AGENT_ACCOUNT_ID = 'unreadable-account-choice'

/** A stored choice as this build reads it: absent stays absent, and one it can't read keeps the
 *  session pinned to an account that refuses, never the selection. */
export function readStoredAgentAccountChoice(value: unknown): AgentAccountChoice | undefined {
  if (value === undefined || value === null) {
    return undefined
  }
  const choice =
    typeof value === 'object'
      ? readAgentAccountChoice(
          'accountId' in value ? value.accountId : undefined,
          'source' in value ? value.source : undefined
        )
      : undefined
  return choice ?? { accountId: UNREADABLE_AGENT_ACCOUNT_ID, source: 'explicit' }
}

function readAgentAccountChoice(
  accountId: unknown,
  source: unknown
): AgentAccountChoice | undefined {
  if (!isAgentAccountId(accountId)) {
    return undefined
  }
  return { accountId, source: SOURCES.find((known) => known === source) ?? 'explicit' }
}

export function isAgentAccountId(value: unknown): value is string {
  return typeof value === 'string' && ACCOUNT_ID_PATTERN.test(value)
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
