import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { scanAiVaultSessions } from '../../session-scanner'
import { resetSessionParseCacheForTests } from '../../parse-cache/session-parse-cache-store'
import {
  isolatedScanRoots,
  writeJsonlFile
} from '../../scanner-fixtures/session-scanner-test-fixtures'

const roots: string[] = []
afterEach(async () => {
  resetSessionParseCacheForTests()
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })))
})

// Record shapes as OpenClaude 0.31.0 writes them: Claude Code's, plus a leading `mode` record.
function turn(sessionId: string, prompt: string, reply: string): unknown[] {
  const base = { sessionId, cwd: '/work/repo', version: '0.31.0', isSidechain: false }
  return [
    { type: 'mode', mode: 'normal', sessionId },
    {
      ...base,
      type: 'user',
      uuid: 'u1',
      parentUuid: null,
      timestamp: '2026-11-11T09:40:00.000Z',
      message: { role: 'user', content: prompt }
    },
    {
      ...base,
      type: 'assistant',
      uuid: 'a1',
      parentUuid: 'u1',
      timestamp: '2026-11-11T09:40:05.000Z',
      message: { role: 'assistant', model: 'stub-model', content: [{ type: 'text', text: reply }] }
    }
  ]
}

it('lists OpenClaude sessions as OpenClaude and resumes them with openclaude', async () => {
  const root = await mkdtemp(join(tmpdir(), 'openclaude-history-'))
  roots.push(root)
  const scanRoots = isolatedScanRoots(root)
  await writeJsonlFile(
    join(scanRoots.openClaudeProjectsDir, '-work-repo', 'oc-session.jsonl'),
    turn('oc-session', 'openclaude prompt', 'openclaude reply')
  )
  // Its sub-agent transcript is counted and listed under it, tagged OpenClaude.
  await writeJsonlFile(
    join(
      scanRoots.openClaudeProjectsDir,
      '-work-repo',
      'oc-session',
      'subagents',
      'agent-a1.jsonl'
    ),
    turn('oc-session', 'subagent prompt', 'subagent reply')
  )
  await writeJsonlFile(
    join(scanRoots.claudeProjectsDir, '-work-repo', 'claude-session.jsonl'),
    turn('claude-session', 'claude prompt', 'claude reply')
  )

  const { sessions } = await scanAiVaultSessions({ ...scanRoots, platform: 'darwin', limit: 20 })

  const openClaude = sessions.find((session) => session.sessionId === 'oc-session')
  expect(openClaude).toMatchObject({
    agent: 'openclaude',
    cwd: '/work/repo',
    subagentTranscriptCount: 1
  })
  expect(openClaude?.resumeCommand).toContain("openclaude --resume 'oc-session'")
  expect(openClaude?.previewMessages.at(-1)?.text).toBe('openclaude reply')
  const claude = sessions.find((session) => session.sessionId === 'claude-session')
  expect(claude?.agent).toBe('claude')
  expect(claude?.resumeCommand).toContain("claude --resume 'claude-session'")
})
