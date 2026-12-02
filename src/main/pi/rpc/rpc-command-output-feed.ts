// Pi resends a running shell call's output as a rolling tail; the live views read it from the session's buffer.

import { CommandOutputBuffer } from '../../native-chat/agent-session-wire/command-output/command-output-buffer'
import type { JsonlRpcRecord } from '../../jsonl-rpc/peer'
import { PI_LIVE_OUTPUT_TOOLS } from '../rpc-agent-definition'
import { piToolResultText } from './rpc-messages'
import { piRpcToolEventSchema } from './rpc-protocol'

const buffers = new WeakMap<object, CommandOutputBuffer>()

/** A session's live command output, keyed by its turns, which see every frame. */
export function piCommandOutput(turns: object): CommandOutputBuffer {
  let buffer = buffers.get(turns)
  if (!buffer) {
    buffer = new CommandOutputBuffer()
    buffers.set(turns, buffer)
  }
  return buffer
}

export function observePiCommandOutput(turns: object, frame: JsonlRpcRecord): void {
  const buffer = piCommandOutput(turns)
  const parsed = piRpcToolEventSchema.safeParse(frame)
  if (!parsed.success || !PI_LIVE_OUTPUT_TOOLS.includes(parsed.data.toolName)) {
    return
  }
  const { type, toolCallId, partialResult } = parsed.data
  if (type === 'tool_execution_start') {
    buffer.start(toolCallId)
  } else if (type === 'tool_execution_end') {
    // The final result adds a truncation notice; the row's result replaces the live view anyway.
    buffer.end(toolCallId)
  } else {
    const text = piToolResultText(partialResult)
    if (text !== null) {
      buffer.replace(toolCallId, text)
    }
  }
}
