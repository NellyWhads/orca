import type { DirectoryAccountAgentDefinition } from '../../native-chat/agent-session-wire/providers/structured-agent-definition'
import { CLAUDE_STRUCTURED_AGENT } from '../../claude/structured/claude-structured-agent-definition'
import { OPENCLAUDE_CONFIG_DIR_ENV } from '../openclaude-config-home'

/** OpenClaude speaks Claude Code's stream-json, so it shares Claude's capabilities and options. */
export const OPENCLAUDE_STRUCTURED_AGENT: DirectoryAccountAgentDefinition = {
  ...CLAUDE_STRUCTURED_AGENT,
  agent: 'openclaude',
  accountHomeVariable: OPENCLAUDE_CONFIG_DIR_ENV,
  // Orca ships no copy of OpenClaude.
  managedRuntime: () => false,
  restingOptions: {
    ...CLAUDE_STRUCTURED_AGENT.restingOptions,
    // Claude's model aliases name nothing on the user's own provider.
    fallbackModels: () => null
  }
}
