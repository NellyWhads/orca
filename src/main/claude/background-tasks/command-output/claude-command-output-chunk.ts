import { open } from 'node:fs/promises'
import { constants } from 'node:fs'
import type { ClaudeTaskOutputFile } from './claude-command-output-paths'
import {
  commandOutputReadWindow,
  decodeCommandOutputBytes,
  type CommandOutputChunk
} from '../../../native-chat/agent-session-wire/command-output/command-output-window'

/** Null when the file is missing or unreadable; `replaced` when its name now holds another file. */
export async function readClaudeCommandOutputChunk(
  file: ClaudeTaskOutputFile,
  offset: number
): Promise<CommandOutputChunk | 'replaced' | null> {
  let handle
  try {
    // O_NOFOLLOW refuses a swapped-in link and O_NONBLOCK a swapped-in FIFO; the identity check does the rest.
    handle = await open(
      file.path,
      constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0)
    )
  } catch {
    return null
  }
  try {
    const stats = await handle.stat()
    if (!stats.isFile() || stats.nlink !== 1 || stats.dev !== file.dev || stats.ino !== file.ino) {
      return 'replaced'
    }
    const window = commandOutputReadWindow(stats.size, offset)
    const buffer = Buffer.alloc(Math.max(0, window.length))
    const { bytesRead } =
      window.length > 0
        ? await handle.read(buffer, 0, window.length, window.start)
        : { bytesRead: 0 }
    return decodeCommandOutputBytes(buffer.subarray(0, bytesRead), window, stats.size)
  } catch {
    return null
  } finally {
    await handle.close().catch(() => {})
  }
}
