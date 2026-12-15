import { describe, expect, it } from 'vitest'
import { ClaudeAssistantFailures } from './claude-assistant-failures'

const signedOut = {
  type: 'assistant',
  error: 'authentication_failed',
  parent_tool_use_id: null,
  message: { content: [{ type: 'text', text: 'Invalid API key' }] }
}

describe('an assistant failure notice', () => {
  it('names the chat’s own agent', () => {
    const voice = { agentName: 'OpenClaude', provider: 'claude' } as const
    const row = new ClaudeAssistantFailures(undefined, undefined, undefined, voice).notice(
      signedOut
    )
    expect(row?.text).toContain('OpenClaude')
    expect(row?.text).not.toMatch(/\bClaude\b/)
  })

  it('names Claude when the adapter names no agent', () => {
    expect(new ClaudeAssistantFailures().notice(signedOut)?.text).toMatch(/\bClaude\b/)
  })
})
