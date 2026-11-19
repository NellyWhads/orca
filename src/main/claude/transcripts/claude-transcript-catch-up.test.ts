import { describe, expect, it } from 'vitest'
import { agentSessionJournalProviderHandle } from '../../../shared/agent-session/lifecycle/provider-handles/agent-session-provider-handle-encoding'
import { OPENCLAUDE_FAMILY_PROFILE } from '../../openclaude/structured/openclaude-family-profile'
import { CLAUDE_FAMILY_PROFILE } from '../structured/claude-family-profile'
import { rewindForkHandle } from '../../native-chat/agent-session-journal/journal-sql-rewind-command'
import { copiedSessionId } from './claude-copied-session-id'

// What a fork or rewind records as the copy's handle, from the chat's own provider handle.
const copyHandle = (agent: 'claude' | 'openclaude', sessionId: string) =>
  agentSessionJournalProviderHandle({
    agent,
    providerHandle: (agent === 'claude'
      ? CLAUDE_FAMILY_PROFILE
      : OPENCLAUDE_FAMILY_PROFILE
    ).providerHandle(sessionId, null)
  })

describe('a copied Claude-family chat', () => {
  it('names its session for Claude and for OpenClaude, so catch-up skips rows the copy holds', () => {
    expect(copiedSessionId(copyHandle('claude', 'c-1'), 'claude')).toBe('c-1')
    expect(copiedSessionId(copyHandle('openclaude', 'o-1'), 'openclaude')).toBe('o-1')
  })

  it('names no session when the handle belongs to another agent', () => {
    expect(copiedSessionId(copyHandle('openclaude', 'o-1'), 'claude')).toBeNull()
  })

  it('keeps a rewind fork in the chat’s own namespace', () => {
    const fork = { sessionId: 'fork-1', resumeCursor: 'leaf-1' }
    const openClaudeHead = OPENCLAUDE_FAMILY_PROFILE.providerHandle('o-1', null)
    expect(rewindForkHandle(openClaudeHead, fork)).toEqual(
      OPENCLAUDE_FAMILY_PROFILE.providerHandle('fork-1', 'leaf-1')
    )
    const claudeHead = CLAUDE_FAMILY_PROFILE.providerHandle('c-1', null)
    expect(rewindForkHandle(claudeHead, fork)).toEqual(
      CLAUDE_FAMILY_PROFILE.providerHandle('fork-1', 'leaf-1')
    )
  })
})
