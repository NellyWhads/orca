// OpenClaude runs through the structured Claude adapter: its chat must reach the openclaude program
// with OpenClaude's own config home and none of Claude's account wiring.

import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { expect } from '@stablyai/playwright-test'
import { test as base } from '../../desktop/electron-fixtures/orca-app'
import {
  SUPPORTED,
  claudeStubPath,
  openStubChat,
  writeClaudeStub,
  type ClaudeStub
} from '../session-fixtures/structured-claude-stub'

type OpenClaudeStub = ClaudeStub & { configHome: string }

const test = base.extend<{ openClaudeStub: OpenClaudeStub }>({
  // oxlint-disable-next-line no-empty-pattern -- Playwright fixture callbacks require object destructuring here.
  openClaudeStub: async ({}, provideFixture, testInfo) => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'orca-e2e-structured-openclaude-'))
    const stub = writeClaudeStub(dir, 'openclaude')
    if (!stub) {
      rmSync(dir, { recursive: true, force: true })
      testInfo.skip(true, 'a system-wide openclaude would shadow the stub')
      return
    }
    const configHome = path.join(dir, 'openclaude-config')
    mkdirSync(configHome)
    await provideFixture({ ...stub, configHome })
    rmSync(dir, { recursive: true, force: true })
  },
  launchEnv: async ({ openClaudeStub }, provideFixture) => {
    await provideFixture({
      PATH: claudeStubPath(openClaudeStub),
      OPENCLAUDE_CONFIG_DIR: openClaudeStub.configHome
    })
  }
})

function ranOutputs(stub: ClaudeStub): string[] {
  return readFileSync(stub.launchLog, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line): unknown => JSON.parse(line))
    .flatMap((entry) =>
      typeof entry === 'object' && entry !== null && 'ran' in entry
        ? [String('output' in entry ? entry.output : '')]
        : []
    )
}

test.describe('structured OpenClaude chat', () => {
  test.skip(!SUPPORTED, 'the stub wrapper is POSIX-only')

  test('runs openclaude with its own config home and no Claude account', async ({
    orcaPage: page,
    openClaudeStub
  }) => {
    const { send, reply } = await openStubChat(page, openClaudeStub.command, 'openclaude')
    // The stub runs `run:` lines in the environment the chat's provider process was given.
    await page.keyboard.type(
      "run: env | grep -E '^(OPENCLAUDE_CONFIG_DIR|CLAUDE_CONFIG_DIR|ORCA_CLAUDE_)' || true"
    )
    await send.click()
    // An OpenClaude chat whose journal never bound held every frame, so this reply never came.
    await expect(reply).toBeVisible({ timeout: 30_000 })

    const [env] = ranOutputs(openClaudeStub)
    expect(env).toContain(`OPENCLAUDE_CONFIG_DIR=${openClaudeStub.configHome}`)
    expect(env).not.toMatch(/^(CLAUDE_CONFIG_DIR|ORCA_CLAUDE_)/m)
  })
})
