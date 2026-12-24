// Pi resends a running shell call's output as a rolling tail; the live views read it from the session's buffer.

import {
  bufferedCommandOutputs,
  CommandOutputBuffer
} from '../../native-chat/agent-session-wire/command-output/command-output-buffer'
import type { StructuredAgentSessionCommandOutputs } from '../../native-chat/agent-session-wire/providers/structured-agent-session-adapter-stop'
import { PI_LIVE_OUTPUT_TOOLS } from '../rpc-agent-definition'
import { piToolResultText } from './rpc-messages'
import type { PiRpcToolEvent } from './rpc-protocol'

const buffers = new WeakMap<object, CommandOutputBuffer>()

/** A session's live command output, keyed by its message translator, which sees every tool frame. */
export function piCommandOutput(owner: object): CommandOutputBuffer {
  let buffer = buffers.get(owner)
  if (!buffer) {
    buffer = new CommandOutputBuffer()
    buffers.set(owner, buffer)
  }
  return buffer
}

/** Each live session's command output, read through its turns. */
export function piCommandOutputs(
  ownerOf: (sessionId: string) => object | undefined
): StructuredAgentSessionCommandOutputs {
  return bufferedCommandOutputs((id) => {
    const owner = ownerOf(id)
    return owner && piCommandOutput(owner)
  })
}

export function observePiCommandOutput(owner: object, event: PiRpcToolEvent): void {
  if (!PI_LIVE_OUTPUT_TOOLS.includes(event.toolName)) {
    return
  }
  const buffer = piCommandOutput(owner)
  const { type, toolCallId, partialResult } = event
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
