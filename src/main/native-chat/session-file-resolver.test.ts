import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import type * as NodeOs from 'node:os'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ home: '' }))

vi.mock('node:os', async () => {
  const actual = await vi.importActual<typeof NodeOs>('node:os')
  return { ...actual, homedir: () => state.home }
})

vi.mock('../claude-accounts/profiles/routing/claude-profile-installed-router', () => ({
  claudeProfileHistoryDirs: () => []
}))

const { resolveSessionFilePath } = await import('./session-file-resolver')

async function writeSession(projectsDir: string, sessionId: string): Promise<string> {
  const bucket = join(projectsDir, '-work-repo')
  await mkdir(bucket, { recursive: true })
  const path = join(bucket, `${sessionId}.jsonl`)
  await writeFile(path, '{}\n')
  return path
}

describe('resolveSessionFilePath for OpenClaude', () => {
  let root: string

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'openclaude-resolver-'))
    state.home = join(root, 'home')
    vi.stubEnv('CLAUDE_CONFIG_DIR', join(root, 'claude-config'))
    vi.stubEnv('OPENCLAUDE_CONFIG_DIR', '')
  })

  afterEach(async () => {
    vi.unstubAllEnvs()
    await rm(root, { recursive: true, force: true })
  })

  it('finds sessions under OPENCLAUDE_CONFIG_DIR and the default ~/.openclaude', async () => {
    vi.stubEnv('OPENCLAUDE_CONFIG_DIR', join(root, 'openclaude-config'))
    const configured = await writeSession(join(root, 'openclaude-config', 'projects'), 'live')
    const legacy = await writeSession(join(root, 'home', '.openclaude', 'projects'), 'older')

    await expect(resolveSessionFilePath('openclaude', 'live')).resolves.toBe(configured)
    await expect(resolveSessionFilePath('openclaude', 'older')).resolves.toBe(legacy)
  })

  it('keeps OpenClaude and Claude lookups in their own config homes', async () => {
    const claudeOnly = await writeSession(join(root, 'claude-config', 'projects'), 'claude-id')
    const openClaudeOnly = await writeSession(
      join(root, 'home', '.openclaude', 'projects'),
      'openclaude-id'
    )

    await expect(resolveSessionFilePath('openclaude', 'claude-id')).resolves.toBeNull()
    await expect(resolveSessionFilePath('claude', 'openclaude-id')).resolves.toBeNull()
    await expect(resolveSessionFilePath('claude', 'claude-id')).resolves.toBe(claudeOnly)
    await expect(resolveSessionFilePath('openclaude', 'openclaude-id')).resolves.toBe(
      openClaudeOnly
    )
  })
})
