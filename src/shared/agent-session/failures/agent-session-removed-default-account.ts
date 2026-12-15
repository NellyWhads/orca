/** The project and the removed default Claude account a create was refused for, as names to show. */
export type AgentSessionRemovedDefaultAccount = { project: string; account: string }

export function readAgentSessionRemovedDefaultAccount(
  value: unknown
): AgentSessionRemovedDefaultAccount | undefined {
  return typeof value === 'object' &&
    value !== null &&
    'project' in value &&
    'account' in value &&
    typeof value.project === 'string' &&
    typeof value.account === 'string'
    ? { project: value.project, account: value.account }
    : undefined
}

export function removedDefaultAccountNotice(removed: AgentSessionRemovedDefaultAccount): string {
  return `The project default for ${removed.project}, ${removed.account}, is a removed account, so new Claude sessions there won't start on another account. Choose another saved account or "Selected account" in the project's settings, or with \`orca account default\`.`
}
