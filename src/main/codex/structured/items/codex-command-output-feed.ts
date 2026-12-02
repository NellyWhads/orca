// Codex streams each command's output as deltas on its item; the live views read them from the session's buffer.

import {
  bufferedCommandOutputs,
  CommandOutputBuffer
} from '../../../native-chat/agent-session-wire/command-output/command-output-buffer'
import { codexCommandTaskId } from '../background-work/codex-background-command-tracker'
import {
  readCodexItemStreamRecord,
  readCodexItemStreamString
} from './codex-structured-item-stream-events'
import { readCodexThreadItem } from './codex-thread-item-identity'
import type { CodexSession } from '../session-lifecycle/codex-structured-session-state'
import type { CodexBackgroundTaskEvent } from '../background-work/codex-background-task-frames'
import type { StructuredAgentSessionCommandOutputs } from '../../../native-chat/agent-session-wire/providers/structured-agent-session-adapter-stop'

/** The session's roster tracker owns its buffer; its primary thread names its tasks. */
type CodexCommandOutputOwner = { readonly primaryThreadId: string }

const buffers = new WeakMap<CodexCommandOutputOwner, CommandOutputBuffer>()

const OUTPUT_DELTA_METHOD = 'item/commandExecution/outputDelta'

export function codexCommandOutput(owner: CodexCommandOutputOwner): CommandOutputBuffer {
  let buffer = buffers.get(owner)
  if (!buffer) {
    buffer = new CommandOutputBuffer()
    buffers.set(owner, buffer)
  }
  return buffer
}

export function codexCommandOutputs(
  sessions: ReadonlyMap<string, CodexSession>
): StructuredAgentSessionCommandOutputs {
  return bufferedCommandOutputs((id) => {
    const session = sessions.get(id)
    return session && codexCommandOutput(session.backgroundTasks)
  })
}

/** Feed only frames the journal admitted: a refused frame comes back, and its delta must not land twice. */
export function observeCodexCommandOutput(
  owner: CodexCommandOutputOwner,
  event: CodexBackgroundTaskEvent
): void {
  const params = readCodexItemStreamRecord(event.params)
  if (event.method === OUTPUT_DELTA_METHOD) {
    const itemId = readCodexItemStreamString(params, 'itemId')
    if (itemId && typeof params.delta === 'string') {
      codexCommandOutput(owner).append(itemId, params.delta)
    }
    return
  }
  if (event.method !== 'item/started' && event.method !== 'item/completed') {
    return
  }
  const item = readCodexThreadItem(params.item)
  if (item?.type !== 'commandExecution') {
    return
  }
  const buffer = codexCommandOutput(owner)
  if (event.method === 'item/completed') {
    buffer.end(item.id)
  } else if (item.source === 'unifiedExecInteraction') {
    // A stdin write to a running process: a row of its own, but no roster task.
    buffer.start(item.id)
  } else {
    buffer.start(item.id, codexCommandTaskId(owner.primaryThreadId, event.threadId, item.id))
  }
}
