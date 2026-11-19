import { createInterface } from 'node:readline'
import type { AiVaultSession } from '../../../../shared/ai-vault/contracts/ai-vault-types'
import { openTranscriptReadStream } from '../../../native-chat/transcript-filesystem/wsl-transcript-fs-access'
import { accumulatorSessionIdentity } from '../../parsing/session-scanner-accumulator'
import {
  cloneClaudeSessionParseState,
  consumeClaudeSessionLine,
  createClaudeSessionParseState,
  finalizeClaudeSessionParseState,
  type ClaudeSessionParseState
} from '../claude/session-scanner-primary-parsers'
import type { FileWithMtime, ResumableSessionParseState } from '../../session-scanner-types'
import type { TranscriptMessageSink } from '../../transcripts/session-transcript-consumers'

// OpenClaude 0.31 writes Claude Code's transcript records unchanged; only the owning agent differs.
function createOpenClaudeState(
  file: FileWithMtime,
  messages?: TranscriptMessageSink
): ClaudeSessionParseState {
  const state = createClaudeSessionParseState(file, messages)
  state.accumulator.agent = 'openclaude'
  return state
}

// History cannot list OpenClaude sub-agents yet, so a count would open onto an empty section.
async function finalizeOpenClaudeSession(
  state: ClaudeSessionParseState,
  platform: NodeJS.Platform,
  options?: Parameters<typeof finalizeClaudeSessionParseState>[2]
): Promise<AiVaultSession | null> {
  const session = await finalizeClaudeSessionParseState(state, platform, options)
  return session && { ...session, subagentTranscriptCount: 0 }
}

function resumeState(state: ClaudeSessionParseState): ResumableSessionParseState {
  return {
    consumeLine: (line) => consumeClaudeSessionLine(state, line),
    identity: () => accumulatorSessionIdentity(state.accumulator),
    clone: () => resumeState(cloneClaudeSessionParseState(state)),
    touchFile: (file) => {
      state.accumulator.modifiedAt = file.modifiedAt
    },
    finalize: (platform, options) => finalizeOpenClaudeSession(state, platform, options)
  }
}

export function createOpenClaudeSessionResumeState(
  file: FileWithMtime,
  messages?: TranscriptMessageSink
): ResumableSessionParseState {
  return resumeState(createOpenClaudeState(file, messages))
}

export async function parseOpenClaudeSessionFile(
  file: FileWithMtime,
  platform: NodeJS.Platform = process.platform,
  messages?: TranscriptMessageSink
): Promise<AiVaultSession | null> {
  const stream = openTranscriptReadStream(file.path, { encoding: 'utf-8' }, 'scan')
  const lines = createInterface({ input: stream, crlfDelay: Infinity })
  try {
    const state = createOpenClaudeState(file, messages)
    for await (const line of lines) {
      consumeClaudeSessionLine(state, line)
    }
    return await finalizeOpenClaudeSession(state, platform)
  } finally {
    lines.close()
    stream.destroy()
  }
}
