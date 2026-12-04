import type { AgentSessionRecord } from '../../../shared/agent-session/lifecycle/agent-session-record'
import { requireLegacyAgentSessionAccountHome } from '../../../shared/agent-session/lifecycle/accounts/agent-session-account-home'
import { applyClaudeLaunchPreparation } from '../../claude-accounts/runtime-auth/environment'
import {
  CLAUDE_FAMILY_PROFILE,
  type ClaudeFamilyProfile
} from '../structured/claude-family-profile'
import { agentSessionPinnedLaunchDirectory } from '../../runtime/agent-session/records/agent-session-record-launch-directory'
import type { StructuredAgentLaunchSources } from '../../runtime/agent-session/launch/structured-agent-launch-composition'
import { resolveStructuredAgentCommand } from '../../native-chat/agent-launch/structured-agent-command-resolution'
import {
  claudeChildEnv,
  resolveClaudeChildEnvSources,
  type ClaudeEnvDeps
} from '../structured/launch/claude-structured-child-env'
import { claudeStructuredLaunchArgs } from '../structured/launch/claude-structured-launch-args'
import {
  claudeConfigDirEnvPatch,
  withoutInheritedClaudeConfigDir
} from '../structured/launch/claude-config-dir-pin'
import { buildClaudeChildProcessEnv } from '../child-process/claude-child-process-environment'
import type { ClaudeStructuredLaunch } from '../structured/launch/claude-structured-launch-resolution'
import { inheritWindowsDiscoveryPath } from '../../pty/environment/windows-app-path'
import { resolve } from 'node:path'

export type ClaudeNamingInputs = {
  command: string
  cwd: string
  home: string
  env: Readonly<Record<string, string>>
  extraArgs: Readonly<Record<string, string | null>>
}

/** Capture the selected policy now; only its independent I/O remains on the naming task. */
export function claudeNamingInvocation(
  sources: Pick<
    StructuredAgentLaunchSources,
    | 'resolveCommandSettings'
    | 'resolveAgentLaunchEnv'
    | 'resolveBaseEnvironment'
    | 'resolveWorkspacePath'
  >,
  resolveArgs: () => Promise<string[]> | string[],
  resolveCommand?: ClaudeEnvDeps['resolveCommand'],
  profile: ClaudeFamilyProfile = CLAUDE_FAMILY_PROFILE
): (record: AgentSessionRecord) => Promise<ClaudeNamingInputs> {
  const { agent } = profile
  return (record) => {
    const configured = sources.resolveCommandSettings?.()
    const settings = configured ? structuredClone(configured) : undefined
    const overlay = { ...sources.resolveAgentLaunchEnv?.(agent) }
    const args = Promise.resolve(resolveArgs()).then((value) => claudeStructuredLaunchArgs(value))
    const inherited = sources.resolveBaseEnvironment().then((value) => {
      const copy = { ...value }
      inheritWindowsDiscoveryPath(value, copy)
      return copy
    })
    const pinned = agentSessionPinnedLaunchDirectory(record)
    const directory = pinned
      ? Promise.resolve(pinned)
      : sources.resolveWorkspacePath(record.location.workspaceId)
    const router = profile.launchRouter()
    // A chat pinned to an account names itself there too; a removed one refuses, never the selection.
    const preparation = new Promise<
      ReturnType<NonNullable<typeof router>['preparation']> | undefined
    >((resolve) => resolve(router?.preparation(record.accountChoice)))
    const systemHome = router?.systemDefaultHome()
    const savedHome = requireLegacyAgentSessionAccountHome(record.accountHome).path
    return (async () => {
      const policy = await preparation
      const [cwd, baseEnv, configuredArgs] = await Promise.all([directory, inherited, args])
      const resolved = await resolveClaudeChildEnvSources({
        resolveEnv: () => overlay,
        resolveInheritedEnv: () => Promise.resolve(baseEnv),
        resolveWorkingDirectory: () => cwd,
        ...(settings
          ? {
              resolveCommand: (options) => resolveStructuredAgentCommand(agent, settings, options)
            }
          : resolveCommand
            ? { resolveCommand }
            : {})
      })
      const env = claudeChildEnv(resolved, undefined, { runtimeOnPath: false })
      const home = policy
        ? policy.provenance === 'system'
          ? env.CLAUDE_CONFIG_DIR?.trim() || systemHome || policy.configDir
          : policy.configDir
        : savedHome
      if (policy) {
        applyClaudeLaunchPreparation(env, policy)
      }
      Object.assign(env, profile.configHomeEnvPatch(home, { env }))
      for (const key of profile.childEnvToDelete) {
        delete env[key]
      }
      return {
        command: resolved.command,
        cwd,
        home: resolve(cwd, home),
        env,
        extraArgs: configuredArgs.extraArgs
      }
    })()
  }
}

/** Owned contexts always use their actual launch, including its account and configured args. */
export function claudeNamingLaunchInputs(launch: ClaudeStructuredLaunch): ClaudeNamingInputs {
  const env = buildClaudeChildProcessEnv(
    {
      ...launch.env,
      ...claudeConfigDirEnvPatch(launch.claudeConfigDir, { env: launch.env })
    },
    {
      inheritedEnv: withoutInheritedClaudeConfigDir(process.env)
    }
  )
  for (const key of launch.envToDelete ?? []) {
    delete env[key]
  }
  return {
    command: launch.pathToClaudeCodeExecutable,
    cwd: launch.cwd,
    home: resolve(launch.cwd, launch.claudeConfigDir),
    env,
    extraArgs: { ...launch.options.extraArgs }
  }
}
