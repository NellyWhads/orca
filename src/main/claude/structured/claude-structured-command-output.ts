import type { StructuredAgentSessionCommandOutputs } from '../../native-chat/agent-session-wire/providers/structured-agent-session-adapter-stop'
import type { ClaudeCommandOutputLocator } from '../background-tasks/command-output/claude-command-output-locator'
import type { ClaudeSession } from './claude-structured-session-state'

export type ClaudeCommandOutputDeps = {
  /** The set of background tasks with readable output changed; the host republishes only the roster. */
  onBackgroundTasksChanged?: (sessionId: string) => void
}

export type ClaudeCommandOutputSession = {
  /** Where this child streams shell output, for the live command views. */
  commandOutput: ClaudeCommandOutputLocator
}

/** A live child's shell output, read through the locator that watches its frames. */
export function claudeCommandOutputs(
  sessions: ReadonlyMap<string, ClaudeSession>
): StructuredAgentSessionCommandOutputs {
  return {
    readable: (sessionId) => sessions.get(sessionId)?.commandOutput.readableTaskIds(),
    read: async ({ sessionId, target, offset }) =>
      (await sessions.get(sessionId)?.commandOutput.read(target, offset)) ?? {
        status: 'unavailable'
      }
  }
}
