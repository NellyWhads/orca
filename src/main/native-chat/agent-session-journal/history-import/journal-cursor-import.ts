import { basename } from 'node:path'
import { decodeCursorTranscriptLine } from '../../transcript-decoding/transcript-line-decoders-cursor'
import type { JournalPayloadLimits } from '../item-lifecycle/journal-payload-bounds'
import {
  prepareRecordIdTranscriptImport,
  type RecordIdImportResult
} from './journal-record-id-import'

/** A Cursor session's newest words from `agent-transcripts/<id>/<id>.jsonl`; Cursor only appends
 *  to it, so line numbers are the journal's record ids. */
export async function prepareCursorImport(
  sessionId: string,
  options: { filePath?: string; signal?: AbortSignal },
  limits: JournalPayloadLimits,
  retainedBytes: number
): Promise<RecordIdImportResult> {
  if (!options.filePath) {
    return { ok: false, error: `No transcript found for cursor session ${sessionId}` }
  }
  if (basename(options.filePath) !== `${sessionId}.jsonl`) {
    return {
      ok: false,
      error: 'The saved conversation does not match the requested provider identity.'
    }
  }
  let lineNumber = 0
  return prepareRecordIdTranscriptImport({
    agent: 'cursor',
    sessionId,
    filePath: options.filePath,
    decode: (line) => decodeCursorTranscriptLine(line, ++lineNumber),
    signal: options.signal,
    limits,
    retainedBytes
  })
}
