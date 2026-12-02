import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  isClaudeCodeProgram,
  isManagedClaudePath,
  refusesSystemClaudePath,
  refusesSystemClaudeProcess
} from './system-claude-sign-in-guard'

vi.mock('../../shared/app-lifecycle/app-environment', () => ({
  hasAppEnvironment: () => false,
  getAppEnvironment: () => {
    throw new Error('no app environment')
  }
}))

const ACCOUNT_HOME = '/data/orca-fork/claude-profiles/acct-1/home'

describe('the system Claude sign-in guard', () => {
  beforeEach(() => vi.stubEnv('ORCA_FORK_IDENTITY_IN_TESTS', '1'))
  afterEach(() => vi.unstubAllEnvs())

  it('lets Claude Code run only in an added account’s home', () => {
    vi.stubEnv('ORCA_USER_DATA_PATH', '/data/orca-fork')
    const claude = '/usr/local/bin/claude'
    expect(refusesSystemClaudeProcess(claude, [], {})).toBe(true)
    expect(refusesSystemClaudeProcess(claude, [], { CLAUDE_CONFIG_DIR: '/Users/me/.claude' })).toBe(
      true
    )
    expect(refusesSystemClaudeProcess(claude, [], { CLAUDE_CONFIG_DIR: ACCOUNT_HOME })).toBe(false)
    // A sibling folder that merely starts with the root's name is not inside it.
    expect(isManagedClaudePath('/data/orca-fork/claude-profiles-x/home')).toBe(false)
  })

  it('knows Claude Code run directly or as a script, and leaves other CLIs alone', () => {
    expect(isClaudeCodeProgram('/opt/bin/claude')).toBe(true)
    expect(isClaudeCodeProgram('node', ['/x/node_modules/@anthropic-ai/claude-code/cli.js'])).toBe(
      true
    )
    expect(isClaudeCodeProgram('/opt/bin/openclaude')).toBe(false)
    expect(refusesSystemClaudeProcess('/opt/bin/codex', [], {})).toBe(false)
  })

  it('refuses everything when it cannot tell where the account homes are', () => {
    vi.stubEnv('ORCA_USER_DATA_PATH', '')
    expect(refusesSystemClaudePath(ACCOUNT_HOME)).toBe(true)
  })

  it('stays out of the way of upstream unit tests', () => {
    vi.stubEnv('ORCA_FORK_IDENTITY_IN_TESTS', '')
    expect(refusesSystemClaudeProcess('/usr/local/bin/claude', [], {})).toBe(false)
  })
})
