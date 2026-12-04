import type { Repo } from '../../../../../../../../shared/repository/repo-types'
import { isFolderRepo } from '../../../../../../../../shared/repository/repo-kind'
import type { OrcaRuntimeService } from '../../../../../../orca-runtime'
import { OrchestrationError } from '../../../../../../orchestration/orchestration-error'

export async function assertOrchestrationWorktreeCreationSupported(args: {
  runtime: OrcaRuntimeService
  repoSelector: string
  existingPlacement: string
}): Promise<void> {
  if (!isFolderRepo(await args.runtime.showRepo(args.repoSelector))) {
    return
  }
  throw new OrchestrationError(
    'invalid_argument',
    `Folder projects cannot create orchestration worktrees; use ${args.existingPlacement}.`
  )
}

/** The existing workspace a worker reuses, or none once a new worktree's repo can host one. */
export async function resolveExistingWorkerWorkspace(
  runtime: OrcaRuntimeService,
  creationTarget: { repoSelector: string } | undefined,
  existingWorktree: string
): Promise<Awaited<ReturnType<OrcaRuntimeService['showManagedTerminalWorkspace']>> | undefined> {
  if (!creationTarget) {
    return runtime.showManagedTerminalWorkspace(existingWorktree)
  }
  await assertOrchestrationWorktreeCreationSupported({
    runtime,
    repoSelector: creationTarget.repoSelector,
    existingPlacement: 'current or an exact existing folder workspace'
  })
  return undefined
}

/** The repo a worker runs in, which decides where its Claude account can apply. */
export async function resolveWorkerRepo(
  runtime: OrcaRuntimeService,
  creationTarget: { repoSelector: string } | undefined,
  resolvedWorktree: { repoId: string } | undefined
): Promise<Repo | undefined> {
  const selector =
    creationTarget?.repoSelector ?? (resolvedWorktree && `id:${resolvedWorktree.repoId}`)
  return selector ? await runtime.showRepo(selector).catch(() => undefined) : undefined
}
