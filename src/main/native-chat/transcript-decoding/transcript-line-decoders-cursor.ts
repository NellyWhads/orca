import type { NativeChatMessage } from '../../../shared/native-chat/native-chat-types'
import { parseJsonObject } from '../../ai-vault/parsing/session-json-object'
import { asRecord } from '../../ai-vault/parsing/session-record-fields'

const USER_QUERY = /<user_query>\n?([\s\S]*?)\n?<\/user_query>/

function textParts(content: unknown): string[] {
  return Array.isArray(content)
    ? content.flatMap((part) => {
        const record = asRecord(part)
        return record?.type === 'text' && typeof record.text === 'string' ? [record.text] : []
      })
    : []
}

/** One line of a Cursor agent transcript as chat history: the person's query and the model's
 *  reply text. Records carry no ids, so the line number names each; tool runs (whose results
 *  Cursor does not save here) stay in Cursor's own conversation, which the chat resumes. */
export function decodeCursorTranscriptLine(
  line: string,
  lineNumber: number
): { recordId: string; message: NativeChatMessage } | null {
  const record = parseJsonObject(line)
  const role = record?.role
  if (role !== 'user' && role !== 'assistant') {
    return null
  }
  const parts = textParts(asRecord(record?.message)?.content)
  const text = (
    role === 'user'
      ? parts.map((part) => USER_QUERY.exec(part)?.[1] ?? part).join('\n')
      : parts.join('\n')
  ).trim()
  if (!text) {
    return null
  }
  const id = `line-${lineNumber}`
  return {
    recordId: id,
    message: { id, role, blocks: [{ type: 'text', text }], timestamp: null, source: 'transcript' }
  }
}
