// What differs between CLIs that speak Claude Code's stream-json through the Claude Agent SDK.
// The adapter asks its profile instead of branching on the agent.
import type { TuiAgent } from '../../../shared/agent-launch/catalog/tui-agent'
import { TUI_AGENT_DISPLAY_NAMES } from '../../../shared/agent-launch/catalog/tui-agent-display-names'
import type { DirectoryAccountAgentDefinition } from '../../native-chat/agent-session-wire/providers/structured-agent-definition'
import type { AgentSessionProviderHandle } from '../../../shared/agent-session/lifecycle/provider-handles/agent-session-provider-handle'
import { claudeProviderHandle } from '../../../shared/agent-session/lifecycle/provider-handles/agent-session-provider-handle-encoding'
import type { ClaudeProfileRouter } from '../../claude-accounts/profiles/routing/claude-profile-router'
import { getClaudeProfileRouter } from '../../claude-accounts/profiles/routing/claude-profile-installed-router'
import { CLAUDE_STRUCTURED_AGENT } from './claude-structured-agent-definition'
import { claudeConfigDirEnvPatch } from './launch/claude-config-dir-pin'
import { overlayEnvironmentVariables } from '../../../shared/shell/launch/environment-overlay'

export type ClaudeFamilyProfile = {
  /** The CLI's own agent id, which its definition, settings and launch env share. */
  readonly agent: TuiAgent
  readonly definition: DirectoryAccountAgentDefinition
  /** A provider handle in this agent's namespace; the leaf is Claude's resume cursor. */
  providerHandle(sessionId: string, leafUuid: string | null): AgentSessionProviderHandle
  /** The account selection launches follow; absent keeps the record's home. */
  launchRouter(): ClaudeProfileRouter | undefined
  /** Env that pins the CLI to `home`; empty when `home` is the CLI's own default. */
  configHomeEnvPatch(
    home: string,
    options?: { env?: NodeJS.ProcessEnv; platform?: NodeJS.Platform }
  ): Record<string, string>
  /** Flags the CLI's own config asks every launch to carry; absent reads Claude's in-Chrome default. */
  configuredDefaultArgs?(
    env: Record<string, string>,
    args: readonly string[]
  ): Promise<Record<string, null>>
  /** The last change to a child's environment; absent drops an API key Claude was told to reject. */
  finalizeChildEnv?(env: Record<string, string>): Promise<Record<string, string>>
  /** Keys a child must never see, deleted after its inherited and launch env merge. */
  readonly childEnvToDelete: readonly string[]
  /** A running chat lists the models its initialize names, not Claude's aliases. */
  readonly liveModelsFromInitialize: boolean
  /** Fills fields Claude Code sends and this CLI omits; one per connection, as it may keep state. */
  frameNormalizer?(): (frame: Record<string, unknown>) => Record<string, unknown>
}

export const CLAUDE_FAMILY_PROFILE: ClaudeFamilyProfile = {
  agent: 'claude',
  definition: CLAUDE_STRUCTURED_AGENT,
  // Arrows keep live bindings, so module mocks and spies still reach these.
  providerHandle: (sessionId, leafUuid) => claudeProviderHandle(sessionId, leafUuid),
  launchRouter: () => getClaudeProfileRouter(),
  configHomeEnvPatch: (home, options) => claudeConfigDirEnvPatch(home, options),
  childEnvToDelete: [],
  liveModelsFromInitialize: false
}

/** Deps that name the CLI they drive; absent drives Claude. */
export type ClaudeFamilyDeps = { profile?: ClaudeFamilyProfile }

/** Adapters built before profiles existed drive Claude. */
export function claudeFamilyProfileOf(deps: {
  profile?: ClaudeFamilyProfile
}): ClaudeFamilyProfile {
  return deps.profile ?? CLAUDE_FAMILY_PROFILE
}

/** The name a chat's notices give its agent. */
export function claudeFamilyAgentName(deps: ClaudeFamilyDeps): string {
  return TUI_AGENT_DISPLAY_NAMES[claudeFamilyProfileOf(deps).agent]
}

/** The env a launch's child connection starts from, pinned to the launch's config home, and the
 *  hook that runs once that env is final. */
export function claudeFamilyConnectionEnv(
  deps: ClaudeFamilyDeps,
  launch: {
    env?: Record<string, string>
    claudeConfigDir: string
    beforeSpawn?: (cwd: string, env: Record<string, string>) => Promise<void>
  }
): {
  env: Record<string, string>
  finalizeEnv?: ClaudeFamilyProfile['finalizeChildEnv']
  beforeSpawn?: (cwd: string, env: Record<string, string>) => Promise<void>
} {
  const profile = claudeFamilyProfileOf(deps)
  // The saved account directory must override a conflicting environment overlay, whatever its case.
  const patch = profile.configHomeEnvPatch(launch.claudeConfigDir, { env: launch.env })
  return {
    env: overlayEnvironmentVariables(launch.env ?? {}, patch, process.platform),
    ...(profile.finalizeChildEnv ? { finalizeEnv: profile.finalizeChildEnv } : {}),
    ...(launch.beforeSpawn ? { beforeSpawn: launch.beforeSpawn } : {})
  }
}

/** A sessionless listing's env: pinned to `home`, without keys the CLI's children must not see. */
export function claudeFamilyListingEnv(
  deps: ClaudeFamilyDeps,
  base: Record<string, string>,
  home: string
): Record<string, string> {
  const profile = claudeFamilyProfileOf(deps)
  const env = { ...base, ...profile.configHomeEnvPatch(home, { env: base }) }
  for (const key of profile.childEnvToDelete) {
    delete env[key]
  }
  return env
}

/** A connection's frame handler, given the fields this CLI omits before Orca reads them. */
export function claudeFamilyMessageHandler(
  deps: ClaudeFamilyDeps,
  handle: (frame: Record<string, unknown>) => void
): (frame: Record<string, unknown>) => void {
  const normalize = claudeFamilyProfileOf(deps).frameNormalizer?.()
  return normalize ? (frame) => handle(normalize(frame)) : handle
}
