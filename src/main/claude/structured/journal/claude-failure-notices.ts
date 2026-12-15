import type { ClaudeJournalTranslatorDeps } from './claude-journal-translator-contract'
import { ClaudeAssistantFailures } from './claude-assistant-failures'
import { ClaudeUsageLimits } from './claude-usage-limits'
import type { ClaudeFailureVoice } from './claude-terminal-failure'

/** A chat's failure and usage-limit notices, named for the chat's own agent. */
export function claudeFailureNotices(
  deps: Pick<ClaudeJournalTranslatorDeps, 'account' | 'model' | 'externalAuth' | 'agentName'>
): {
  voice: ClaudeFailureVoice
  assistantFailures: ClaudeAssistantFailures
  usageLimits: ClaudeUsageLimits
} {
  const voice = { agentName: deps.agentName ?? 'Claude', provider: 'claude' } as const
  return {
    voice,
    assistantFailures: new ClaudeAssistantFailures(
      deps.account,
      deps.model,
      deps.externalAuth,
      voice
    ),
    usageLimits: new ClaudeUsageLimits(voice)
  }
}
