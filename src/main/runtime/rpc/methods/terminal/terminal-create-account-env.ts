import { claudeTerminalAccountEnv } from '../../../../claude-accounts/selection/claude-account-selector'
import type { OrcaRuntimeService } from '../../../orca-runtime'

/** `terminal create`'s spawn env, with `--account`'s request checked against where the terminal runs. */
export async function terminalCreateEnv(
  runtime: Pick<OrcaRuntimeService, 'requireStore' | 'showTerminalWorkspaceLaunchScope'>,
  params: { account?: string; worktree?: string; env?: Record<string, string> }
): Promise<Record<string, string> | undefined> {
  if (!params.account) {
    return params.env
  }
  const workspace = params.worktree
    ? await runtime.showTerminalWorkspaceLaunchScope(params.worktree)
    : { connectionId: null, path: '' }
  const settings = runtime.requireStore().getSettings()
  return { ...params.env, ...claudeTerminalAccountEnv(settings, params.account, workspace) }
}
