import { getRepoIdFromWorktreeId } from '../../worktree/id'
import type { AgentAccountChoice } from '../agent-account-choice'
import type { ClaudeManagedAccount } from '../managed-account-types'

export type ClaudeWorkspaceAccountDefaultSettings = {
  /** Project (repo or folder) id → the saved Claude account its new sessions run on when they
   *  name none. Absent or unlisted, sessions follow the selection. */
  claudeAccountDefaultsByRepo?: Record<string, string>
}

type DefaultReadSettings = ClaudeWorkspaceAccountDefaultSettings & {
  claudeManagedAccounts?: readonly Pick<ClaudeManagedAccount, 'id' | 'managedAuthRuntime'>[]
}

/** The project's default account while it is still a saved account on this computer; a removed
 *  one is ignored, so its sessions follow the selection rather than refuse to start. */
export function claudeWorkspaceDefaultChoice(
  settings: DefaultReadSettings | null | undefined,
  workspaceId: string | null | undefined
): AgentAccountChoice | undefined {
  const repoId = workspaceId ? getRepoIdFromWorktreeId(workspaceId) : undefined
  const accountId = repoId ? settings?.claudeAccountDefaultsByRepo?.[repoId] : undefined
  const saved = settings?.claudeManagedAccounts?.some(
    (account) => account.id === accountId && account.managedAuthRuntime !== 'wsl'
  )
  return accountId && saved ? { accountId, source: 'workspace' } : undefined
}

/** The next defaults map; null clears the project's default. */
export function withClaudeWorkspaceAccountDefault(
  defaults: Record<string, string> | undefined,
  repoId: string,
  accountId: string | null
): Record<string, string> {
  const { [repoId]: _previous, ...rest } = defaults ?? {}
  return accountId ? { ...rest, [repoId]: accountId } : rest
}
