// cursor-agent keeps terminal chats in chats/<md5(cwd)>/<id>/ and `cursor-agent acp` chats in
// acp-sessions/<id>/; neither opens the other's, but both hold the same store.db. Orca copies a
// conversation across so a chat can continue in a terminal and the reverse. The layout is
// Cursor's own and undocumented, so any meta.json Orca does not know stops the copy.

import { createHash, randomUUID } from 'node:crypto'
import {
  copyFile,
  mkdir,
  readdir,
  readFile,
  realpath,
  rename,
  rm,
  stat,
  writeFile
} from 'node:fs/promises'
import { join } from 'node:path'
import { asRecord } from '../ai-vault/parsing/session-record-fields'
import { AgentCliStoreLayoutError } from '../acp/conversation-copy/acp-cli-conversation-copy'

const STORE_FILE = 'store.db'
const META_FILE = 'meta.json'
const KNOWN_SCHEMA_VERSION = 1
const SESSION_ID = /^[A-Za-z0-9][A-Za-z0-9-]{0,127}$/

export class CursorStoreLayoutError extends AgentCliStoreLayoutError {}

function layoutError(detail: string): CursorStoreLayoutError {
  return new CursorStoreLayoutError(
    `Orca can't move this Cursor conversation between the terminal and chat: ${detail}. ` +
      'Your Cursor version may have changed how it saves conversations.'
  )
}

/** The folder cursor-agent keeps a cwd's terminal chats in. */
export function cursorChatsFolderName(cwd: string): string {
  return createHash('md5').update(cwd).digest('hex')
}

async function assertKnownLayout(folder: string): Promise<void> {
  let meta: Record<string, unknown> | null
  try {
    meta = asRecord(JSON.parse(await readFile(join(folder, META_FILE), 'utf8')))
  } catch {
    throw layoutError('its meta.json is missing or unreadable')
  }
  if (meta?.schemaVersion !== KNOWN_SCHEMA_VERSION) {
    throw layoutError(`it is saved as schemaVersion ${JSON.stringify(meta?.schemaVersion)}, not 1`)
  }
}

async function isFile(path: string): Promise<boolean> {
  return (await stat(path).catch(() => null))?.isFile() ?? false
}

/** Copies the database with its write-ahead log, which SQLite replays when Cursor opens the copy.
 *  Only a conversation no agent is writing is copied: an idle chat, or a terminal that has exited.
 *  The log goes first, so a checkpoint between the two copies only repeats pages it already holds. */
async function copyStore(from: string, to: string, meta: Record<string, unknown>): Promise<void> {
  if (!(await isFile(join(from, STORE_FILE)))) {
    throw layoutError('its store.db is missing')
  }
  await mkdir(to, { recursive: true, mode: 0o700 })
  const wal = `${STORE_FILE}-wal`
  if (await isFile(join(from, wal))) {
    await copyFile(join(from, wal), join(to, wal))
  }
  await copyFile(join(from, STORE_FILE), join(to, STORE_FILE))
  await writeFile(join(to, META_FILE), JSON.stringify(meta), { mode: 0o600 })
}

/** Writes into a private sibling and renames it in, so Cursor never sees half a conversation. */
async function publishCopy(
  parent: string,
  name: string,
  write: (folder: string) => Promise<void>
): Promise<void> {
  await mkdir(parent, { recursive: true, mode: 0o700 })
  const staging = join(parent, `.orca-copy-${randomUUID()}`)
  try {
    await write(staging)
    await rename(staging, join(parent, name))
  } finally {
    await rm(staging, { recursive: true, force: true })
  }
}

/** Copies a chat's conversation to a new terminal chat in `cwd` and returns its id. */
export async function copyCursorChatToTerminal(input: {
  configDir: string
  sessionId: string
  cwd: string
}): Promise<string> {
  if (!SESSION_ID.test(input.sessionId)) {
    throw new Error('This chat has no saved conversation to copy.')
  }
  const source = join(input.configDir, 'acp-sessions', input.sessionId)
  await assertKnownLayout(source)
  // cursor-agent names the folder after the cwd it sees, which has symlinks resolved.
  const cwd = await realpath(input.cwd)
  const copyId = randomUUID()
  const now = Date.now()
  await publishCopy(join(input.configDir, 'chats', cursorChatsFolderName(cwd)), copyId, (to) =>
    copyStore(source, to, {
      schemaVersion: KNOWN_SCHEMA_VERSION,
      createdAtMs: now,
      hasConversation: true,
      updatedAtMs: now,
      cwd
    })
  )
  return copyId
}

async function findTerminalChat(configDir: string, sessionId: string): Promise<string | null> {
  const chats = join(configDir, 'chats')
  let folders
  try {
    folders = await readdir(chats, { withFileTypes: true })
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return null
    }
    throw error
  }
  for (const folder of folders) {
    const chat = join(chats, folder.name, sessionId)
    if (folder.isDirectory() && (await stat(chat).catch(() => null))?.isDirectory()) {
      return chat
    }
  }
  return null
}

/** Gives `cursor-agent acp` a terminal conversation it can load under the same id. A chat that
 *  already has one keeps it; a conversation the terminal never saved is left to the load. */
export async function copyCursorTerminalChatForAcp(input: {
  configDir: string
  sessionId: string
  cwd: string
}): Promise<void> {
  if (!SESSION_ID.test(input.sessionId)) {
    return
  }
  const sessions = join(input.configDir, 'acp-sessions')
  if (await isFile(join(sessions, input.sessionId, STORE_FILE))) {
    return
  }
  const source = await findTerminalChat(input.configDir, input.sessionId)
  if (!source) {
    return
  }
  await assertKnownLayout(source)
  await publishCopy(sessions, input.sessionId, (to) =>
    copyStore(source, to, { schemaVersion: KNOWN_SCHEMA_VERSION, cwd: input.cwd })
  )
}
