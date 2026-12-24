import { isClaudeFamilyAgent } from '../../../shared/agent-session/lifecycle/claude-family-agents'
import type { usableJournalHistoryOrigin } from '../../native-chat/agent-session-journal/context-epochs/journal-history-origin'

/** A Claude-family copy's session: in Claude's namespace, or (OpenClaude's) in its own. */
export function copiedSessionId(
  handle: NonNullable<ReturnType<typeof usableJournalHistoryOrigin>>['providerHandle'],
  agent: string
): string | null {
  if (!isClaudeFamilyAgent(agent)) {
    return null
  }
  if (handle.kind === 'claude') {
    return handle.sessionId
  }
  return handle.kind === 'opaque' && handle.agent === agent ? handle.value : null
}
