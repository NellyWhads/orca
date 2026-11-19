import { resolve } from 'node:path'
import {
  CLAUDE_INJECTED_CONFIG_DIR_ENV,
  CLAUDE_PROFILE_POINTER_ENV,
  CLAUDE_USER_CONFIG_DIR_ENV
} from '../../../shared/agent-accounts/claude/claude-profile-routing'
import type { ClaudeFamilyProfile } from '../../claude/structured/claude-family-profile'
import { CLAUDE_STRUCTURED_HANDLE_NAMESPACE } from '../../../shared/agent-session/lifecycle/provider-handles/agent-session-provider-handle-encoding'
import { OPENCLAUDE_CONFIG_DIR_ENV, openClaudeConfigHome } from '../openclaude-config-home'
import { OPENCLAUDE_STRUCTURED_AGENT } from './openclaude-structured-agent-definition'
import { createOpenClaudeTaskFrameNormalizer } from './openclaude-task-frames'

/** Claude's account wiring, which OpenClaude never reads and a chat must not carry. */
export const OPENCLAUDE_CHILD_ENV_TO_DELETE = [
  'CLAUDE_CONFIG_DIR',
  CLAUDE_PROFILE_POINTER_ENV,
  CLAUDE_INJECTED_CONFIG_DIR_ENV,
  CLAUDE_USER_CONFIG_DIR_ENV,
  'ORCA_CLAUDE_CONFIG_DIR',
  'ORCA_CLAUDE_AGENT_VIEW_PLUGIN_DIR',
  // Claude's reverted status-settings path, still inherited from older terminals.
  'ORCA_CLAUDE_AGENT_STATUS_SETTINGS'
] as const

function samePath(left: string, right: string, platform: NodeJS.Platform): boolean {
  const a = resolve(left)
  const b = resolve(right)
  return platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b
}

/** OpenClaude has no accounts: a chat runs with the config home and provider env it inherits. */
export const OPENCLAUDE_FAMILY_PROFILE: ClaudeFamilyProfile = {
  agent: 'openclaude',
  definition: OPENCLAUDE_STRUCTURED_AGENT,
  providerHandle: (sessionId, leafUuid) => ({
    transport: CLAUDE_STRUCTURED_HANDLE_NAMESPACE.transport,
    agent: OPENCLAUDE_STRUCTURED_AGENT.agent,
    nativeId: sessionId,
    ...(leafUuid === null ? {} : { resumeCursor: leafUuid })
  }),
  launchRouter: () => undefined,
  configHomeEnvPatch: (home, options = {}): Record<string, string> => {
    const resolved = home.trim()
    const platform = options.platform ?? process.platform
    return !resolved || samePath(resolved, openClaudeConfigHome(options.env), platform)
      ? {}
      : { [OPENCLAUDE_CONFIG_DIR_ENV]: resolved }
  },
  // Claude's in-Chrome default is read from Claude's own config.
  configuredDefaultArgs: () => Promise.resolve({}),
  // The rejected-key answers live in Claude's config, which says nothing about OpenClaude's keys.
  finalizeChildEnv: (env) => Promise.resolve(env),
  childEnvToDelete: OPENCLAUDE_CHILD_ENV_TO_DELETE,
  // Its models are the user's provider's, which only its own initialize names.
  liveModelsFromInitialize: true,
  frameNormalizer: createOpenClaudeTaskFrameNormalizer
}
