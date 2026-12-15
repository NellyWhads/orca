import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { ElectronApplication, Page } from '@stablyai/playwright-test'
import { test as base } from '../../desktop/electron-fixtures/orca-app'
import { expect } from '@stablyai/playwright-test'
import { waitForActiveWorktree, waitForSessionReady } from '../../desktop/renderer-probes/store'
import { buildFakeAgentCommandOverride } from './fake-agent-command-override'
import { resolveCliCommand } from '../../../../src/shared/shell/command-resolution/node-cli-command-resolution'

// Skip Windows until the POSIX stub wrapper has a verified .cmd equivalent.
export const SUPPORTED = process.platform !== 'win32'
const STUB_SCRIPT = path.join(
  process.cwd(),
  'tests',
  'e2e',
  'fixtures',
  'structured-claude-stub.cjs'
)

const SYSTEM_DIRS = ['/usr/bin', '/bin', '/usr/sbin', '/sbin']

export type ClaudeStub = {
  command: string
  launchLog: string
  /** Each user message the stub was sent, one JSON line per turn. */
  inputLog: string
}

/** Dirs a login shell puts ahead of the launch PATH on macOS (path_helper). */
function macLoginShellPathDirs(): string[] {
  if (process.platform !== 'darwin') {
    return []
  }
  const files = [
    '/etc/paths',
    ...(existsSync('/etc/paths.d') ? readdirSync('/etc/paths.d') : []).map((name) =>
      path.join('/etc/paths.d', name)
    )
  ]
  return files.flatMap((file) => readFileSync(file, 'utf8').split('\n').filter(Boolean))
}

/** Writes the stub CLI into `dir` as `name`; null when a system-wide one would shadow it on PATH. */
export function writeClaudeStub(
  dir: string,
  name: 'claude' | 'openclaude' = 'claude'
): ClaudeStub | null {
  const command = path.join(dir, name)
  const launchLog = path.join(dir, 'launches.jsonl')
  const inputLog = path.join(dir, 'launches-inputs.jsonl')
  const emptyHome = path.join(dir, 'empty-home')
  mkdirSync(emptyHome)
  // Refuse launch if login-shell PATH or fallback install dirs could select real Claude before the stub.
  const shadowing = resolveCliCommand(name, {
    pathEnv: [...SYSTEM_DIRS, ...macLoginShellPathDirs()].join(path.delimiter),
    homePath: emptyHome
  })
  if (path.isAbsolute(shadowing)) {
    return null
  }
  const quote = (value: string): string => `'${value.replaceAll("'", `'\\''`)}'`
  writeFileSync(
    command,
    `#!/bin/sh\nexec ${quote(process.execPath)} ${quote(STUB_SCRIPT)} ${quote(launchLog)} "$@"\n`
  )
  chmodSync(command, 0o755)
  return { command, launchLog, inputLog }
}

/** Only the stub's directory and the system tool dirs: no user bin, Homebrew or npm prefix. */
export function claudeStubPath(stub: ClaudeStub): string {
  return [path.dirname(stub.command), ...SYSTEM_DIRS].join(path.delimiter)
}

export const test = base.extend<{ claudeStub: ClaudeStub }>({
  // oxlint-disable-next-line no-empty-pattern -- Playwright fixture callbacks require object destructuring here.
  claudeStub: async ({}, provideFixture, testInfo) => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'orca-e2e-structured-claude-'))
    const stub = writeClaudeStub(dir)
    if (!stub) {
      rmSync(dir, { recursive: true, force: true })
      testInfo.skip(true, 'a system-wide claude would shadow the stub')
      return
    }
    await provideFixture(stub)
    rmSync(dir, { recursive: true, force: true })
  },
  launchEnv: async ({ claudeStub }, provideFixture) => {
    await provideFixture({ PATH: claudeStubPath(claudeStub) })
  }
})

/** This build runs Claude only on an account added in Settings; adds and selects a stub one. */
export async function addStubClaudeAccount(electronApp: ElectronApplication, page: Page) {
  await waitForSessionReady(page)
  const userData = await electronApp.evaluate(({ app }) => app.getPath('userData'))
  const id = '33333333-3333-4333-8333-333333333333'
  const home = path.join(userData, 'claude-profiles', id, 'home')
  mkdirSync(home, { recursive: true })
  const email = 'stub@example.test'
  writeFileSync(
    path.join(home, '.claude.json'),
    JSON.stringify({ oauthAccount: { emailAddress: email } })
  )
  // A placeholder login: the stub CLI never sends it anywhere.
  writeFileSync(
    path.join(home, '.credentials.json'),
    JSON.stringify({ claudeAiOauth: { accessToken: 'stub-token', refreshToken: 'stub-refresh' } })
  )
  await page.evaluate(
    async (account) => {
      await window.__store?.getState().updateSettings({ claudeManagedAccounts: [account] })
      await window.api.runtime.call({
        method: 'accounts.selectClaude',
        params: { accountId: account.id }
      })
    },
    {
      id,
      email,
      managedAuthPath: home,
      managedAuthRuntime: 'host' as const,
      authMethod: 'subscription-oauth' as const,
      createdAt: 1,
      updatedAt: 1,
      lastAuthenticatedAt: 1
    }
  )
}

/** Open a chat tab driven by the stub CLI and focus its composer. */
export async function openStubChat(
  page: Page,
  claudeCommand: string,
  agent: 'claude' | 'openclaude' = 'claude'
) {
  await waitForSessionReady(page)
  const worktreeId = await waitForActiveWorktree(page)
  await page.evaluate(
    async ({ command, agent }) => {
      await window.__store?.getState().updateSettings({
        nativeChatProviders: { claude: true, codex: true, [agent]: true },
        defaultTuiAgent: agent,
        agentCmdOverrides: { [agent]: command }
      })
    },
    { command: buildFakeAgentCommandOverride(claudeCommand), agent }
  )
  const chatSessionIds = () =>
    page.evaluate(
      (worktreeId) =>
        (window.__store?.getState().unifiedTabsByWorktree[worktreeId] ?? [])
          .filter((tab) => tab.contentType === 'agent-session')
          .map((tab) => tab.entityId),
      worktreeId
    )
  const before = new Set(await chatSessionIds())
  // As a person opens one: a chat created on the host without a person gets no tab.
  await page.getByRole('button', { name: 'New tab', exact: true }).last().click({ force: true })
  const item = page
    .getByRole('menuitem', {
      name: agent === 'openclaude' ? /^OpenClaude(?:\s|$)/i : /^Claude(?:\s|$)/i
    })
    .first()
  await expect(item).toBeVisible({ timeout: 30_000 })
  await item.click({ force: true })
  const readSessionId = async () => (await chatSessionIds()).find((id) => !before.has(id))
  await expect.poll(readSessionId, { timeout: 30_000 }).toBeTruthy()
  const sessionId = (await readSessionId())!
  const tabId = await page.evaluate(
    ({ worktreeId, sessionId }) =>
      window.__store
        ?.getState()
        .unifiedTabsByWorktree[worktreeId]?.find((tab) => tab.entityId === sessionId)?.id,
    { worktreeId, sessionId }
  )
  const tab = page.locator(`[data-testid="sortable-tab"][data-tab-id="${tabId}"]`)
  await tab.click()
  const chat = page.locator('[data-native-chat-root="true"]')
  const composer = chat.getByRole('textbox')
  await composer.click()
  return {
    sessionId,
    tab,
    composer,
    send: chat.getByRole('button', { name: 'Send', exact: true }),
    stop: chat.getByRole('button', { name: 'Stop the agent' }),
    reply: chat.getByText('Stub reply.')
  }
}
