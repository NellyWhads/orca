import { describe, expect, it } from 'vitest'
import { codexPrimaryCommandTaskId } from '../../../../shared/agent-session/view/structured-session-foreground-commands'
import type { CodexStructuredSessionEvent } from '../session-lifecycle/codex-structured-session-state'
import { codexCommandOutput, observeCodexCommandOutput } from './codex-command-output-feed'

const PRIMARY = 'thread-primary'

function notification(
  method: string,
  params: unknown,
  threadId = PRIMARY
): CodexStructuredSessionEvent {
  return { type: 'notification', sessionId: 'session-1', threadId, method, params }
}

function session(): Parameters<typeof observeCodexCommandOutput>[0] {
  return { backgroundTasks: { primaryThreadId: PRIMARY } }
}

describe('observeCodexCommandOutput', () => {
  it('streams a command item’s deltas and names it as the roster does', () => {
    const codex = session()
    const item = { type: 'commandExecution', id: 'call_1', status: 'inProgress', command: 'make' }
    observeCodexCommandOutput(codex, notification('item/started', { item }))
    for (const delta of ['compiling\n', 'linked\n']) {
      observeCodexCommandOutput(
        codex,
        notification('item/commandExecution/outputDelta', { itemId: 'call_1', delta })
      )
    }
    observeCodexCommandOutput(
      codex,
      notification('item/completed', { item: { ...item, status: 'completed' } })
    )
    const buffer = codexCommandOutput(codex)
    const taskId = codexPrimaryCommandTaskId('call_1')
    expect([...buffer.readableTaskIds()]).toEqual([taskId])
    expect(buffer.read({ taskId }, 0)).toMatchObject({
      status: 'output',
      text: 'compiling\nlinked\n',
      ended: true,
      more: false
    })
  })

  it('leaves other items’ deltas and a subagent thread’s ids to their own owners', () => {
    const codex = session()
    observeCodexCommandOutput(
      codex,
      notification('item/agentMessage/delta', { itemId: 'msg_1', delta: 'hello' })
    )
    observeCodexCommandOutput(
      codex,
      notification(
        'item/started',
        { item: { type: 'commandExecution', id: 'call_2', status: 'inProgress' } },
        'thread-child'
      )
    )
    const buffer = codexCommandOutput(codex)
    expect(buffer.read({ toolUseId: 'msg_1' }, 0)).toEqual({ status: 'pending' })
    expect([...buffer.readableTaskIds()]).toEqual(['codex-command:thread:thread-child:call_2'])
  })
})
