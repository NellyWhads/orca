import type { SleepingAgentLaunchConfig } from '../../agent-session/lifecycle/resume/sleeping-agent-launch-config'
import {
  CLAUDE_ACCOUNT_REQUEST_ENV,
  decodeAgentAccountRequest,
  type AgentAccountChoice
} from '../agent-account-choice'

/** The account a Claude pane was pinned to, read from the launch recipe its restarts reuse. */
export function claudeLaunchConfigAccountPin(
  config: Pick<SleepingAgentLaunchConfig, 'agentEnv'> | null | undefined
): AgentAccountChoice | undefined {
  return decodeAgentAccountRequest(config?.agentEnv?.[CLAUDE_ACCOUNT_REQUEST_ENV])
}

/** A running agent pane's pin, from the recipe its restarts reuse; a plain shell has none, so the
 *  host's pane pin registry answers for it. */
export function claudePtyAccountPin(pty: {
  launchConfig: SleepingAgentLaunchConfig | null
  savedTerminalLaunchResult?: { launchConfig: SleepingAgentLaunchConfig | null }
}): AgentAccountChoice | undefined {
  return (
    claudeLaunchConfigAccountPin(pty.launchConfig) ??
    claudeLaunchConfigAccountPin(pty.savedTerminalLaunchResult?.launchConfig)
  )
}

/** Keeps a spawn's account request in the recipe a restart, resume or cold restore launches again;
 *  the spawn env alone would leave the next launch on the selection. */
export function withClaudeLaunchConfigAccountPin<Config extends SleepingAgentLaunchConfig>(
  config: Config,
  env: Readonly<Record<string, string>> | undefined
): Config
export function withClaudeLaunchConfigAccountPin(
  config: SleepingAgentLaunchConfig | undefined,
  env: Readonly<Record<string, string>> | undefined
): SleepingAgentLaunchConfig | undefined
export function withClaudeLaunchConfigAccountPin(
  config: SleepingAgentLaunchConfig | undefined,
  env: Readonly<Record<string, string>> | undefined
): SleepingAgentLaunchConfig | undefined {
  const request = env?.[CLAUDE_ACCOUNT_REQUEST_ENV]
  return config && request
    ? { ...config, agentEnv: { ...config.agentEnv, [CLAUDE_ACCOUNT_REQUEST_ENV]: request } }
    : config
}

/** A worktree's startup agent with its account request in both its spawn env and its recipe. */
export function withClaudeStartupAccount<
  Startup extends { env?: Record<string, string>; launchConfig?: SleepingAgentLaunchConfig }
>(startup: Startup, accountEnv: Readonly<Record<string, string>>): Startup {
  return {
    ...startup,
    env: { ...startup.env, ...accountEnv },
    launchConfig: withClaudeLaunchConfigAccountPin(startup.launchConfig, accountEnv)
  }
}
