import { describe, expect, it } from 'vitest'
import { agentForksConversations, getAgentForkArgv, getAgentResumeArgv } from './agent-resume-argv'
import { openClaudeConfigHomeResumeEnv } from '../environment/managed-data-account-resume'
import { adoptsCliConversations } from '../../agent-session/view/structured-agent-cli-conversation-adoption'

const session = { key: 'session_id' as const, id: 'oc-1' }

describe('switching an OpenClaude conversation between terminal and chat', () => {
  it('resumes and copies it with OpenClaude’s own CLI', () => {
    expect(getAgentResumeArgv('openclaude', session)).toEqual(['openclaude', '--resume', 'oc-1'])
    expect(getAgentForkArgv('openclaude', session)).toEqual([
      'openclaude',
      '--resume',
      'oc-1',
      '--fork-session'
    ])
    expect(agentForksConversations('openclaude')).toBe(true)
    expect(adoptsCliConversations('openclaude')).toBe(true)
  })

  it('opens the terminal in the config home the conversation was saved in', () => {
    const filePath = '/Users/me/.openclaude-personal/projects/-Users-me-repo/oc-1.jsonl'
    expect(openClaudeConfigHomeResumeEnv({ agent: 'openclaude', filePath })).toEqual({
      OPENCLAUDE_CONFIG_DIR: '/Users/me/.openclaude-personal'
    })
    expect(openClaudeConfigHomeResumeEnv({ agent: 'claude', filePath })).toEqual({})
    expect(
      openClaudeConfigHomeResumeEnv({ agent: 'openclaude', filePath: '/tmp/x.jsonl' })
    ).toEqual({})
  })
})
