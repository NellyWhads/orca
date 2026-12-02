import { describe, expect, it } from 'vitest'
import { decodeCursorTranscriptLine } from './transcript-line-decoders-cursor'

// Lines as cursor-agent 2026.11.22 writes them to agent-transcripts/<id>/<id>.jsonl (paths shortened).
const TRANSCRIPT = [
  '{"role":"user","message":{"content":[{"type":"text","text":"<timestamp>Wednesday, Dec 2, 2026, 10:36 AM (UTC-6)</timestamp>\\n<user_query>\\nRead a.txt, then reply DONE.\\n</user_query>"}]}}',
  '{"role":"assistant","message":{"content":[{"type":"tool_use","name":"ReadFile","input":{"path":"/ws/a.txt"}}]}}',
  '{"role":"assistant","message":{"content":[{"type":"text","text":"DONE"}]}}',
  '{"type":"turn_ended","status":"success"}'
]

describe('decodeCursorTranscriptLine', () => {
  it('keeps the query and reply text, named by line number', () => {
    expect(
      TRANSCRIPT.map((line, index) => decodeCursorTranscriptLine(line, index + 1)).filter(Boolean)
    ).toEqual([
      {
        recordId: 'line-1',
        message: {
          id: 'line-1',
          role: 'user',
          blocks: [{ type: 'text', text: 'Read a.txt, then reply DONE.' }],
          timestamp: null,
          source: 'transcript'
        }
      },
      {
        recordId: 'line-3',
        message: {
          id: 'line-3',
          role: 'assistant',
          blocks: [{ type: 'text', text: 'DONE' }],
          timestamp: null,
          source: 'transcript'
        }
      }
    ])
  })
})
