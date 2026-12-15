import { describe, expect, it, vi } from 'vitest'
import { LOCAL_EXECUTION_HOST_ID } from '../../../shared/execution-host/execution-host'
import { buildClaudeChildProcessEnv } from '../../claude/child-process/claude-child-process-environment'
import { claudeFamilyConnectionEnv } from '../../claude/structured/claude-family-profile'
import { agentSessionRecordFixture } from '../../native-chat/testing/agent-session-record-test-fixture'
import { createClaudeStructuredLaunchResolver } from '../../runtime/agent-session/launch/structured-agent-launch-composition.test-support'
import { OPENCLAUDE_FAMILY_PROFILE } from './openclaude-family-profile'

// A selected Claude account whose launch would pin its own config dir and pointer variables.
vi.mock('../../claude-accounts/profiles/routing/claude-profile-installed-router', () => ({
  getClaudeProfileRouter: () => ({
    prepareLaunch: async () => ({
      configDir: '/claude/accounts/work',
      runtime: 'host',
      wslDistro: null,
      wslLinuxConfigDir: null,
      envPatch: {
        ORCA_CLAUDE_PROFILE_POINTER: '/claude/accounts/work/pointer',
        ORCA_CLAUDE_INJECTED_CONFIG_DIR: '/claude/accounts/work',
        CLAUDE_CONFIG_DIR: '/claude/accounts/work'
      },
      provenance: 'profile:work'
    }),
    systemDefaultHome: () => '/home/.claude',
    accountHomes: () => ['/claude/accounts/work']
  }),
  claudeProfileHistoryDirs: () => []
}))

const CLAUDE_ACCOUNT_KEYS = [
  'CLAUDE_CONFIG_DIR',
  'ORCA_CLAUDE_PROFILE_POINTER',
  'ORCA_CLAUDE_INJECTED_CONFIG_DIR',
  'ORCA_CLAUDE_USER_CONFIG_DIR',
  'ORCA_CLAUDE_CONFIG_DIR',
  'ORCA_CLAUDE_AGENT_VIEW_PLUGIN_DIR',
  'ORCA_CLAUDE_AGENT_STATUS_SETTINGS'
]

describe('an OpenClaude structured launch', () => {
  it('runs with its own config home and none of Claude’s account wiring', async () => {
    const record = agentSessionRecordFixture({
      sessionId: 'oc-chat',
      provider: 'openclaude',
      accountHome: { variable: 'OPENCLAUDE_CONFIG_DIR', path: '/oc/config' }
    })
    const launch = await createClaudeStructuredLaunchResolver({
      profile: OPENCLAUDE_FAMILY_PROFILE,
      store: { getRecord: () => record, pinLaunchDirectory: vi.fn() },
      resolveCommand: () => ({ command: '/usr/local/bin/openclaude', prefixArgs: [] }),
      resolveAuthPolicy: () => ({ account: 'system' }),
      resolveLaunchArgs: () => [],
      hasTranscript: async () => false,
      // The shell Orca captured: a Claude account pin and Orca's account variables included.
      resolveInheritedEnv: async () => ({
        PATH: '/usr/bin',
        CLAUDE_CONFIG_DIR: '/claude/accounts/work',
        ORCA_CLAUDE_USER_CONFIG_DIR: '/home/.claude',
        ORCA_CLAUDE_CONFIG_DIR: '/home/.claude',
        ORCA_CLAUDE_AGENT_VIEW_PLUGIN_DIR: '/app/agent-view',
        ORCA_CLAUDE_AGENT_STATUS_SETTINGS: '/app/status-settings.json',
        OPENCLAUDE_CONFIG_DIR: '/oc/config',
        OPENAI_BASE_URL: 'http://127.0.0.1:1/v1'
      })
    })({
      identity: {
        sessionId: 'oc-chat',
        workspaceId: 'workspace-1',
        hostId: LOCAL_EXECUTION_HOST_ID,
        agent: 'openclaude',
        providerHandle: null
      }
    })

    // What the acquisition hands the connection, merged as the connection merges it.
    const { env, finalizeEnv } = claudeFamilyConnectionEnv(
      { profile: OPENCLAUDE_FAMILY_PROFILE },
      launch
    )
    const merged = buildClaudeChildProcessEnv(env, {
      inheritedEnv: {},
      envToDelete: launch.envToDelete
    })
    const child = finalizeEnv ? await finalizeEnv(merged) : merged

    expect(launch.claudeConfigDir).toBe('/oc/config')
    for (const key of CLAUDE_ACCOUNT_KEYS) {
      expect(child).not.toHaveProperty(key)
    }
    expect(child.OPENCLAUDE_CONFIG_DIR).toBe('/oc/config')
    expect(child.OPENAI_BASE_URL).toBe('http://127.0.0.1:1/v1')
  })
})
