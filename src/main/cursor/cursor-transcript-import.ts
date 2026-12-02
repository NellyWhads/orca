import { readdir } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { directoryTranscriptImport } from '../native-chat/conversation-adoption/structured-agent-cli-conversations'
import { isTranscriptFile } from '../native-chat/transcript-discovery/transcript-file-presence'

const SESSION_ID = /^[A-Za-z0-9][A-Za-z0-9-]{0,127}$/

/** Cursor's project folder for a cwd: each run of other characters becomes one dash. */
export function cursorProjectFolderName(cwd: string): string {
  return cwd.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}

function transcriptIn(store: string, folder: string, sessionId: string): string {
  return join(store, folder, 'agent-transcripts', sessionId, `${sessionId}.jsonl`)
}

/** Terminal and chat (`cursor-agent acp`) sessions both write
 *  `~/.cursor/projects/<cwd folder>/agent-transcripts/<id>/<id>.jsonl`; a CURSOR_CONFIG_DIR moves
 *  their stores but not these, as Session History also reads them. */
export const CURSOR_TRANSCRIPT_IMPORT = directoryTranscriptImport({
  conversationStore: () => join(homedir(), '.cursor', 'projects'),
  accountHomeCandidates: ({ selectedAccountHomePath }) => [selectedAccountHomePath],
  // The workspace's own folder first; other spellings (a sub-folder, Windows drives) are found by name.
  findTranscript: async ({ providerSessionId, store, workspaceCwd }) => {
    if (!SESSION_ID.test(providerSessionId)) {
      return null
    }
    const own = workspaceCwd ? cursorProjectFolderName(workspaceCwd) : ''
    if (own && (await isTranscriptFile(transcriptIn(store, own, providerSessionId)))) {
      return transcriptIn(store, own, providerSessionId)
    }
    let folders
    try {
      folders = await readdir(store, { withFileTypes: true })
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
        return null
      }
      throw error
    }
    for (const folder of folders) {
      const path = transcriptIn(store, folder.name, providerSessionId)
      if (folder.isDirectory() && folder.name !== own && (await isTranscriptFile(path))) {
        return path
      }
    }
    return null
  }
})
