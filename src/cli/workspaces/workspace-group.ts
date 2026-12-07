// `orca workspace group`: a task that spans repos. The group is a folder workspace (the context
// folder) and its members are the worktrees nested under it by folder lineage, so the desktop
// sidebar, the phone and `worktree ps` show it with no new stored record.
import type { FolderWorkspaceCreateResult } from '../../shared/folder-workspaces/folder-workspace-create'
import type { RuntimeWorktreeRecord } from '../../shared/worktree/catalog/runtime-worktree-contracts'
import type { RuntimeRpcSuccess } from '../../shared/remote-runtime/rpc/runtime-rpc-envelope'
import { folderWorkspaceKey } from '../../shared/workspace/identity/workspace-scope'
import type { CommandHandler } from '../dispatch/dispatch'
import type { RuntimeClient } from '../runtime/client'
import { RuntimeClientError } from '../runtime/connection/types'
import { printResult } from '../output/command-result-output'
import {
  getOptionalStringFlag,
  getRepeatedStringFlag,
  getRequiredStringFlag
} from '../arguments/flags'
import { getRequiredWorktreeSelector } from '../workspace-selection/workspace-selector'
import {
  formatWorkspaceGroupChange,
  formatWorkspaceGroupMembers,
  type WorkspaceGroupChangeResult,
  type WorkspaceGroupMemberResult
} from './workspace-group-members'
import {
  assertContextFolderExists,
  assertWorkspaceGroupsSupported,
  CREATE_CAPABILITIES,
  createTasksProjectGroup,
  findProjectGroup,
  MEMBERSHIP_CAPABILITIES,
  readGroup,
  resolveContextFolder,
  resolveGroupKey
} from './workspace-group-targets'
import {
  attachMember,
  createMembers,
  detachMember,
  readMemberCreateOptions,
  writeManifest
} from './workspace-group-member-changes'

/** Reads the group back, rewrites its manifest and prints per-member results. Any failed member exits 1. */
async function finishGroupChange(
  client: RuntimeClient,
  folderKey: string,
  results: WorkspaceGroupMemberResult[],
  json: boolean
): Promise<void> {
  const { response, folder, members } = await readGroup(client, folderKey)
  const manifest = await writeManifest(client, folder, members)
  const change: RuntimeRpcSuccess<WorkspaceGroupChangeResult> = {
    ...response,
    result: { group: folder, results, members, manifest }
  }
  printResult(change, json, formatWorkspaceGroupChange)
  if (results.some((result) => !result.ok)) {
    process.exitCode = 1
  }
}

function requireRepos(flags: Map<string, string | boolean>): string[] {
  const repos = getRepeatedStringFlag(flags, 'repo')
  if (repos.length === 0) {
    throw new RuntimeClientError('invalid_argument', 'Missing required --repo')
  }
  return repos
}

export const WORKSPACE_GROUP_HANDLERS: Record<string, CommandHandler> = {
  'workspace group create': async ({ flags, client, cwd, json }) => {
    const name = getRequiredStringFlag(flags, 'name')
    const repos = requireRepos(flags)
    const options = readMemberCreateOptions(flags, name)
    await assertWorkspaceGroupsSupported(client, CREATE_CAPABILITIES)
    const existingGroup = await findProjectGroup(
      client,
      getOptionalStringFlag(flags, 'project-group')
    )
    const folderPath = resolveContextFolder(flags, cwd, client, existingGroup)
    if (folderPath !== undefined) {
      await assertContextFolderExists(client, folderPath, existingGroup)
    }
    const projectGroup = existingGroup ?? (await createTasksProjectGroup(client))
    const created = await client.call<FolderWorkspaceCreateResult>('folderWorkspace.create', {
      projectGroupId: projectGroup.id,
      name,
      ...(folderPath !== undefined ? { folderPath } : {})
    })
    const folderKey = folderWorkspaceKey(created.result.folderWorkspace.id)
    if (created.result.warning && !json) {
      console.error(`warning: ${created.result.warning}`)
    }
    // Members are reported, never rolled back: a failed repo leaves the others and the folder in place.
    const results = await createMembers(client, repos, folderKey, options)
    await finishGroupChange(client, folderKey, results, json)
  },
  'workspace group add': async ({ flags, client, cwd, json }) => {
    if (flags.has('repo') === flags.has('worktree')) {
      throw new RuntimeClientError(
        'invalid_argument',
        'Pass either --repo to create new members or --worktree to attach an existing one.'
      )
    }
    const folderKey = await resolveGroupKey(flags, cwd, client)
    await assertWorkspaceGroupsSupported(client, MEMBERSHIP_CAPABILITIES)
    if (flags.has('worktree')) {
      const worktree = await getRequiredWorktreeSelector(flags, 'worktree', cwd, client)
      const result = await attachMember(client, worktree, folderKey)
      await finishGroupChange(client, folderKey, [result], json)
      return
    }
    const repos = requireRepos(flags)
    const name =
      getOptionalStringFlag(flags, 'name') ?? (await readGroup(client, folderKey)).folder.name
    const results = await createMembers(
      client,
      repos,
      folderKey,
      readMemberCreateOptions(flags, name)
    )
    await finishGroupChange(client, folderKey, results, json)
  },
  'workspace group remove': async ({ flags, client, cwd, json }) => {
    const folderKey = await resolveGroupKey(flags, cwd, client)
    const worktree = await getRequiredWorktreeSelector(flags, 'worktree', cwd, client)
    await assertWorkspaceGroupsSupported(client, MEMBERSHIP_CAPABILITIES)
    const record = (
      await client.call<{ worktree: RuntimeWorktreeRecord }>('worktree.show', { worktree })
    ).result.worktree
    if (record.workspaceLineage?.parentWorkspaceKey !== folderKey) {
      throw new RuntimeClientError(
        'invalid_argument',
        `${worktree} is not a member of ${folderKey}. Nothing was changed. List members with orca workspace group show --group ${folderKey}.`
      )
    }
    await finishGroupChange(client, folderKey, [await detachMember(client, record)], json)
  },
  'workspace group show': async ({ flags, client, cwd, json }) => {
    const folderKey = await resolveGroupKey(flags, cwd, client)
    await assertWorkspaceGroupsSupported(client, MEMBERSHIP_CAPABILITIES)
    const { response, folder, members } = await readGroup(client, folderKey)
    printResult({ ...response, result: { group: folder, members } }, json, (value) =>
      formatWorkspaceGroupMembers(value.group, value.members)
    )
  }
}
