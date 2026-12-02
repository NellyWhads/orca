import { describe, expect, it } from 'vitest'
import { CommandOutputBuffer } from '../../native-chat/agent-session-wire/command-output/command-output-buffer'
import { observePiCommandOutput } from './rpc-command-output-feed'

const update = (toolName: string, text: string) => ({
  type: 'tool_execution_update',
  toolCallId: 'call_1|fc_1',
  toolName,
  partialResult: { content: [{ type: 'text', text }] }
})

describe('observePiCommandOutput', () => {
  it('turns a shell call’s rolling snapshots into one growing output', () => {
    const buffer = new CommandOutputBuffer()
    observePiCommandOutput(buffer, {
      type: 'tool_execution_start',
      toolCallId: 'call_1|fc_1',
      toolName: 'bash'
    })
    observePiCommandOutput(buffer, update('bash', 'one\ntwo\n'))
    observePiCommandOutput(buffer, update('bash', 'two\nthree\n'))
    observePiCommandOutput(buffer, {
      type: 'tool_execution_end',
      toolCallId: 'call_1|fc_1',
      toolName: 'bash',
      result: { content: [{ type: 'text', text: 'two\nthree\n\n[Showing lines 2-3 of 3]' }] }
    })
    expect(buffer.read({ toolUseId: 'call_1|fc_1' }, 0)).toMatchObject({
      status: 'output',
      text: 'one\ntwo\nthree\n',
      ended: true
    })
  })

  it('ignores tools that are not shells', () => {
    const buffer = new CommandOutputBuffer()
    observePiCommandOutput(buffer, update('read', 'file text'))
    expect(buffer.read({ toolUseId: 'call_1|fc_1' }, 0)).toEqual({ status: 'pending' })
  })
})
