import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { CURSOR_TRANSCRIPT_IMPORT, cursorProjectFolderName } from './cursor-transcript-import'

const ID = 'df747d54-f2fa-4382-a534-62ba0e8e65e9'

let store = ''

beforeEach(async () => {
  store = join(await realpath(await mkdtemp(join(tmpdir(), 'orca-cursor-import-'))), 'projects')
})

afterEach(async () => {
  await rm(join(store, '..'), { recursive: true, force: true })
})

async function saveTranscript(folder: string): Promise<string> {
  const dir = join(store, folder, 'agent-transcripts', ID)
  await mkdir(dir, { recursive: true })
  await writeFile(join(dir, `${ID}.jsonl`), '{}\n')
  return join(dir, `${ID}.jsonl`)
}

describe('CURSOR_TRANSCRIPT_IMPORT', () => {
  it('names project folders as cursor-agent 2026.11.22 does', () => {
    expect(cursorProjectFolderName('/private/tmp/claude-502/-Users-me/scratchpad/ws3.x_y')).toBe(
      'private-tmp-claude-502-Users-me-scratchpad-ws3-x-y'
    )
  })

  it("finds a session in the workspace's folder, then in any other", async () => {
    const own = await saveTranscript(cursorProjectFolderName('/work/repo'))
    const find = (workspaceCwd: string) =>
      CURSOR_TRANSCRIPT_IMPORT.findTranscript({
        providerSessionId: ID,
        store,
        launchEnv: {},
        workspaceCwd
      })
    expect(await find('/work/repo')).toBe(own)
    expect(await find('/elsewhere')).toBe(own)
    expect(
      await CURSOR_TRANSCRIPT_IMPORT.findTranscript({
        providerSessionId: '../escape',
        store,
        launchEnv: {},
        workspaceCwd: '/work/repo'
      })
    ).toBeNull()
  })
})
