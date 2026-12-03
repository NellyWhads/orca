// What a `workspace group` command acts on: the host's support, the project group, the context
// folder, and the group (folder workspace) with its current members.
import { isAbsolute, resolve, win32 } from 'node:path'
import type { RuntimeStatus } from '../../shared/remote-runtime/session-graph/runtime-session-contracts'
import type { ProjectGroup } from '../../shared/project/groups/project-group-types'
import type {
  RuntimeWorktreePsResult,
  RuntimeWorktreeRecord
} from '../../shared/worktree/catalog/runtime-worktree-contracts'
import type { RuntimeRpcSuccess } from '../../shared/remote-runtime/rpc/runtime-rpc-envelope'
import {
  FOLDER_WORKSPACE_UNIQUE_ID_MUTATION_RUNTIME_CAPABILITY,
  WORKTREE_SET_FOLDER_PARENT_RUNTIME_CAPABILITY
} from '../../shared/remote-runtime/protocol/worktree-runtime-capabilities'
import {
  folderIdOfSelector,
  folderWorkspaceKey,
  parseWorkspaceKey
} from '../../shared/workspace/identity/workspace-scope'
import type { RuntimeClient } from '../runtime/client'
import { RuntimeClientError } from '../runtime/connection/types'
import { getOptionalStringFlag } from '../arguments/flags'
import { getRequiredWorktreeSelector } from '../workspace-selection/workspace-selector'
import {
  workspaceGroupMembers,
  type WorkspaceGroupFolder,
  type WorkspaceGroupMember
} from './workspace-group-members'

type Flags = Map<string, string | boolean>

/** The manual project group a task lands in when --project-group is omitted. */
export const DEFAULT_TASK_PROJECT_GROUP_NAME = 'Tasks'
// Members are read from the full listing, so the default page size never cuts a group off.
const MEMBER_LISTING_LIMIT = 10_000

export const CREATE_CAPABILITIES = [
  FOLDER_WORKSPACE_UNIQUE_ID_MUTATION_RUNTIME_CAPABILITY,
  WORKTREE_SET_FOLDER_PARENT_RUNTIME_CAPABILITY
] as const
export const MEMBERSHIP_CAPABILITIES = [WORKTREE_SET_FOLDER_PARENT_RUNTIME_CAPABILITY] as const

/** Refuses before any change, so a paired host on an older Orca never half-builds a group. */
export async function assertWorkspaceGroupsSupported(
  client: RuntimeClient,
  needs: readonly string[]
): Promise<void> {
  const status = (await client.call<RuntimeStatus>('status.get')).result
  const missing = needs.filter((capability) => !status.capabilities?.includes(capability))
  if (missing.length > 0) {
    throw new RuntimeClientError(
      'incompatible_runtime',
      `Update Orca on ${client.environmentSelector ?? 'this computer'} to use workspace groups. Nothing was changed.`,
      { requires: missing }
    )
  }
}

export async function resolveProjectGroup(
  client: RuntimeClient,
  selector: string | undefined
): Promise<ProjectGroup> {
  const groups = (await client.call<{ groups: ProjectGroup[] }>('projectGroup.list')).result.groups
  if (selector !== undefined) {
    const byId = groups.find((group) => group.id === selector)
    if (byId) {
      return byId
    }
    const byName = groups.filter((group) => group.name === selector)
    if (byName.length === 1) {
      return byName[0]!
    }
    throw new RuntimeClientError(
      byName.length > 1 ? 'selector_ambiguous' : 'selector_not_found',
      byName.length > 1
        ? `${byName.length} project groups are named "${selector}". Pass one by id.`
        : `No project group is named "${selector}". Nothing was changed.`,
      { projectGroups: (byName.length > 1 ? byName : groups).map(({ id, name }) => ({ id, name })) }
    )
  }
  const tasks = groups.find(
    (group) =>
      group.name === DEFAULT_TASK_PROJECT_GROUP_NAME &&
      group.createdFrom === 'manual' &&
      group.parentPath === null &&
      !group.connectionId
  )
  if (tasks) {
    return tasks
  }
  return (
    await client.call<{ group: ProjectGroup }>('projectGroup.create', {
      name: DEFAULT_TASK_PROJECT_GROUP_NAME,
      createdFrom: 'manual'
    })
  ).result.group
}

/** --context-folder as the host should read it; undefined uses the project group's own folder. */
export function resolveContextFolder(
  flags: Flags,
  cwd: string,
  client: RuntimeClient,
  group: ProjectGroup
): string | undefined {
  const raw = getOptionalStringFlag(flags, 'context-folder')
  if (raw === undefined) {
    if (group.parentPath) {
      return undefined
    }
    throw new RuntimeClientError(
      'invalid_argument',
      `Missing --context-folder: project group "${group.name}" has no folder of its own. Pass the directory that holds the task's notes.`
    )
  }
  if (!client.isRemote) {
    return resolve(cwd, raw)
  }
  if (!isAbsolute(raw) && !win32.isAbsolute(raw)) {
    throw new RuntimeClientError(
      'invalid_argument',
      '--context-folder must be an absolute path on the server.'
    )
  }
  return raw
}

/** `--group`'s folder workspace key; any selector that resolves to a folder workspace works. */
export async function resolveGroupKey(
  flags: Flags,
  cwd: string,
  client: RuntimeClient
): Promise<string> {
  const selector = await getRequiredWorktreeSelector(flags, 'group', cwd, client)
  const folderId = folderIdOfSelector(selector)
  if (folderId !== undefined) {
    return folderWorkspaceKey(folderId)
  }
  const shown = await client.call<{ worktree: RuntimeWorktreeRecord }>('worktree.show', {
    worktree: selector,
    matchFolderWorkspaces: true
  })
  const key = shown.result.worktree.id
  if (parseWorkspaceKey(key)?.type !== 'folder') {
    throw new RuntimeClientError(
      'invalid_argument',
      `${selector} is a worktree, not a workspace group. Pass the group's folder workspace, such as folder:<id> from orca worktree ps.`
    )
  }
  return key
}

export async function readGroup(
  client: RuntimeClient,
  folderKey: string
): Promise<{
  response: RuntimeRpcSuccess<RuntimeWorktreePsResult>
  folder: WorkspaceGroupFolder
  members: WorkspaceGroupMember[]
}> {
  const response = await client.call<RuntimeWorktreePsResult>('worktree.ps', {
    limit: MEMBER_LISTING_LIMIT
  })
  const row = response.result.worktrees.find((entry) => entry.worktreeId === folderKey)
  if (!row) {
    throw new RuntimeClientError(
      'selector_not_found',
      `Workspace group ${folderKey} no longer exists. Run orca worktree ps --json to list workspaces.`
    )
  }
  return {
    response,
    folder: {
      key: folderKey,
      name: row.displayName,
      path: row.path,
      projectGroup: row.repo,
      hostId: row.hostId ?? null
    },
    members: workspaceGroupMembers(response.result.worktrees, folderKey)
  }
}
