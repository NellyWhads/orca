import { requireClaudeWorkspaceDefaultChoice } from '../../shared/agent-accounts/claude/claude-workspace-account-defaults'
import type { AgentLaunchIntent } from '../../shared/agent-launch/contracts/agent-launch-intent'
import {
  getRepoExecutionHostId,
  isRemoteExecutionHostId
} from '../../shared/execution-host/execution-host'
import { getRepoIdFromWorktreeId } from '../../shared/worktree/id'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { AgentLaunchSurfaceUnavailableError } from './agent-launch-surface-refusal'

/** Refuses a Claude launch on a removed project default before it creates a workspace or a tab. The
 *  chat and terminal starts refuse it too; only there is a Windows project's WSL lane known. */
export async function admitClaudeDefaultLaunch(
  runtime: Pick<OrcaRuntimeService, 'requireStore' | 'showRepo'>,
  intent: AgentLaunchIntent
): Promise<AgentLaunchIntent> {
  const { agent, target, reuseTerminal } = intent
  if (
    (agent !== 'claude' && agent !== 'claude-agent-teams') ||
    reuseTerminal ||
    process.platform === 'win32' ||
    target.kind === 'create-folder-workspace'
  ) {
    return intent
  }
  const store = runtime.requireStore()
  const { repo: selector } = target.kind === 'existing' ? { repo: undefined } : target.create
  const repo =
    target.kind === 'existing'
      ? store.getRepo(getRepoIdFromWorktreeId(target.worktree.replace(/^id:/, '')))
      : typeof selector === 'string'
        ? // An unknown repo is the create's own refusal to make.
          await runtime.showRepo(selector).catch(() => undefined)
        : undefined
  if (!repo || isRemoteExecutionHostId(getRepoExecutionHostId(repo))) {
    return intent
  }
  requireClaudeWorkspaceDefaultChoice(
    store.getSettings(),
    repo.id,
    () => repo.displayName,
    (message) => new AgentLaunchSurfaceUnavailableError(message)
  )
  return intent
}
