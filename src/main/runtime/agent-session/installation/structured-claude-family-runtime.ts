import type { ClaudeCliFlagSupport } from '../../../claude/cli-capabilities/claude-cli-flag-support'
import {
  CLAUDE_FAMILY_PROFILE,
  type ClaudeFamilyDeps,
  type ClaudeFamilyProfile
} from '../../../claude/structured/claude-family-profile'
import type { ClaudeStructuredLaunchPartDeps } from '../../../claude/structured/launch/claude-structured-launch-resolution'
import { OPENCLAUDE_CLI_FLAGS } from '../../../openclaude/structured/openclaude-cli-flags'
import { OPENCLAUDE_FAMILY_PROFILE } from '../../../openclaude/structured/openclaude-family-profile'
import type { StructuredAgentSessionRuntimeDeps } from './structured-agent-session-runtime-contract'

type ClaudeFamilyHostDeps = Pick<
  StructuredAgentSessionRuntimeDeps,
  'resolveClaudeCommand' | 'resolveOpenClaudeCommand' | 'resolveClaudeAuthPolicy' | 'claudeCliFlags'
>

type ClaudeFamilyLaunchHostDeps = ClaudeFamilyHostDeps &
  Pick<StructuredAgentSessionRuntimeDeps, 'nativeChatClaudeArtifactTool'>

/** The host deps one Claude-family CLI runs with: its program, sign-in policy and flag support. */
export type ClaudeFamilyAgentDeps = Pick<
  ClaudeStructuredLaunchPartDeps,
  'resolveCommand' | 'resolveAuthPolicy'
> & { cliFlags?: ClaudeCliFlagSupport }

export type ClaudeFamilyRuntime = {
  profile: ClaudeFamilyProfile
  agentDeps(deps: ClaudeFamilyHostDeps): ClaudeFamilyAgentDeps
  /** Whether listing models calls the user's provider, so it must never run speculatively. */
  listsModelsOnDemand: boolean
}

export const CLAUDE_FAMILY_RUNTIME: ClaudeFamilyRuntime = {
  profile: CLAUDE_FAMILY_PROFILE,
  listsModelsOnDemand: false,
  agentDeps: (deps) => ({
    ...(deps.resolveClaudeCommand ? { resolveCommand: deps.resolveClaudeCommand } : {}),
    resolveAuthPolicy: deps.resolveClaudeAuthPolicy,
    ...(deps.claudeCliFlags ? { cliFlags: deps.claudeCliFlags } : {})
  })
}

export const OPENCLAUDE_FAMILY_RUNTIME: ClaudeFamilyRuntime = {
  profile: OPENCLAUDE_FAMILY_PROFILE,
  // OpenClaude's initialize fetches the provider's model list.
  listsModelsOnDemand: true,
  agentDeps: (deps) => ({
    ...(deps.resolveOpenClaudeCommand ? { resolveCommand: deps.resolveOpenClaudeCommand } : {}),
    // Claude's sign-in settings choose a Claude account; OpenClaude brings its own provider.
    resolveAuthPolicy: () => ({ account: 'system' }),
    cliFlags: OPENCLAUDE_CLI_FLAGS
  })
}

/** The launch inputs the CLI decides: its program, sign-in policy, flags and config writes. */
export function claudeFamilyLaunchDeps(
  family: ClaudeFamilyRuntime,
  deps: ClaudeFamilyLaunchHostDeps
): ClaudeFamilyDeps &
  Pick<
    ClaudeStructuredLaunchPartDeps,
    'resolveCommand' | 'resolveAuthPolicy' | 'artifactTool' | 'cliFlags'
  > {
  return {
    profile: family.profile,
    ...family.agentDeps(deps),
    // Orca's artifact tool writes Claude's own config; other CLIs skip it.
    ...(family.profile.agent === 'claude' && deps.nativeChatClaudeArtifactTool
      ? { artifactTool: deps.nativeChatClaudeArtifactTool }
      : {})
  }
}
