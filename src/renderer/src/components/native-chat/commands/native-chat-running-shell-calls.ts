import {
  isToolCallBlock,
  isToolResultBlock,
  type NativeChatBlock,
  type NativeChatToolCallBlock
} from '../../../../../shared/native-chat/native-chat-types'
import type { AgentSessionLiveCommandOutput } from '../../../../../shared/agent-session/capabilities/agent-session-capabilities'

/** A shell call still running: its lifecycle says so and no result answers it (a restored, abandoned
 *  call has neither). An agent whose running rows save a preview of their output still runs. */
export function isRunningShellCall(
  block: NativeChatBlock,
  answered: boolean,
  live: AgentSessionLiveCommandOutput | undefined
): block is NativeChatToolCallBlock & { callId: string } {
  return (
    live !== undefined &&
    isToolCallBlock(block) &&
    live.tools.includes(block.name) &&
    block.callId !== undefined &&
    block.state === 'running' &&
    (!answered || live.runningOutputIsPreview === true)
  )
}

/** A run's running shell calls, for the tails a collapsed run still shows. */
export function runningShellCalls(
  blocks: readonly NativeChatBlock[],
  live: AgentSessionLiveCommandOutput | undefined
): (NativeChatToolCallBlock & { callId: string })[] {
  if (!live) {
    return []
  }
  const answered = new Set(
    blocks.flatMap((block) => (isToolResultBlock(block) && block.callId ? [block.callId] : []))
  )
  return blocks.filter(
    (block): block is NativeChatToolCallBlock & { callId: string } =>
      isToolCallBlock(block) && isRunningShellCall(block, answered.has(block.callId ?? ''), live)
  )
}

/** The words a tail is named by: the command itself, else the tool's name. */
export function nativeChatShellCommandLabel(call: NativeChatToolCallBlock): string {
  const input = call.input
  const command =
    typeof input === 'object' && input !== null && 'command' in input ? input.command : undefined
  return typeof command === 'string' && command.trim() ? command.trim() : call.name
}
