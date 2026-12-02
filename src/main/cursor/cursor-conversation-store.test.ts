import { mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import SyncDatabase from '../sqlite/sync-database'
import {
  CursorStoreLayoutError,
  copyCursorChatToTerminal,
  copyCursorTerminalChatForAcp,
  cursorChatsFolderName
} from './cursor-conversation-store'

const ID = '80393eca-04fc-4f04-a7c5-1ed88387f002'

let root = ''
let config = ''
let cwd = ''

beforeEach(async () => {
  root = await realpath(await mkdtemp(join(tmpdir(), 'orca-cursor-store-')))
  config = join(root, 'config')
  cwd = join(root, 'ws')
  await mkdir(cwd)
})

afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

// Cursor's store.db holds `blobs` and `meta` tables; the copy must carry their rows.
async function saveStore(folder: string, meta: unknown): Promise<void> {
  await mkdir(folder, { recursive: true })
  const db = new SyncDatabase(join(folder, 'store.db'))
  db.exec('CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT)')
  db.exec("INSERT INTO meta VALUES ('0', 'PELICAN')")
  db.close()
  await writeFile(join(folder, 'meta.json'), JSON.stringify(meta))
}

function storedWord(folder: string): unknown {
  const db = new SyncDatabase(join(folder, 'store.db'), { readonly: true })
  try {
    return db.prepare("SELECT value FROM meta WHERE key = '0'").get()
  } finally {
    db.close()
  }
}

describe('Cursor conversation store copies', () => {
  it("copies a chat into the terminal store under a new id in the cwd's folder", async () => {
    await saveStore(join(config, 'acp-sessions', ID), { schemaVersion: 1, cwd })
    const copyId = await copyCursorChatToTerminal({ configDir: config, sessionId: ID, cwd })
    expect(copyId).not.toBe(ID)
    // cursor-agent 2026.11.22 names chats/ folders by the md5 of the cwd.
    expect(cursorChatsFolderName('/private/tmp/ws2')).toBe('5f671f3a284c05696969f4e2e92195af')
    const copy = join(config, 'chats', cursorChatsFolderName(cwd), copyId)
    expect(storedWord(copy)).toEqual({ value: 'PELICAN' })
    expect(JSON.parse(await readFile(join(copy, 'meta.json'), 'utf8'))).toMatchObject({
      schemaVersion: 1,
      hasConversation: true,
      cwd
    })
  })

  it('copies a terminal chat into the ACP store once, under its own id', async () => {
    await saveStore(join(config, 'chats', 'any-folder', ID), { schemaVersion: 1, cwd })
    await copyCursorTerminalChatForAcp({ configDir: config, sessionId: ID, cwd })
    expect(storedWord(join(config, 'acp-sessions', ID))).toEqual({ value: 'PELICAN' })
    // A chat that already has its session keeps it.
    await copyCursorTerminalChatForAcp({ configDir: config, sessionId: ID, cwd })
    expect(await readdir(join(config, 'acp-sessions'))).toEqual([ID])
  })

  it('refuses a layout it does not know and leaves both stores untouched', async () => {
    await saveStore(join(config, 'chats', 'any-folder', ID), { schemaVersion: 2, cwd })
    await expect(
      copyCursorTerminalChatForAcp({ configDir: config, sessionId: ID, cwd })
    ).rejects.toBeInstanceOf(CursorStoreLayoutError)
    await saveStore(join(config, 'acp-sessions', 'b'), { cwd })
    await expect(
      copyCursorChatToTerminal({ configDir: config, sessionId: 'b', cwd })
    ).rejects.toBeInstanceOf(CursorStoreLayoutError)
    expect(await readdir(join(config, 'acp-sessions'))).toEqual(['b'])
    expect(await readdir(join(config, 'chats'))).toEqual(['any-folder'])
  })
})
