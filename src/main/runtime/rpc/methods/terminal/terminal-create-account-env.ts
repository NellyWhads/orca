import { claudeTerminalAccountEnv } from '../../../../claude-accounts/selection/claude-account-selector'
import type { OrcaRuntimeService } from '../../../orca-runtime'

/** `terminal create --account`'s spawn-env request, checked against where the terminal runs. */
export async function terminalCreateAccountEnv(
  runtime: Pick<OrcaRuntimeService, 'requireStore' | 'showTerminalWorkspaceLaunchScope'>,
  params: { account?: string; worktree?: string }
): Promise<Record<string, string> | undefined> {
  if (!params.account) {
    return undefined
  }
  const workspace = params.worktree
    ? await runtime.showTerminalWorkspaceLaunchScope(params.worktree)
    : { connectionId: null, path: '' }
  return claudeTerminalAccountEnv(runtime.requireStore().getSettings(), params.account, workspace)
}
