import type { createStructuredAgentSessionForWorktree } from './structured-agent-session-create-for-worktree'

/** Loads chat creation on first use so its provider launch code stays off the eager main bundle. */
export const createStructuredAgentSessionForWorktreeLazily: typeof createStructuredAgentSessionForWorktree =
  async (args) =>
    (
      await import('./structured-agent-session-create-for-worktree')
    ).createStructuredAgentSessionForWorktree({
      ...args,
      person: args.person
    })
