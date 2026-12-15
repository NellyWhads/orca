import { describe, expect, it } from 'vitest'
import { getCommitMessageAgentSpec } from './commit-message-agent-spec'

describe('OpenClaude text generation', () => {
  const spec = getCommitMessageAgentSpec('openclaude')

  it('runs the configured model without naming it, since OpenClaude would send "default" to the provider', () => {
    const args = spec?.buildArgs({ prompt: 'name this', model: 'default' })
    expect(args).not.toContain('--model')
    expect(args).not.toContain('default')
    expect(args?.slice(0, 4)).toEqual(['-p', '--no-session-persistence', '--output-format', 'text'])
  })

  it('passes a model the user typed', () => {
    const args = spec?.buildArgs({ prompt: 'name this', model: 'gpt-x' }) ?? []
    expect(args.slice(args.indexOf('--model'), args.indexOf('--model') + 2)).toEqual([
      '--model',
      'gpt-x'
    ])
  })
})
