import type { AgentAccountChoice } from '../../../../shared/agent-accounts/agent-account-choice'
import {
  CLAUDE_ACCOUNT_REQUEST_ENV,
  encodeAgentAccountRequest
} from '../../../../shared/agent-accounts/agent-account-choice'
import { withClaudeLaunchConfigAccountPin } from '../../../../shared/agent-accounts/claude/claude-launch-config-account'
import { claudeWorkspaceDefault } from '../../../../shared/agent-accounts/claude/claude-workspace-account-defaults'
import { AGENT_LAUNCH_SURFACE_UNAVAILABLE_CODE } from '../../../../shared/agent-launch/contracts/agent-launch-surface'
import type { CodexAccountSelectionTarget } from '../../../../shared/agent-accounts/codex/codex-selection-lane'
import type { SleepingAgentLaunchConfig } from '../../../../shared/agent-session/lifecycle/agent-session-resume'
import { removedDefaultAccountNotice } from '../../../../shared/agent-session/failures/agent-session-removed-default-account'
import type { GlobalSettings } from '../../../../shared/settings/global-settings-types'
import {
  getClaudePaneAccountPins,
  pinClaudeTerminalPointer,
  takeClaudeAccountRequest,
  withClaudeProfileTerminalEnv
} from '../../../claude-accounts/profiles/routing/claude-profile-installed-router'
import { OrchestrationError } from '../../../runtime/orchestration/orchestration-error'

type ClaudeSpawnAccountState = {
  args: {
    worktreeId?: string
    leafId?: string
    sessionId?: string
    isNewSession?: boolean
    command?: string
    launchAgent?: unknown
    env?: Record<string, string>
    launchConfig?: SleepingAgentLaunchConfig
  }
  deps: {
    getSettings?: () => GlobalSettings | undefined
    store?: { getRepo: (repoId: string) => { displayName: string } | undefined }
  }
  preAdoptedStablePane: unknown
  paneSpawnOperation?: { mustExist: boolean }
  codexSelectionTarget: CodexAccountSelectionTarget
  isClaudeLaunch: boolean
  claudeAccountChoice?: AgentAccountChoice
}

/**
 * The Claude account a terminal starts on, in order: the one its spawn or launch recipe names, the
 * one its pane was saved with, then its project's default. Saves it in the recipe; the commit saves
 * it for the pane, so a later default never moves a terminal that already started.
 */
export async function applyClaudeSpawnAccount(
  ctx: ClaudeSpawnAccountState
): Promise<AgentAccountChoice | undefined> {
  const { args, codexSelectionTarget: target } = ctx
  const { env, accountChoice: requested } = takeClaudeAccountRequest(args.env)
  // A WSL lane follows its guest's selection, and an adopted pane already runs.
  const inherits = !requested && target.runtime !== 'wsl' && !ctx.preAdoptedStablePane
  const saved = inherits
    ? await getClaudePaneAccountPins()?.savedPaneAccount(args.leafId)
    : undefined
  const named = requested ?? saved
  const projectDefault =
    inherits && !saved
      ? claudeWorkspaceDefault(ctx.deps.getSettings?.(), args.worktreeId)
      : undefined
  if (projectDefault?.removed && refusesRemovedDefault(ctx)) {
    // Coded, so a launch reads it as a refusal rather than an unknown outcome.
    throw new OrchestrationError(
      AGENT_LAUNCH_SURFACE_UNAVAILABLE_CODE,
      removedDefaultAccountNotice({
        project:
          ctx.deps.store?.getRepo(projectDefault.repoId)?.displayName ?? projectDefault.repoId,
        account: projectDefault.accountName
      })
    )
  }
  const choice: AgentAccountChoice | undefined =
    named ?? (projectDefault && { accountId: projectDefault.accountId, source: 'workspace' })
  args.env = withClaudeProfileTerminalEnv(env, target, choice)
  await pinClaudeTerminalPointer(choice, target)
  // Not kept for a removed default: choosing another one must fix this pane too.
  const kept = target.runtime === 'wsl' || projectDefault?.removed ? undefined : choice
  ctx.claudeAccountChoice = kept
  if (kept && launchesClaude(ctx)) {
    args.launchConfig = withClaudeLaunchConfigAccountPin(args.launchConfig, {
      [CLAUDE_ACCOUNT_REQUEST_ENV]: encodeAgentAccountRequest(kept)
    })
  }
  return choice
}

function launchesClaude({ args, isClaudeLaunch }: ClaudeSpawnAccountState): boolean {
  return (
    isClaudeLaunch || args.launchAgent === 'claude' || args.launchAgent === 'claude-agent-teams'
  )
}

/** Setup scripts, other agents and a restored shell still start, with `claude` refusing inside:
 *  they run no Claude themselves, and refusing a restore would drop its scrollback. */
function refusesRemovedDefault(ctx: ClaudeSpawnAccountState): boolean {
  const { args } = ctx
  const restoresPane =
    ctx.paneSpawnOperation?.mustExist === true ||
    (args.sessionId !== undefined && args.isNewSession !== true)
  return launchesClaude(ctx) || (!args.command && !restoresPane)
}
