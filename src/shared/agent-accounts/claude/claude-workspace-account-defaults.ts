import { getRepoIdFromWorktreeId } from '../../worktree/id'
import {
  removedDefaultAccountNotice,
  type AgentSessionRemovedDefaultAccount
} from '../../agent-session/failures/agent-session-removed-default-account'
import type { AgentAccountChoice } from '../agent-account-choice'
import {
  getManagedAccountDisplayName,
  getManagedAccountInlineLabel,
  type ManagedAccountNameSettings
} from '../managed-account-display-names'
import type { ClaudeManagedAccount } from '../managed-account-types'

export type ClaudeWorkspaceAccountDefaultSettings = {
  /** Project (repo or folder) id → the saved Claude account its new sessions run on when they
   *  name none. Unlisted, sessions follow the selection. */
  claudeAccountDefaultsByRepo?: Record<string, string>
  /** Default account id → its name when chosen, so a notice can still name a removed account. */
  claudeAccountDefaultNames?: Record<string, string>
}

type DefaultReadSettings = ClaudeWorkspaceAccountDefaultSettings &
  ManagedAccountNameSettings & {
    claudeManagedAccounts?: readonly (Pick<ClaudeManagedAccount, 'id' | 'managedAuthRuntime'> & {
      email?: string
    })[]
  }

export type ClaudeWorkspaceDefault = {
  repoId: string
  accountId: string
  accountName: string
  /** The account is no longer saved on this computer, so new sessions in the project refuse. */
  removed: boolean
}

function readDefault(
  settings: DefaultReadSettings,
  repoId: string,
  accountId: string
): ClaudeWorkspaceDefault {
  // A WSL account runs in its lane, never as a host session's account.
  const saved = settings.claudeManagedAccounts?.find(
    (account) => account.id === accountId && account.managedAuthRuntime !== 'wsl'
  )
  const accountName = saved?.email
    ? getManagedAccountInlineLabel({
        email: saved.email,
        displayName: getManagedAccountDisplayName(
          settings.managedAccountDisplayNames,
          'claude',
          accountId
        )
      })
    : (settings.claudeAccountDefaultNames?.[accountId] ?? accountId)
  return { repoId, accountId, accountName, removed: !saved }
}

export function listClaudeWorkspaceDefaults(
  settings: DefaultReadSettings | null | undefined
): ClaudeWorkspaceDefault[] {
  return Object.entries(settings?.claudeAccountDefaultsByRepo ?? {}).map(([repoId, accountId]) =>
    readDefault(settings ?? {}, repoId, accountId)
  )
}

export function claudeWorkspaceDefault(
  settings: DefaultReadSettings | null | undefined,
  workspaceId: string | null | undefined
): ClaudeWorkspaceDefault | undefined {
  const repoId = workspaceId ? getRepoIdFromWorktreeId(workspaceId) : undefined
  const accountId = repoId ? settings?.claudeAccountDefaultsByRepo?.[repoId] : undefined
  return settings && repoId && accountId ? readDefault(settings, repoId, accountId) : undefined
}

/** The project's default, or undefined without one. A removed default throws what `refuse` makes of
 *  the notice: running the selection instead would bill and govern the work as another account. */
export function requireClaudeWorkspaceDefaultChoice(
  settings: DefaultReadSettings | null | undefined,
  workspaceId: string | null | undefined,
  projectName: (repoId: string) => string | undefined,
  refuse: (message: string, removed: AgentSessionRemovedDefaultAccount) => Error
): AgentAccountChoice | undefined {
  const projectDefault = claudeWorkspaceDefault(settings, workspaceId)
  if (projectDefault?.removed) {
    const removed = {
      project: projectName(projectDefault.repoId) ?? projectDefault.repoId,
      account: projectDefault.accountName
    }
    throw refuse(removedDefaultAccountNotice(removed), removed)
  }
  return projectDefault && { accountId: projectDefault.accountId, source: 'workspace' }
}

/** The next defaults; a null account clears the project's, and names no default uses are dropped. */
export function withClaudeWorkspaceAccountDefault(
  settings: DefaultReadSettings,
  repoId: string,
  accountId: string | null
): Required<ClaudeWorkspaceAccountDefaultSettings> {
  const { [repoId]: _previous, ...rest } = settings.claudeAccountDefaultsByRepo ?? {}
  const claudeAccountDefaultsByRepo = accountId ? { ...rest, [repoId]: accountId } : rest
  const next = { ...settings, claudeAccountDefaultsByRepo }
  return {
    claudeAccountDefaultsByRepo,
    claudeAccountDefaultNames: Object.fromEntries(
      listClaudeWorkspaceDefaults(next).map((entry) => [entry.accountId, entry.accountName])
    )
  }
}
