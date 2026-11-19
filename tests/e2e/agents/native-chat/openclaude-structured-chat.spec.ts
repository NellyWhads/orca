// OpenClaude runs through the structured Claude adapter. Only the whole chain shows its first turn's journal
// binding; the child's environment is covered by openclaude-structured-launch-env.test.ts.

import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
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

test.describe('structured OpenClaude chat', () => {
  test.skip(!SUPPORTED, 'the stub wrapper is POSIX-only')

  test('replies to its first message', async ({ orcaPage: page, openClaudeStub }) => {
    const { send, reply } = await openStubChat(page, openClaudeStub.command, 'openclaude')
    await page.keyboard.type('hello')
    await send.click()
    // An OpenClaude chat whose journal never bound held every frame, so this reply never came.
    await expect(reply).toBeVisible({ timeout: 30_000 })
  })
})
