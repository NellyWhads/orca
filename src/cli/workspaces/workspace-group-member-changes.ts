// Changes to a workspace group's members. Each returns a per-member result instead of throwing, so
// one failed repo never stops or rolls back the others.
import type {
  RuntimeWorktreeCreateResult,
  RuntimeWorktreeRecord,
  RuntimeWorktreeSetResult
} from '../../shared/worktree/catalog/runtime-worktree-contracts'
import type { RuntimeClient } from '../runtime/client'
import { RuntimeClientError } from '../runtime/connection/types'
import { getOptionalStringFlag, getPresentStringFlag } from '../arguments/flags'
import { cliCaller } from '../automations/automation-caller-chat'
import {
  getOptionalSetupDecision,
  withSetupDecisionRecovery
} from './worktree-setup-decision-recovery'
import {
  buildWorkspaceGroupManifest,
  WORKSPACE_GROUP_MANIFEST_PATH,
  type WorkspaceGroupFolder,
  type WorkspaceGroupManifestReceipt,
  type WorkspaceGroupMember,
  type WorkspaceGroupMemberResult
} from './workspace-group-members'

type MemberError = { code: string; message: string; nextSteps?: string[] }

export type MemberCreateOptions = {
  name: string
  branch?: string
  baseBranch?: string
  setupDecision?: 'run' | 'skip' | 'inherit'
}

export function readMemberCreateOptions(
  flags: Map<string, string | boolean>,
  name: string
): MemberCreateOptions {
  return {
    name,
    branch: getPresentStringFlag(flags, 'branch'),
    baseBranch: getOptionalStringFlag(flags, 'base-branch'),
    setupDecision: getOptionalSetupDecision(flags)
  }
}

function errorOf(error: unknown): MemberError {
  if (!(error instanceof RuntimeClientError)) {
    return {
      code: 'runtime_error',
      message: error instanceof Error ? error.message : String(error)
    }
  }
  const data = error.data
  const nextSteps =
    data && typeof data === 'object' && 'nextSteps' in data && Array.isArray(data.nextSteps)
      ? data.nextSteps.map(String)
      : undefined
  return { code: error.code, message: error.message, ...(nextSteps ? { nextSteps } : {}) }
}

function okResult(repo: string, worktree: RuntimeWorktreeRecord): WorkspaceGroupMemberResult {
  return { repo, ok: true, worktreeId: worktree.id, path: worktree.path, branch: worktree.branch }
}

async function createMember(
  client: RuntimeClient,
  repo: string,
  folderKey: string,
  options: MemberCreateOptions
): Promise<WorkspaceGroupMemberResult> {
  const callerTerminalHandle = process.env.ORCA_TERMINAL_HANDLE || undefined
  try {
    const created = (
      await withSetupDecisionRecovery(
        client.call<RuntimeWorktreeCreateResult>('worktree.create', {
          repo,
          name: options.name,
          displayName: options.name,
          displayNameKind: 'user',
          baseBranch: options.baseBranch,
          branchNameOverride: options.branch,
          ...(options.setupDecision ? { setupDecision: options.setupDecision } : {}),
          parentWorkspace: folderKey,
          noParent: false,
          ...cliCaller(callerTerminalHandle, client.isRemote),
          cliProvenanceRequest: callerTerminalHandle ? { callerTerminalHandle } : {}
        })
      )
    ).result
    const nestedUnder = (created.workspaceLineage ?? created.worktree.workspaceLineage)
      ?.parentWorkspaceKey
    if (nestedUnder === folderKey) {
      return okResult(repo, created.worktree)
    }
    const warnings = created.warnings.map((warning) => ` ${warning.message}`).join('')
    return {
      repo,
      ok: false,
      worktreeId: created.worktree.id,
      error: {
        code: 'not_nested',
        message: `Created ${created.worktree.path}, but Orca did not nest it under ${folderKey}.${warnings}`,
        nextSteps: [
          `orca workspace group add --group ${folderKey} --worktree id:${created.worktree.id}`
        ]
      }
    }
  } catch (error) {
    return { repo, ok: false, error: errorOf(error) }
  }
}

export async function createMembers(
  client: RuntimeClient,
  repos: readonly string[],
  folderKey: string,
  options: MemberCreateOptions
): Promise<WorkspaceGroupMemberResult[]> {
  // One at a time: the same repo twice would race on git's worktree lock.
  const results: WorkspaceGroupMemberResult[] = []
  for (const repo of repos) {
    results.push(await createMember(client, repo, folderKey, options))
  }
  return results
}

export async function attachMember(
  client: RuntimeClient,
  worktree: string,
  folderKey: string
): Promise<WorkspaceGroupMemberResult> {
  try {
    const set = await client.call<RuntimeWorktreeSetResult>('worktree.set', {
      worktree,
      parentWorktree: folderKey
    })
    return okResult(set.result.worktree.repoId, set.result.worktree)
  } catch (error) {
    return { repo: worktree, ok: false, error: errorOf(error) }
  }
}

export async function detachMember(
  client: RuntimeClient,
  worktree: RuntimeWorktreeRecord
): Promise<WorkspaceGroupMemberResult> {
  try {
    await client.call<RuntimeWorktreeSetResult>('worktree.set', {
      worktree: `id:${worktree.id}`,
      noParent: true
    })
    return okResult(worktree.repoId, worktree)
  } catch (error) {
    return { repo: worktree.repoId, ok: false, worktreeId: worktree.id, error: errorOf(error) }
  }
}

/** Written through the host, so a group on a paired server gets its manifest there. */
export async function writeManifest(
  client: RuntimeClient,
  folder: WorkspaceGroupFolder,
  members: readonly WorkspaceGroupMember[]
): Promise<WorkspaceGroupManifestReceipt> {
  const path = `${folder.path.replace(/[\\/]+$/, '')}/${WORKSPACE_GROUP_MANIFEST_PATH}`
  const content = `${JSON.stringify(buildWorkspaceGroupManifest(folder, members), null, 2)}\n`
  if (!folder.hostId) {
    return { path, written: false, error: 'Orca did not report which host owns the folder.' }
  }
  // The host refuses a file write that does not name the host it expects to write on.
  const target = {
    worktree: folder.key,
    expectedExecutionHostId: folder.hostId,
    relativePath: WORKSPACE_GROUP_MANIFEST_PATH
  }
  try {
    // Replaces an earlier manifest; it can't create the .orca folder, so the first write falls back.
    await client.call('files.write', { ...target, content })
    return { path, written: true }
  } catch (overwriteError) {
    try {
      // Creates missing folders but refuses an existing file.
      await client.call('files.writeBase64', {
        ...target,
        contentBase64: Buffer.from(content, 'utf8').toString('base64')
      })
      return { path, written: true }
    } catch {
      return { path, written: false, error: errorOf(overwriteError).message }
    }
  }
}
