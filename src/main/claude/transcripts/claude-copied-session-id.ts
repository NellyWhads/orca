import type { usableJournalHistoryOrigin } from '../../native-chat/agent-session-journal/context-epochs/journal-history-origin'

/** The copy's session: in Claude's namespace, or (OpenClaude's) in the copied agent's own. */
export function copiedSessionId(
  handle: NonNullable<ReturnType<typeof usableJournalHistoryOrigin>>['providerHandle'],
  agent: string
): string | null {
  if (handle.kind === 'claude') {
    return handle.sessionId
  }
  return handle.kind === 'opaque' && handle.agent === agent ? handle.value : null
}
