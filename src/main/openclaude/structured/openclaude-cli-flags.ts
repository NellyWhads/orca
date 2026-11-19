import {
  CLAUDE_APPLY_FLAG_SETTINGS_CONTROL,
  CLAUDE_EFFORT_FLAG,
  CLAUDE_PLUGIN_DIR_FLAG,
  type ClaudeCliFlagSupport
} from '../../claude/cli-capabilities/claude-cli-flag-support'

// OpenClaude prints its own version, not Claude Code's, so support comes from what 0.31 implements:
// structured chat supports OpenClaude 0.31.0 or later, and an older CLI may refuse these flags.
// It has no --thinking-display and cannot pause prompt suggestions, so those stay off.
const SUPPORTED: ReadonlySet<string> = new Set([
  CLAUDE_PLUGIN_DIR_FLAG.option,
  CLAUDE_EFFORT_FLAG.option,
  CLAUDE_APPLY_FLAG_SETTINGS_CONTROL.option
])

/** Answers without spawning OpenClaude, so no check ever starts a process. */
export const OPENCLAUDE_CLI_FLAGS: ClaudeCliFlagSupport = {
  check: (flag) => Promise.resolve(SUPPORTED.has(flag.option) ? 'supported' : 'unsupported'),
  prewarm: () => {},
  observeExit: () => {},
  // No flag is ever observed refused, so no managed policy refusal is cached.
  hasManagedSideloadRefusal: () => false
}
